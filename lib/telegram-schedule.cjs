'use strict';
const { randomBytes } = require('node:crypto');
const slots = require('../ui/slots.js');
const { btn, card, screen } = require('./telegram-menu.cjs');
const { loadPlaces,validatePlaces,placesPage,placeAction,placeText } = require('./telegram-places.cjs');
const { availableGroups } = require('./group-directory.cjs');
const { checkMobile } = require('./telegram-job.cjs');
const { requireProfile } = require('./profile.cjs');
const { fail } = require('./store.cjs');
const { startDaily, dailyPage, saveDaily } = require('./telegram-daily.cjs');
const { recent } = require('./telegram-shortcuts.cjs');

const minute = 60000, day = 86400000;
const digits = n => String(n).padStart(2,'0');
const line = s => s.replace(/\s+/g,' ').trim();
const dateAt = at => slots.local(at).slice(0,10);
const dateLabel = date => date.split('-').reverse().join('/');
const slotTaken = (db, at) => db.jobs.some(j => j.mode === 'post' &&
  ['queued','working'].includes(j.status) && slots.local(j.at) === slots.local(at));
const goBack = () => [[btn('🗂 Chọn ảnh','queue'), btn('📅 Lịch đăng','schedule')]];
const grid = (list, size) => {
  const rows = [];
  for (let i = 0; i < list.length; i += size) rows.push(list.slice(i,i + size));
  return rows;
};

