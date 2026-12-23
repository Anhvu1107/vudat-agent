'use strict';

const slots = require('../ui/slots.js');
const { directoryOf } = require('./group-directory.cjs');
const { group } = require('./store.cjs');
const { personalDestination } = require('./profile.cjs');
const { filename } = require('./recognize.cjs');
const { catalog, tones, specific, drafts, format } = require('../ui/sales.js');
const { phone } = require('../ui/catalog.js');
const { reserved } = require('./telegram-job.cjs');
const { photoShelf } = require('./inbox.cjs');
const { deliveryProgress } = require('./progress.js');
const { atTime, newScheduleUsesArchive } = require('./daily.cjs');
const { policy } = require('./photo-reuse.cjs');
const rotation = require('./rotation.cjs');
const { recent } = require('./telegram-shortcuts.cjs');

// Button payloads are local action names. Never take a file path, group URL or
// posting instruction from Telegram.
const items = [
  ['photo', '📷 Gửi ảnh', 'Chọn loại sản phẩm rồi gửi ảnh'],
  ['queue', '🗂 Ảnh chờ', 'Xem ảnh chờ, ảnh đã dùng và bản có logo'],
  ['schedule', '📅 Lịch đăng', 'Xem giờ hẹn, tạm dừng hoặc tiếp tục'],
  ['targets', '📍 Nơi đăng', 'Chọn nhóm Facebook và hẹn bài'],
  ['results', '📊 Kết quả', 'Xem bài đã đăng, chờ duyệt và lỗi'],
  ['help', '💡 Hướng dẫn', 'Cách sử dụng từng mục'],
];
const commands = [
  { command: 'menu', description: 'Mở lại bàn phím 6 nút' },
  ...items.map(([command, , description]) => ({ command, description })),
  { command: 'status', description: 'Tình trạng máy và báo cáo hôm nay' },
];
const strip = s => s.replace(/\ufe0f/g, '').trim();
function shortcut(text) {
  if (typeof text !== 'string') return null;
  const input = strip(text);
  if (/^(?:menu|bảng điều khiển|bắt đầu)$/i.test(input)) return '/menu';
  const match = items.find(([, label]) => strip(label) === input);
  if (match) return '/' + match[0];
  if (input === '/start' || commands.some(c => '/' + c.command === input)) return input;
  return null;
}
const products = Object.fromEntries(Object.entries(catalog).map(([id, item]) => [id, item.label]));
const statuses = {
  posted: '✅ Đã đăng', pending: '🕓 Chờ duyệt', sending: '📤 Đang gửi',
  stopped: '⏹ Dừng trước khi gửi', uncertain: '🔎 Chưa rõ kết quả', cleared: 'Chưa gửi',
};
const btn = (text, name) => ({ text, callback_data: 'vd1:' + name });
const dest = (text, url) => ({ text, url });
const home = () => btn('🏠 Menu chính', 'home');
const card = (text, rows) => ({ text, reply_markup: { inline_keyboard: rows } });
function retryRows({db, preview}) {
  const d = db.delivery;
  if (preview || !db.paused || !d?.groups?.length || db.remotePaused) return [];
  const { waiting, blocked } = deliveryProgress(d.groups, db.history, d.id);
  if (blocked || !waiting.length || waiting.some(g => g.id.startsWith('profile:'))) return [];
  return [[btn('🔁 Đăng lại nhóm lỗi · ' + waiting.length, 'retry.' + d.id.replace(/-/g,''))]];
}
const compact = (value, length = 72) => {
  const s = String(value || '').replace(/\s+/g, ' ').trim();
  return s.length > length ? s.slice(0, length - 1) + '…' : s;
};
function welcome() {
  const keys = items.map(([,text]) => ({ text }));
  return {
    text: 'VŨ ĐẠT  •  TRỢ LÝ KHO LẠNH\n\n' +
      '📎 Gửi ảnh hoặc album. AI gợi ý, bạn sửa nếu cần rồi nhận ảnh.\n' +
      '⚡ Hẹn sau 5 phút từ Ảnh chờ hoặc tin nhận ảnh.\n' +
      '📅 Lịch đăng → cài nhanh lịch hằng ngày.\n\n' +
      'Nếu bàn phím bị ẩn, chạm Menu rồi chọn “Mở lại bàn phím 6 nút”.',
    reply_markup: { keyboard: [keys.slice(0,2), keys.slice(2,4), keys.slice(4,6)],
      resize_keyboard: true, is_persistent: true, one_time_keyboard: false,
      input_field_placeholder: 'Chọn một mục bên dưới' },
  };
}
function pageOf(list, index, key, size = 5) {
  const total = Math.max(1, Math.ceil(list.length / size));
  const page = Math.max(0, Math.min(total - 1, Number(index) || 0));
  const nav = [];
  if (page > 0) nav.push(btn('‹ Trước', key + '.' + (page - 1)));
  if (page + 1 < total) nav.push(btn('Sau ›', key + '.' + (page + 1)));
  return { rows: list.slice(page * size, (page + 1) * size), nav: nav.length ? [nav] : [],
    label: total === 1 ? '' : '  ·  ' + (page + 1) + '/' + total };
}
const library = () => btn('📝 Xem mẫu bài', 'samples');
const shelves = {
  doors: ['🚪 Cửa kho lạnh', [['door304', 'door430'], ['door']]],
  panels: ['🧊 Panel', [['panel', 'sheet']]],
  trims: ['📐 Nẹp & thanh la', [['nepu', 'nepv'], ['flat', 'trim']]],
  parts: ['🔧 Phụ kiện cửa', [['hinge', 'lock'], ['seal', 'sliding'], ['parts']]],
};
function productCard(section, shelf, enabled) {
  const examples = section === 'samples';
  if (!examples && !enabled)
    return card('📷 NHẬN ẢNH ĐANG TẮT\n\nMở Lịch đăng → Telegram trên máy và bật nhận ảnh từ chat riêng.', [[library()], [home()]]);
  const heading = examples ? '📝 XEM MẪU BÀI' : '📷 GỬI ẢNH SẢN PHẨM';
  const pick = id => btn(products[id], examples ? 'sample.' + id + '.trade.0' : 'pick.' + id);
  if (shelf && Object.hasOwn(shelves, shelf)) {
    const [name, groups] = shelves[shelf];
    return card(heading + '\n\n' + name + '\n' + (examples ? 'Chọn mặt hàng để đọc thử. Không cần có ảnh.' :
      'Chọn đúng mặt hàng rồi gửi một ảnh trong 5 phút. Chưa rõ mác inox hoặc loại panel thì chọn mục chưa rõ.'),
      [...groups.map(row => row.map(pick)), [btn('‹ Danh mục', section), home()]]);
  }
  const category = id => btn(shelves[id][0], section + '.' + id);
  return card(heading + '\n\n' + (examples ? 'Chọn mặt hàng để xem các kiểu bài. Mẫu chỉ để đọc, không đổi lịch hoặc hàng chờ.' :
    '📎 Gửi ảnh hoặc album. AI gợi ý theo mẫu đã học.\n🚚 Xuất hàng · Bật hoặc tắt riêng từng ảnh.\nCửa Vũ Đạt · 🟦 Xanh dương 304 · ⬜ Trắng 430.\nChạm để sửa nếu cần rồi bấm Nhận.'),
    [[category('doors'), category('panels')], [category('trims'), category('parts')], [pick('general')],
      [examples ? btn('📷 Gửi ảnh', 'photo') : library(), btn('🗂 Ảnh chờ','queue')], [home()]]);
}
function sampleCard(action, db) {
  const match = /^sample\.([a-z0-9]+)\.(trade|owner|short)\.(\d{1,3})$/.exec(action);
  if (!match || !Object.hasOwn(products, match[1])) return null;
  const [, id, tone, n] = match;
  const list = drafts(id, tone), index = Number(n) % list.length;
  const link = (style, offset = 0) => 'sample.' + id + '.' + style + '.' + ((index + offset + list.length) % list.length);
  const text = format(list[index], db.inbox?.contact || phone, db.inbox?.facts);
  const styles = Object.entries(tones).map(([key, label]) => btn((key === tone ? '✓ ' : '') +
    (key === 'trade' ? 'Thợ' : label), link(key)));
  return card('📝 ' + products[id] + ' · ' + list[index].label + ' · ' + (index + 1) + '/' + list.length +
    '\nChỉ xem mẫu, không đăng Facebook.\n\n' + text,
    [[btn('‹ Mẫu trước', link(tone, -1)), btn('Đổi mẫu ›', link(tone, 1))],
      styles, [btn('Chọn mặt hàng', 'samples'), home()]]);
}
const photoName = row => (row.dispatch?'🚚 ':'') + compact(row.name.replace(/-(?:Xuat-hang-|Anh-thuong-)?tg-[a-p]{24}/g, ''), 45);
const photoLink = (row, logo) => 'image.' + (logo ? 'logo.' : 'original.') + row.ref;
const bookButton = row => btn(row.used ? '📅 Hẹn bài mới với ảnh này' : '📅 Hẹn đăng ảnh này', 'book.' + row.ref);
const quickButton = (row,last,short=false) => btn(short?'⚡ 5 phút':'⚡ 5 phút · '+compact(last.label,30),
  'fast.'+row.ref+'.'+last.code);
const createButton = () => btn('➕ Hẹn bài mới', 'newplan');
function imageCard({ rows, index, kept }, logo) {
  const row = rows[index];
  const nav = [];
  if (index > 0) nav.push(btn('‹ Ảnh trước', photoLink(rows[index - 1], logo)));
  if (index + 1 < rows.length) nav.push(btn('Ảnh sau ›', photoLink(rows[index + 1], logo)));
  const title = kept ? 'Ảnh đã có logo' : logo ? 'Bản có logo' : 'Ảnh gốc';
  const text = '🖼 ' + title + ' · ' + (index + 1) + '/' + rows.length +
    '\n' + photoName(row) + ' · ' + (row.booked ? 'Đã hẹn' : row.used ? 'Đã dùng' : 'Đang chờ') +
    (row.hidden?'\n🙈 Đã ẩn khỏi tự đăng':row.skipNext?'\n⏭ Bỏ qua lượt tự động tới':'') +
    '\nChỉ xem ảnh, không thay đổi lịch đăng.';
  return card(text, [
    ...(!kept ? [[btn(logo ? '🖼 Xem ảnh gốc' : '🏷 Xem ảnh có logo', photoLink(row, !logo))]] : []),
    ...(nav.length ? [nav] : []),
    [row.booked ? btn('📅 Xem lịch đăng','schedule') : bookButton(row)],
    [btn('🗂 Danh sách ảnh', 'queue.' + Math.floor(index / 5)), home()],
  ]);
}
function queueCard({ db, now, directory, preview }, index) {
  let shelf;
  try {
    shelf = photoShelf(directory, now, db.inbox?.used || [], undefined, reserved(db), db.history, db.inbox);
  } catch {
    return card('Không mở được thư mục chờ. Kiểm tra đường dẫn trên máy.', [[home()]]);
  }
  const page = pageOf(shelf.rows, index, 'queue');
  const booked = shelf.rows.filter(r => r.booked).length;
  const lines = ['🗂 ẢNH SẢN PHẨM' + page.label,
    'Đang chờ ' + shelf.waiting + '  ·  Đã dùng ' + shelf.rows.filter(r=>r.used && !r.booked).length +
      (booked ? '  ·  Đã hẹn ' + booked : ''), ''];
  const buttons = [];
  const last = !preview && recent(db);
  if (last && shelf.rows.some(x=>!x.booked))
    lines.push('⚡ 5 phút · '+compact(last.label,75)+' · Xem trước rồi xác nhận.');
  const reuse = db.inbox?.daily?.reusePhotos || newScheduleUsesArchive(db);
  if (reuse) lines.push('♻️ Ảnh cũ có thể xoay · ' + shelf.reusable + (db.inbox?.daily ? '' : ' · Xem thử trước khi tạo lịch'));
  if (rotation.summary(db.inbox?.daily)) lines.push(rotation.summary(db.inbox.daily),'');
  if (!shelf.rows.length) lines.push('Chưa có ảnh trong thư mục. Nếu vừa chép ảnh, chờ 5 giây rồi bấm Làm mới.');
  else {
    lines.push(preview ? 'Mở bản đầy đủ để xem ảnh.' : 'Xem ảnh để ẩn hoặc bỏ lượt. Hẹn để đổi nơi và giờ.');
    for (const [i,row] of page.rows.entries()) {
      const name = photoName(row);
      const label = products[specific(filename(name), name)] || 'Cần kiểm tra';
      const status=row.hidden?'🙈 Đã ẩn':row.skipNext?'⏭ Bỏ qua lượt tới':row.booked?'📅 Đã hẹn':
        reuse && row.reusable?'♻️ Có thể xoay':row.used?'✓ Đã dùng':'⏳ Chờ';
      lines.push((i+1)+'. '+status + ' · ' + label + ' · ' + name);
      if (!preview) buttons.push([btn((last?(i+1)+'. 🖼 ':'🖼 Xem ảnh · ') + name, photoLink(row, false)),
        row.booked ? btn('Xem lịch', 'schedule') : btn('📅 Hẹn', 'book.' + row.ref),
        ...(last && !row.booked ? [quickButton(row,last,true)] : [])]);
    }
    if (!preview && shelf.rows.length === 1)
      buttons.push([btn('🏷 Xem ảnh có logo', photoLink(shelf.rows[0], true))]);
  }
  if (shelf.waiting && !preview) buttons.push([btn('👁 Xem ảnh có logo và nội dung', 'preview')]);
  else if (reuse && shelf.reusable && !preview) buttons.push([btn('♻️ Xem ảnh cũ với bài mới', 'preview')]);
  const mode = preview ? 'Máy đang ở chế độ nháp.' : db.paused ? 'Lịch đang tạm dừng.' :
    db.inbox?.enabled ? 'Lịch thư mục đang bật.' : 'Lịch thư mục đang tắt.';
  lines.push('', mode + ' Xem lại ảnh đã dùng không đưa ảnh vào hàng chờ.');
  return card(lines.join('\n'), [...buttons, ...page.nav,
    [btn('📷 Gửi ảnh','photo'),btn('↻ Làm mới','queue')],[library(),home()]]);
}
function scheduleCard({ db, preview }, index) {
  if (preview) return card('📅 CHẾ ĐỘ NHÁP\n\nLịch đăng thật đang tắt trong phiên này.', [[home()]]);
  const jobs = (db.jobs || []).filter(j => j.mode === 'post' && ['working','queued'].includes(j.status))
    .sort((a,b) => a.at - b.at);
  const { rows, nav, label } = pageOf(jobs, index, 'schedule');
  const lines = ['📅 LỊCH ĐĂNG' + label, 'Giờ Việt Nam  ·  ' + (db.paused ? 'Tạm dừng' : 'Máy đang chạy'), '',
    'Hẹn riêng  ·  ' + jobs.length];
  for (const j of rows) lines.push((j.status === 'working' ? 'Đang chạy  ·  ' : '') + slots.label(j.at) +
    '\n' + compact(j.name) + ' → ' + compact(j.groups.join(', '), 110));
  if (!jobs.length) lines.push('Chưa có bài hẹn giờ.');
  lines.push('', 'Lịch hằng ngày · ' + (db.inbox?.enabled ? 'Đang bật' : 'Đang tắt'));
  if (db.inbox?.daily) lines.push(rotation.summary(db.inbox.daily)||'🔄 Xoay sản phẩm',policy(db.inbox.daily));
  else lines.push('🔄 Xoay sản phẩm và chỉnh từng giờ trong Lịch hằng ngày.');
  if (!db.calendar && !db.inbox?.enabled)
    lines.push('⚡ '+slots.daily().times.join(', ')+'\nCửa 430 · Panel · Nẹp · Phụ kiện · Cửa 430');
  if (db.calendar?.times?.length) {
    const days = db.calendar.days.map(d => d === 0 ? 'CN' : 'T' + (d + 1)).join(', ');
    lines.push((db.calendar.days.length === 7 ? 'Hằng ngày' : days) + '  ·  ' +
      compact(db.calendar.times.join(', '), 160));
  }
  if (db.inbox?.enabled) {
    const plan=db.inbox;
    const names=ids=>ids.map(id=>db.groups.find(g=>g.id===id)?.name || id).join(', ');
    if (plan.daily) {
      lines.push('Nơi đăng theo từng giờ' + (plan.daily.rotate ? ' · Luân phiên danh sách chung' : ''));
    } else lines.push('Mỗi lượt  ·  ' + compact(names(plan.ids || []),360));
    if (!db.paused && plan.nextAt) {
      const next=slots.next(db.calendar, jobs, plan.nextAt-1)[0] || plan.nextAt;
      lines.push('Lượt tới  ·  ' + slots.label(next) +
        (rotation.slotLabel(plan.daily,slots.local(next).slice(11)) ? ' · '+rotation.slotLabel(plan.daily,slots.local(next).slice(11)) : '') +
        (plan.daily ? '\n→ ' + compact(names(atTime(plan,next)),360) : ''));
    }
  }
  if (!db.paused && (db.inbox?.enabled || jobs.length)) nav.push([btn('⏸ Tạm dừng lịch','pause')]);
  if (db.paused && db.remotePaused && !db.delivery && db.profile) nav.push([btn('▶️ Tiếp tục lịch','resume')]);
  else if (retryRows({db,preview}).length) lines.push('Có lượt dở. Bấm Đăng lại nhóm lỗi để xem trước và hẹn lại.');
  else if (db.paused) lines.push('Mở Lịch đăng trên máy để kiểm tra trước khi bật lại.');
  const cancel = rows.filter(j => j.photoKey && j.status === 'queued').map(j =>
    [btn('Hủy · ' + slots.label(j.at) + ' · ' + compact(j.name, 22), 'dropjob.' + j.id.replace(/-/g,''))]);
  const shortcut=db.calendar || db.inbox?.enabled || db.inbox?.daily ? '⚡ Sửa lịch nhanh' : '⚡ Mẫu 5 giờ';
  return card(lines.join('\n'), [...retryRows({db,preview}),[btn(shortcut,'fastdaily'),createButton()],
    [btn('🔁 Lịch hằng ngày','daily'),btn('📍 Nơi đăng','targets')],...cancel,...nav,[btn('↻ Làm mới','schedule'),home()]]);
}
function targetsCard({ db, preview }, index) {
  const places = (db.groups || []).filter(g => g.kind !== 'profile');
  const { rows, nav, label } = pageOf(places, index, 'targets');
  const targets = new Set(preview ? [] : [
    ...(db.inbox?.enabled ? db.inbox.ids || [] : []),
    ...(db.jobs || []).filter(j => j.mode === 'post' && ['queued','working'].includes(j.status)).flatMap(j => j.ids),
  ]);
  const links = [];
  const lines = ['📍 NƠI ĐĂNG' + label, ''];
  if (db.profile) {
    const own = personalDestination(db.profile);
    lines.push('Trang cá nhân  ·  ' + (targets.has(own.id) ? 'Có lịch' : 'Đã lưu tài khoản'));
    links.push([dest('👤 Mở trang cá nhân',own.url)]);
  } else lines.push('Chưa lưu tài khoản cá nhân.');
  const directory=directoryOf(db);
  if(!preview) lines.push('',directory?'❄️ '+directory.groups.length+' nhóm liên quan · '+slots.label(directory.at)+
    (directory.partial?' · Chưa tải đủ':''):'Tìm nhóm kho lạnh từ các nhóm Facebook đã tham gia.',
    'Chọn nhóm → Chọn ảnh → Chọn giờ → Xác nhận hẹn.');
  lines.push('', 'Nhóm đã lưu  ·  ' + places.length + ' · Bấm ↗ để mở Facebook');
  for (const g of rows) {
    lines.push((targets.has(g.id) ? '🗓 ' : '• ') + compact(g.name));
    try {
      const valid = group(g.url);
      if (valid.id === g.id) links.push([dest('↗ ' + compact(g.name, 40),valid.url)]);
    } catch {}
  }
  lines.push('', '🗓 Nhóm có lịch  ·  • Chỉ lưu trong danh sách');
  if (db.paused) lines.push('Lịch đang tạm dừng.');
  return card(lines.join('\n'), [...(!preview ? [[btn('❄️ Chọn nhóm Facebook','groups')],[createButton()]] : []),...links,...nav,[btn('📅 Lịch đăng','schedule'),home()]]);
}
function postLink(r) {
  if (r.status !== 'posted') return '';
  const link = String(r.note).match(/https:\/\/www\.facebook\.com\/groups\/([a-z0-9._-]+)\/(?:posts|permalink)\/(?:\d+|pfbid[a-z0-9]+)\//i);
  if (link && link[1].toLowerCase() === r.groupId) return link[0];
  if (r.groupId?.startsWith('profile:'))
    return String(r.note).match(/https:\/\/www\.facebook\.com\/photo\/\?fbid=\d+/)?.[0] || '';
  return '';
}
function resultCard({ db, now, preview }, tab = 'today', index) {
  const all = (db.history || []).filter(r => r.mode === 'post' && Number.isFinite(Date.parse(r.date)));
  const day = slots.local(now).slice(0,10);
  const filters = {
    today: ['Hôm nay', r => slots.local(Date.parse(r.date)).startsWith(day)],
    posted: ['Đã đăng', r => r.status === 'posted'],
    pending: ['Chờ duyệt', r => r.status === 'pending'],
    check: ['Cần kiểm tra', r => ['stopped','uncertain','sending'].includes(r.status)],
  };
  const [title, filter] = filters[tab];
  const matches = all.filter(filter);
  const { rows, nav, label } = pageOf(matches,index,'results.' + tab, 4);
  const lines = ['📊 KẾT QUẢ  ·  ' + title + label, matches.length + ' lượt' + (tab === 'today' ? ' trong ngày' : ' trong lịch sử')];
  const links = [];
  for (const [i,r] of rows.entries()) {
    lines.push('', (i + 1) + '. ' + compact(r.group), (statuses[r.status] || 'Kiểm tra') + '  ·  ' + slots.label(Date.parse(r.date)),
      compact(r.product));
    if (tab === 'check') lines.push(compact(r.note, 170));
    const link = postLink(r);
    if (link) links.push([dest('↗ Bài ' + (i + 1) + ' · ' + compact(r.group, 30),link)]);
  }
  if (tab === 'pending') lines.push('', 'Theo phản hồi gần nhất của Facebook. Trợ lý không gửi lại bài chờ duyệt.');
  if (tab === 'check') lines.push('', 'Nếu chưa rõ kết quả, kiểm tra bài trong Facebook trước khi xử lý tiếp.');
  return card(lines.join('\n'), [...retryRows({db,preview}),...links,...nav,
    [btn('Hôm nay','results.today'),btn('✅ Đã đăng','results.posted')],
    [btn('🕓 Chờ duyệt','results.pending'),btn('🔎 Cần kiểm tra','results.check')],
    [btn('📈 Tổng quan','status'),home()]]);
}
function screen(action, env) {
  if (action === 'home') return welcome();
  if (action.startsWith('sample.')) return sampleCard(action, env.db);
  if (/^queue(?:\.\d{1,5})?$/.test(action)) return queueCard(env, action.split('.')[1]);
  const [section, tab, page] = action.split('.');
  if (section === 'photo' || section === 'samples') return productCard(section, tab, env.db.options?.telegramPhotos);
  if (/^schedule(?:\.\d{1,5})?$/.test(action)) return scheduleCard(env,tab);
  if (/^targets(?:\.\d{1,5})?$/.test(action)) return targetsCard(env,tab);
  if (/^results(?:\.(?:today|posted|pending|check)(?:\.\d{1,5})?)?$/.test(action))
    return resultCard(env, tab, page);
  if (action === 'status') return card('📈 TỔNG QUAN\n\n' + env.report() +
    '\n\nMáy phản hồi lúc ' + slots.label(env.now), [[btn('📊 Kết quả','results'),btn('↻ Cập nhật','status')],[home()]]);
  if (action === 'help') return card('💡 HƯỚNG DẪN NHANH\n\n' +
    '1. Gửi một ảnh hoặc album JPG, PNG hoặc WebP tối đa 20 MB mỗi ảnh. AI so với mẫu trên máy. Chạm số để sửa rồi bấm Nhận. Chỉ chọn 304, 430 hoặc EPS khi biết rõ.\n\n' +
    '2. Mở Ảnh chờ → Xem ảnh để xem ảnh gốc, bản có logo và ảnh đã dùng. Chạm 🚚 để sửa dấu xuất hàng. Bản xem thử không đăng Facebook.\n\n' +
    '3. Vào Nơi đăng → Chọn nhóm Facebook. Tích nhóm, chọn ảnh, giờ Việt Nam và Xác nhận hẹn. Đến giờ máy tự đăng. Lịch thư mục hoạt động độc lập.\n\n' +
    '4. Vào Kết quả → Đã đăng để mở bài có liên kết. Chờ duyệt nghĩa là Facebook đang chờ quản trị viên nhóm.\n\n' +
    '5. Lượt nhóm bị lỗi → Kết quả → Đăng lại nhóm lỗi. Kiểm tra danh sách rồi chọn hẹn sau 5 hoặc 15 phút. Nếu chưa rõ đã gửi chưa, kiểm tra trên máy trước.\n\n' +
    '6. Lịch đăng → Lịch hằng ngày. Chọn giờ, thứ, nơi đăng. Vào 🛍 Sản phẩm theo giờ để chọn mặt hàng, ngẫu nhiên hoặc theo lịch sử. Đặt giờ ưu tiên trong 📦 Ưu tiên hàng tồn. Xem lại rồi lưu.\n\n' +
    'Giữ máy chạy Vũ Đạt và có mạng để bot phản hồi.',
    [[library()],[btn('📷 Gửi ảnh','photo'),btn('📅 Lịch đăng','schedule')],[btn('📈 Trạng thái máy','status'),home()]]);
  return null;
}
module.exports = { commands, shortcut, products, btn, card, screen, welcome, imageCard, photoLink, bookButton, quickButton, retryRows };