// Each keyboard is an allowlist of local choices. Callback data contains only
// an unpredictable, single-use page token and an index. Never accept a URL,
// file path, timestamp, caption or destination ID as a Telegram instruction.
function createBooking({ environment, planner, directory, store, inbox, busy, sendCard, sendImage, telegram, replied, refresh }) {
  let session, expiry;
  function reset() {
    clearTimeout(expiry);
    session = null;
  }
  function available(env, allowCancel = false) {
    if (env.preview || !planner || !inbox || busy() || inbox.active)
      fail('Máy đang bận hoặc ở chế độ nháp. Thử lại sau.');
    if (!allowCancel && (env.db.paused || env.db.delivery))
      fail('Lịch đang dừng hoặc còn lượt dang dở. Hãy kiểm tra Lịch đăng trước.');
  }
  function validate(s, env) {
    available(env);
    const { db } = env;
    validatePlaces(s,db);
    if (s.directory !== env.directory) fail('Thư mục đã đổi. Chọn lại ảnh nhé.');
    const source = inbox.identifyPhoto(s.directory, s.ref);
    if (source.key !== s.file.key || source.name !== s.file.name || source.used !== s.file.used ||
        source.dispatch !== s.file.dispatch)
      fail('Ảnh đã đổi hoặc vừa được sử dụng. Mở lại danh sách ảnh.');
  }
  function selectFile(s,ref) {
    s.file=inbox.identifyPhoto(s.directory,ref);
    s.name=(s.file.dispatch?'🚚 ':'')+line(s.file.name.replace(/-(?:Xuat-hang-|Anh-thuong-)?tg-[a-p]{24}/g,''));
    s.ref=ref;
    s.manage=false;
  }
  async function input(m,current) {
    const s=session,env=environment();
    if(!s?.wait || !s.token || env.now>=s.wait.until || env.now>=s.until ||
        !Number.isSafeInteger(m.message_id) || m.message_id<=s.messageId || !current()) return false;
    s.token=null;
    try {
      validatePlaces(s,env.db);
      await show(s,placeText(s,m.text,env.db),current,true);
    } catch {
      reset();
      if(current()) await sendCard(card('Danh sách đã đổi. Mở lại Nơi đăng nhé.',goBack()));
    }
    return true;
  }
  async function syncPage(s,current) {
    let notice;
    if (directory) {
      await show(s,{text:'⏳ Đang tải nhóm từ tài khoản Facebook đã lưu. Không cần giữ màn hình mở.',rows:[]},current);
      if(!current() || session!==s) return;
      try {
        await directory.sync();
        notice='Đã cập nhật nhóm Facebook.';
      } catch {
        notice='Chưa tải thêm được nhóm. Kiểm tra đăng nhập đúng tài khoản trên máy rồi thử lại.';
      }
    } else notice='Chưa kết nối trình duyệt Facebook.';
    if(!current() || session!==s) return;
    const {db}=environment();
    if(db.profile!==s.profile) fail('Tài khoản Facebook đã đổi. Hãy mở lại Nơi đăng.');
    const count=s.ids.size;
    loadPlaces(s,db);
    if(count!==s.ids.size) notice+=' Một số nhóm đã chọn không còn trong danh sách.';
    await show(s,placesPage(s,db,0,notice),current);
  }
  function timePage(s, env, start = 0) {
    const { now, db } = env;
    const rows = [];
    if (!start) {
      const soon = [5,15,30,60].map(n => [n, Math.ceil(now / minute + n) * minute])
        .filter(([,at]) => !slotTaken(db,at))
        .map(([n,at]) => ['+' + n + ' phút · ' + slots.local(at).slice(11),'review',at]);
      rows.push(...grid(soon,2));
      if (db.calendar) {
        const times = slots.next(db.calendar,db.jobs,now,2);
        rows.push(...grid(times.map(at => [slots.label(at),'review',at]),2));
      }
    }
    const dates = Array.from({length:8}, (_,n) => {
      const i = n + start, date = dateAt(now + i * day);
      const title = i === 0 ? 'Hôm nay' : i === 1 ? 'Ngày mai' : dateLabel(date);
      return [title, 'hours', date];
    });
    rows.push(...grid(dates,2));
    const nav = [];
    if (start) nav.push(['‹ Trước','when',start-8]);
    nav.push(['Ngày khác ›','when',start+8]);
    rows.push(nav,[['‹ Nơi đăng','places',s.page],['Bỏ soạn','abort']]);
    return { text: '2/3 · HẸN MỘT LẦN\n\n' + s.name + ' · ' + s.ids.size + ' nơi\nGiờ Việt Nam hiện tại ' +
      slots.label(now) + '.\nChọn giờ nhanh hoặc chọn ngày để đặt giờ và phút.', rows };
  }
  function hoursPage(s, date, env) {
    s.date = date;
    const hours = Array.from({length:24},(_,h) => digits(h)).filter(h =>
      slots.parse(date + 'T' + h + ':59') > env.now);
    return { text:'2/3 · CHỌN GIỜ\n' + dateLabel(date) + ' · Giờ Việt Nam' +
        (hours.length ? '' : '\nNgày này đã hết giờ, vui lòng chọn ngày khác.'),
      rows:[...grid(hours.map(h => [h + ' giờ','minutes',h]),4),[['‹ Chọn ngày','when'],['Bỏ soạn','abort']]] };
  }
  function minutesPage(s, h, env) {
    const prefix = s.date + 'T' + h + ':';
    const mins = Array.from({length:60},(_,i) => i).filter(i => {
      const at = slots.parse(prefix + digits(i));
      return at > env.now && !slotTaken(env.db,at);
    });
    return { text:'2/3 · CHỌN PHÚT\n' + dateLabel(s.date) + ' · ' + h + ' giờ (Việt Nam)\n' +
        (mins.length ? 'Chọn phút để xem lại bài trước khi hẹn.' : 'Không còn phút trống trong giờ này.'),
      rows:[...grid(mins.map(i => [digits(i),'review',slots.parse(prefix + digits(i))]),6),
        [['‹ Chọn giờ','hours',s.date],['Bỏ soạn','abort']]] };
  }
  async function show(s, page, current, newMessage = false) {
    const token = randomBytes(10).toString('hex');
    const choices = [];
    const data = card(page.text, page.rows.map(row => row.map(([label, op, value]) => {
      choices.push({op, value});
      return btn(label,'plan.' + token + '.' + (choices.length - 1));
    })));
    if (!current() || session !== s) return;
    let messageId = s.messageId;
    if (page.image || s.onImage || !messageId || newMessage) {
      const sent = page.image ? await sendImage(page.image,environment(),current,data.text,data.reply_markup)
        : await sendCard(data);
      messageId = sent?.message_id;
      if (!Number.isSafeInteger(messageId) || messageId < 1) fail('Chưa gửi được bàn phím hẹn giờ.');
    } else {
      await telegram('editMessageText',{chat_id:environment().db.options.chatId, message_id:messageId,
        ...data,link_preview_options:{is_disabled:true}});
      if (current()) replied();
    }
    if (!current() || session !== s) return;
    const ttl = (s.approval ? 2 : s.draft || s.cancelJob ? 5 : 15) * minute;
    Object.assign(s, { token, messageId, choices, onImage:!!page.image, until:environment().now + ttl });
    clearTimeout(expiry);
    expiry = setTimeout(reset, ttl);
    expiry.unref();
  }
  function checkTime(at, env) {
    if (!Number.isSafeInteger(at) || at <= env.now) fail('Giờ đã qua. Chưa lưu lịch, hãy chọn lại giờ.');
    if (slotTaken(env.db,at)) fail('Phút này đã có lịch. Chọn giờ khác nhé.');
  }
  function quickReview(s,minutes,current) {
    const env=environment(), at=env.now+minutes*minute;
    validate(s,env);
    if (slotTaken(env.db,at)) {
      const page=timePage(s,env);
      page.text='Giờ này đã có lịch. Chọn giờ khác.\n'+page.text;
      return show(s,page,current);
    }
    s.compact=true;
    return review(s,at,current);
  }
  async function review(s, at, current, rewrite = false) {
    const env = environment();
    validate(s,env);
    checkTime(at,env);
    const targets = s.targets.filter(g => s.ids.has(g.id));
    if (!targets.length) fail('Chưa chọn nơi đăng.');
    if (rewrite) {
      // Only this booking sees skipped drafts. They are not sent to the planner.
      s.skipped = [...(s.skipped || []), ...s.draft.originals].slice(-48);
    }
    const draft = await inbox.planPhoto(s.directory, s.ref, targets.map(g => g.id), s.skipped, availableGroups(env.db));
    if (!current() || session !== s) return;
    validate(s, environment());
    if (draft.key !== s.file.key || draft.filename !== s.file.name) fail('Ảnh đã thay đổi.');
    const input = { ...draft.post, at, awake:true, folderFile:draft.filename };
    const mobile = { profile:s.profile, targets, photo:draft.key };
    // Use the exact watermarked image the owner saw, even on a later render.
    if (rewrite) input.extra = s.draft.input.extra;
    checkMobile({ ...input,mobile }, availableGroups(env.db), env.db.profile);
    const controls=[[['✅ Xác nhận hẹn','confirm']],
      ...(draft.originals ? [[['✍️ Viết bài khác','rewrite']]] : []),
      [['Đổi giờ','when'],['Đổi nơi','places',s.page]],[['Bỏ soạn','abort']]];
    // Keep the photo, full sales copy and single-use confirmation together.
    // Long text and multi-destination variants still get the complete review.
    if (s.compact && targets.length===1) {
      const [g]=targets;
      const caption=['👁 '+draft.topic+' · '+slots.label(at)+' · Giờ Việt Nam',
        line(g.name),g.url,draft.sources?.[g.id],
        s.file.used && 'Ảnh đã dùng · Bài mới',
        g.id.startsWith('profile:')?'Dùng đối tượng xem hiện có trên Facebook.':'Chỉ xác nhận nếu nhóm cho phép bán hàng.',
        env.db.inbox?.enabled && 'Ưu tiên bài này nếu trùng phút với lịch lặp.',
        '\n'+input.variants[g.id], '\nChưa hẹn · Xác nhận trước giờ đăng, trong 5 phút.'].filter(Boolean).join('\n');
      if (caption.length<=1024) {
        checkTime(at,environment());
        s.draft={input,mobile,originals:draft.originals};
        return show(s,{text:caption,image:input.extra[0],rows:controls},current,true);
      }
    }
    if (!rewrite) {
      await sendImage(input.extra[0], env, current, '3/3 · XEM TRƯỚC · ' + draft.topic +
        '\n' + slots.label(at) + ' · Giờ Việt Nam\nChưa lưu lịch.', { inline_keyboard:[] });
    }
    for (const [i,g] of targets.entries()) {
      if (!current() || session !== s) return;
      const source = draft.sources?.[g.id];
      const text = (i+1) + '/' + targets.length + ' · ' + line(g.name) + '\n' + g.url +
        (source ? '\n' + source : '') + '\n\n' + input.variants[g.id];
      for (let j = 0; j < text.length; j += 3800) {
        if (!current() || session !== s) return;
        if (!await sendCard({text:text.slice(j,j+3800)})) fail('Chưa gửi đủ nội dung xem trước. Chưa lưu lịch.');
      }
    }
    checkTime(at,environment());
    s.draft = { input, mobile, originals:draft.originals };
    const names = targets.map(g => '• ' + line(g.name)).join('\n');
    const repeated = s.file.used ? '\nẢnh đã dùng. Đây là bài mới.' : '';
    const profile = targets.some(g => g.id.startsWith('profile:')) ? '\nBài cá nhân dùng đối tượng xem đang đặt trên Facebook.' : '';
    const folder = env.db.inbox?.enabled ? '\nLịch tự động của thư mục vẫn bật. Nếu trùng phút, lịch này được ưu tiên.' : '';
    const text = 'XÁC NHẬN HẸN MỘT LẦN\n' + (rewrite ? 'Đã đổi lời bài đăng, giữ nguyên ảnh.\n' : '') + '\n' + s.name + repeated + '\n' + slots.label(at) +
      ' · Giờ Việt Nam\n' + targets.length + ' nơi\n' + (names.length <= 2500 ? names : 'Theo từng bản xem trước ở trên.') +
      profile + folder + '\n\nChỉ xác nhận nếu các nhóm cho phép đăng bán. Máy sẽ tự đăng khi đến giờ, không cần mở điện thoại. Nút có hiệu lực 5 phút hoặc đến giờ hẹn.';
    return show(s,{text,rows:controls},current,true);
  }
  async function handle(action, q, current) {
    const env = environment(), { db } = env;
    const finish = async text => {
      reset();
      if (current()) await sendCard(card(text, goBack()));
    };
    try {
      if (action==='daily' || action==='fastdaily') {
        reset();
        available(env,true);
        const s=session={profile:requireProfile(db.profile),directory:env.directory,ids:new Set()};
        startDaily(s,env,action==='fastdaily');
        loadPlaces(s,db);
        return await show(s,dailyPage(s,env,inbox,'dailyHome'),current);
      }
      if (action==='groups'||action.startsWith('book.')||action.startsWith('fast.')) {
        reset();
        const manage=action==='groups';
        available(env,manage);
        const profile=requireProfile(db.profile);
        const s=session={profile,manage,directory:env.directory,ids:new Set()};
        loadPlaces(s,db);
        if(action.startsWith('fast.')) {
          const match=/^fast\.([a-f0-9]{32})\.([a-f0-9]{14})$/.exec(action);
          const last=recent(db);
          if(!match || !last || match[2]!==last.code) fail('Nơi vừa hẹn đã đổi. Mở lại Ảnh chờ để chọn đúng nơi.');
          selectFile(s,match[1]);
          s.ids=new Set(last.ids);
          return await quickReview(s,5,current);
        }
        if(!manage) selectFile(s,action.slice(5));
        if(!s.targets.length && directory) return await syncPage(s,current);
        return await show(s,placesPage(s,db),current);
      }
      if (action.startsWith('dropjob.')) {
        reset();
        available(env,true);
        const job = db.jobs.find(j => j.photoKey && j.status === 'queued' && j.mode === 'post' &&
          j.id.replace(/-/g,'') === action.slice(8));
        if (!job) fail('Lịch không còn chờ.');
        const s = session = { cancelJob: job.id };
        return await show(s, { text:'Hủy lịch ' + slots.label(job.at) + '?\n' + job.name +
          '\n' + job.groups.join(', ').slice(0,2500) + (db.inbox?.enabled ?
          '\nLịch thư mục vẫn bật và có thể chọn lại ảnh mới sau khi hủy.' : ''),
          rows:[[['Xác nhận hủy lịch','cancel'],['Giữ lịch','abort']]] },current);
      }
      const s = session;
      const [,token, index] = action.split('.');
      const choice = /^\d{1,3}$/.test(index) && s?.choices?.[Number(index)];
      if (!s || !choice || !s.token || token !== s.token || q.message.message_id !== s.messageId ||
          env.now >= s.until || action !== 'plan.' + token + '.' + index)
        return await sendCard(card('Nút cũ hoặc đã hết hạn. Dùng tin mới nhất hoặc mở Lịch đăng.',goBack()));
      s.token = null;
      const {op,value} = choice;
      if (op === 'abort') return await finish('Đã đóng lựa chọn. Lịch không thay đổi.');
      if (s.daily && op.startsWith('daily')) {
        available(env,true);
        validatePlaces(s,db);
        if (op==='dailySave') {
          const message=saveDaily(s,env,inbox);
          refresh();
          return await finish(message);
        }
        return await show(s,dailyPage(s,env,inbox,op,value),current);
      }
      if (op === 'photos') { reset(); return await sendCard(screen('queue',env)); }
      if (op === 'cancel') {
        available(env,true);
        const job = db.jobs.find(j => j.id === s.cancelJob && j.photoKey && j.status === 'queued');
        if (!job || job.at <= env.now) fail('Lịch đã đến giờ hoặc không còn chờ.');
        planner.cancel(job.id);
        refresh();
        return await finish('Đã hủy lịch ' + slots.label(job.at) + '.');
      }
      if (op === 'confirm') {
        validate(s,env);
        const {input,mobile} = s.draft;
        checkTime(input.at,env);
        reset();
        // Save only confirmed destinations, together with the scheduled job.
        const before=db.groups;
        const additions=mobile.targets.filter(g=>!before.some(x=>x.id===g.id));
        db.groups=before.concat(additions);
        let job;
        try { job=planner.schedule({...input,confirm:true},null,mobile); }
        catch (error) { db.groups=before; throw error; }
        refresh();
        return await finish('✅ Đã hẹn ' + slots.label(job.at) + ' · Giờ Việt Nam\n' + s.name +
          ' · ' + job.ids.length + ' nơi.\nMáy sẽ tự đăng. Bạn có thể tắt điện thoại. Giữ máy chạy Vũ Đạt có mạng, cắm điện và đăng nhập Facebook.');
      }
      if (op === 'rewrite') return await review(s, s.draft.input.at, current, true);
      s.draft = null;
      if (op==='fastPlace' || op==='fastTime') {
        if (op==='fastPlace') s.ids=new Set([s.targets[value].id]);
        return await quickReview(s,op==='fastPlace'?5:value,current);
      }
      if (op === 'review') return await review(s,value,current);
      available(env,s.manage || !!s.daily);
      validatePlaces(s,db);
      if(op==='sync') return await syncPage(s,current);
      let page;
      if(op==='pickfile') {
        available(env);
        if(s.directory!==env.directory) fail('Thư mục ảnh đã đổi.');
        selectFile(s,value);
        page=timePage(s,env);
      } else if (op === 'when') page = timePage(s,env,value);
      else if (op === 'hours') page = hoursPage(s,value,env);
      else if (op === 'minutes') page = minutesPage(s,value,env);
      else page=placeAction(s,op,value,env,store,refresh);
      await show(s,page,current);
    } catch (error) {
      const message = error.code || !/^[\p{L}Đ]/u.test(error.message) ||
        /telegram|https?:|[A-Z]:\\|page\.|locator\.|ENOENT|TypeError/i.test(error.message)
        ? 'Không hoàn tất thao tác. Mở Lịch đăng để kiểm tra trước khi thử lại.' : error.message.slice(0,240);
      await finish(message);
    }
  }
  return { reset, handle, input };
}
module.exports = { createBooking };
