'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const fs = require('node:fs');
const os = require('node:os');
const { createServices } = require('../lib/services.cjs');
const { attachment } = require('../lib/telegram-photos.cjs');
const { photoShelf } = require('../lib/inbox.cjs');
const { hash } = require('../lib/store.cjs');
const { screen, commands, welcome, shortcut } = require('../lib/telegram-menu.cjs');

const botId = 101234, owner = 123456;
function fixture(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'vd-telegram-ui-'));
  t.after(() => { for (const name of fs.readdirSync(dir)) fs.unlinkSync(path.join(dir,name)); fs.rmdirSync(dir); });
  const db = { groups: [], jobs: [], history: [], profile: 'vd.owner', paused: false };
  let clock = Date.now(), updates = [], id = 0, previews = 0, resumes = 0;
  const requests = [];
  const bytes = fs.readFileSync(path.join(__dirname, '../ui/img/cua-kho-lanh-vu-dat.webp'));
  const record = (method, body) => requests.push({method, body});
  const service = createServices({
    store: { db, save() {} }, test: true, defaultPath: dir, now: () => clock,
    planner: { setPaused: on => { db.paused = on; } }, busy: () => false, refresh() {},
    inbox: { resume() { resumes++; }, view() { return { enabled:false }; },
      async viewPhoto(directory, ref, logo) {
        assert.equal(directory, dir);
        const { rows, selected } = photoShelf(directory, clock, db.inbox?.used, ref);
        if (!selected) return null;
        return { rows, index:rows.findIndex(row => row.ref === ref),
          url:'data:image/webp;base64,' + Buffer.from(logo ? 'marked' : 'original').toString('base64') };
      },
      async preview(opts, extra) {
        assert.equal(extra.readOnly,true);
        assert.equal(opts.path,dir);
        previews++;
        return { topic:'Cửa', text:'Nội dung thử', url:'data:image/webp;base64,' + bytes.toString('base64') };
      } },
    async request(url, opts) {
      const method = url.split('/').pop();
      const ok = result => ({ ok:true, json: async () => ({ ok:true,result }) });
      if (method === 'file.webp') return new Response(bytes);
      const body = opts.body instanceof FormData ? opts.body : JSON.parse(opts.body);
      record(method,body);
      if (method === 'getUpdates') return ok(updates);
      if (method === 'sendMessage') return ok({message_id:9,chat:{id:owner}});
      if (method === 'getFile') return ok({file_path:'products/file.webp',file_size:bytes.length});
      if (method === 'getChatMenuButton') return ok({type:'commands'});
      if (method === 'getMyCommands') return ok(commands);
      return ok(true);
    },
  });
  const settings = { telegram:true, telegramPhotos:true, chatId:String(owner), botToken:botId + ':' + 'x'.repeat(35) };
  service.configure(settings);
  const m = () => ({ date:Math.floor(clock / 1000), from:{id:owner}, message_id:100 + id,
    chat:{type:'private', id:owner} });
  async function push(payload) {
    updates = [{update_id:++id,...payload}];
    await service.tick();
  }
  const message = opts => push({message:{...m(),...opts}});
  const tap = (key, overrides={}) => push({callback_query:{ id:'click-' + id, from:{id:owner},
    data:'vd1:' + key,message:{...m(),message_id:9,from:{is_bot:true,id:botId},text:'Menu'}, ...overrides }});
  const calls = type => requests.filter(r => r.method === type).map(r => r.body);
  const last = () => requests.filter(r => ['sendMessage','editMessageText'].includes(r.method)).at(-1).body;
  return { db, service, settings, requests, calls, last, tap, message, dir,
    count: () => ({previews,resumes}), advance: ms => { clock += ms; } };
}

test('Menu riêng có 6 nút cố định, kiểm tra cài đặt và không gửi lại khi mở lại', async t => {
  const f = fixture(t);
  assert.equal(await f.service.installMenu(),true);
  assert.equal(await f.service.installMenu(),true);
  assert.equal(f.calls('sendMessage').length,1);
  const k = f.last().reply_markup;
  assert.equal(k.is_persistent,true);
  assert.deepEqual(k.keyboard.map(row => row.length),[2,2,2]);
  assert.deepEqual(f.calls('setMyCommands')[0].scope,{type:'chat',chat_id:String(owner)});
  assert.equal(f.calls('setChatMenuButton')[0].chat_id,String(owner));
  assert.equal(f.db.telegramMenu.verified,true);
  for (const {text} of k.keyboard.flat()) {
    assert.ok(shortcut(text));
    await f.message({text});
    assert.ok(f.last().reply_markup.inline_keyboard.length);
    assert.ok(f.last().text.length <= 4096);
  }
  await f.message({text:'/menu'});
  assert.deepEqual(f.last().reply_markup,welcome().reply_markup);
  assert.ok(f.calls('getUpdates').every(b => b.allowed_updates.includes('callback_query')));
  f.service.configure({...f.settings,chatId:'987654'});
  assert.equal(f.db.telegramMenu,undefined);
  assert.ok(!JSON.stringify(f.db).includes(f.settings.botToken));
});

test('Nâng cấp menu hiện lối tắt lịch hằng ngày đúng một lần, chưa bật đăng', async t=>{
  const f=fixture(t);
  f.db.telegramMenu={version:2,verified:true};
  assert.ok(await f.service.installMenu());
  assert.ok(await f.service.installMenu());
  assert.equal(f.calls('sendMessage').length,1);
  assert.match(f.last().text,/08:00, 10:00, 13:00, 15:00, 19:00/);
  assert.ok(f.last().reply_markup.inline_keyboard.flat().some(b=>b.callback_data==='vd1:daily'));
  assert.ok(!f.db.inbox?.enabled);
});
test('Nâng cấp menu xoay sản phẩm giữ nguyên lịch và không tự bật đăng',async t=>{
  const f=fixture(t);
  f.db.telegramMenu={version:3,verified:true};
  f.db.calendar={days:[1],times:['07:19']};
  assert.ok(await f.service.installMenu());
  assert.ok(await f.service.installMenu());
  assert.equal(f.calls('sendMessage').length,1);
  assert.match(f.last().text,/Xoay sản phẩm/);
  assert.deepEqual(f.db.calendar,{days:[1],times:['07:19']});
  assert.ok(!f.db.inbox?.enabled);
});
test('Nâng menu ảnh cũ giữ nguyên lịch đã lưu chỉ nhận ảnh mới',async t=>{
  const f=fixture(t);
  f.db.telegramMenu={version:4,verified:true};
  f.db.calendar={days:[1],times:['08:00']};
  f.db.inbox={enabled:false,used:[],daily:{profile:f.db.profile,routes:{},common:[]}};
  const before=JSON.stringify(f.db.inbox);
  assert.ok(await f.service.installMenu());
  assert.ok(await f.service.installMenu());
  assert.equal(f.calls('sendMessage').length,1);
  assert.match(f.last().text,/Chỉ dùng ảnh mới/);
  assert.equal(JSON.stringify(f.db.inbox),before);
  assert.equal(require('../lib/daily.cjs').draft(f.db).reusePhotos,false);
});
test('Tin cũ khi mở lại chỉ gợi ý một menu, không chạy lại lệnh điều khiển', async t => {
  const f = fixture(t);
  const late = text => ({ text, date: Math.floor(Date.now() / 1000) - 7200 });
  await f.message(late('/pause'));
  await f.message({ ...late('/help'), forward_origin: {} });
  await f.message({ ...late('🗂 Ảnh chờ'), from: { id: 777 } });
  assert.equal(f.calls('sendMessage').length, 0);
  assert.equal(f.db.paused, false);
  await f.message(late('🗂 Ảnh chờ'));
  await f.message(late('📷 Gửi ảnh'));
  await f.message(late('/photo'));
  assert.equal(f.calls('sendMessage').length, 1);
  assert.match(f.last().text, /30 phút/);
  assert.equal(f.last().reply_markup.is_persistent, true);
  assert.equal(f.service.connection().receipt.kind, 'delayed');
  await f.message({text:'/status'});
  assert.equal(f.calls('sendMessage').length, 2);
  assert.match(f.last().text, /TỔNG QUAN/);
  assert.equal(f.service.connection().receipt.kind, 'status');
  assert.equal(f.service.connection().receipt.accepted, true);
  assert.equal(f.db.jobs.length, 0);
  f.service.configure({...f.settings,chatId:'987654'});
  assert.equal(f.service.connection().receipt, undefined);
});

test('Chọn sản phẩm cho đúng một ảnh, bỏ lựa chọn đã hết hạn và không tự đăng', async t => {
  const f = fixture(t);
  const pic = {photo:[{file_id:'file'}]};
  await f.tap('pick.door304');
  assert.match(f.last().text,/Cửa inox 304/);
  await f.message(pic);
  assert.equal(fs.readdirSync(f.dir).length,1);
  assert.match(fs.readdirSync(f.dir)[0], /^Cua-304-tg-/);
  await f.message(pic);
  assert.equal(f.calls('getFile').length,1);
  await f.tap('pick.door430');
  f.advance(301000);
  await f.message(pic);
  assert.equal(f.calls('getFile').length,1);
  await f.tap('pick.panel');
  const cancel = f.last().reply_markup.inline_keyboard[0][1].callback_data.slice(4);
  await f.tap(cancel);
  await f.message(pic);
  assert.equal(f.calls('getFile').length,1);
  assert.ok(attachment({...pic,caption:'Cua-430'},'door304').error);
  assert.ok(attachment({...pic,media_group_id:'album'},'door304').error);
  assert.equal(attachment({...pic,caption:'Cua-430'},'door').topic,'door430');
  assert.equal(f.db.history.length,0);
  assert.equal(f.db.jobs.length,0);
});

test('Gửi thẳng ảnh chưa ghi tên rồi chọn hàng một lần, chỉ chủ mới có quyền lưu', async t=>{
  const f=fixture(t);
  const photo={photo:[{file_id:'private-photo-reference'}]};
  const pick=label=>f.last().reply_markup.inline_keyboard.flat().find(b=>b.text===label).callback_data.slice(4);
  await f.message(photo);
  assert.ok(f.last().reply_parameters.message_id>0);
  assert.equal(f.calls('getFile').length,0);
  assert.ok(!JSON.stringify(f.db).includes('private-photo-reference'));
  const first=pick('Nẹp U');
  await f.tap(first,{from:{id:99999}});
  await f.tap(first,{message:{message_id:7,date:1,chat:{type:'private',id:owner},from:{id:botId,is_bot:true}}});
  assert.equal(f.calls('getFile').length,0);
  await f.tap(first);
  assert.match(fs.readdirSync(f.dir)[0],/^Nep-U-tg-/);
  assert.match(f.last().text,/Đã nhận Nẹp U/);
  assert.ok(pick('📅 Hẹn đăng ảnh này'));
  await f.tap(first);
  await f.message(photo);
  const old=pick('Bản lề');
  f.advance(301000);
  await f.tap(old);
  await f.message(photo);
  const cancel=pick('Hủy nhận ảnh'), after=pick('Tay khóa');
  await f.tap(cancel);
  await f.tap(after);
  assert.equal(f.calls('getFile').length,1);
  assert.equal(f.db.jobs.length,0);
});
test('Kho bài Telegram đọc được khi không có ảnh, giữ đúng loại khi chọn hàng', async t => {
  const f = fixture(t);
  const keyboard = () => f.last().reply_markup.inline_keyboard.flat();
  const click = async label => {
    const b = keyboard().find(item => item.text.includes(label));
    assert.ok(b, label);
    await f.tap(b.callback_data.slice(4));
  };
  await f.message({text:'🗂 Ảnh chờ'});
  await click('Xem mẫu bài');
  await click('Phụ kiện cửa');
  await click('Bản lề');
  const first = f.last().text;
  assert.match(first, /bản lề/i);
  await click('Đổi mẫu');
  assert.notEqual(first, f.last().text);
  await click('Chủ kho');
  assert.match(f.last().text, /anh chị/i);
  await click('Ngắn gọn');
  assert.doesNotMatch(f.last().text, /tay khóa|gioăng/i);
  assert.equal(f.db.history.length + f.db.jobs.length + fs.readdirSync(f.dir).length, 0);
  await f.message({text:'📷 Gửi ảnh'});
  await click('Phụ kiện cửa');
  await click('Tay khóa');
  await f.message({photo:[{file_id:'file'}]});
  assert.match(fs.readdirSync(f.dir)[0], /^Tay-khoa-tg-/);
  assert.match(f.last().text, /Tay khóa/);
  const photo = [{file_id:'pic'}];
  assert.ok(attachment({photo, caption:'Bản lề'}, 'lock').error);
  assert.ok(attachment({photo, caption:'Nẹp V'}, 'nepu').error);
  assert.equal(attachment({photo, caption:'Phụ kiện cửa'}, 'seal').topic, 'seal');
  assert.equal(attachment({photo, caption:'Gioăng cửa'}, 'parts').topic, 'seal');
});

test('Xem ảnh đã dùng, chuyển bản logo, đổi ảnh và vô hiệu hóa nút khi tệp bị thay', async t => {
  const f = fixture(t);
  const action = (buttons, word) => buttons.inline_keyboard.flat().find(b => b.text.includes(word)).callback_data.slice(4);
  await f.tap('pick.door');
  await f.message({photo:[{file_id:'photo'}]});
  const file = path.join(f.dir, fs.readdirSync(f.dir)[0]);
  const view = action(f.last().reply_markup, 'Xem ảnh gốc');
  assert.ok(view.length < 60);
  await f.tap(view);
  assert.equal(f.calls('sendPhoto').length, 1);
  f.db.inbox = { enabled:false, used:[hash(fs.readFileSync(file))] };
  await f.message({text:'🗂 Ảnh chờ'});
  assert.match(f.last().text,/Đang chờ 0.*Đã dùng 1/);
  assert.equal(action(f.last().reply_markup, 'Xem ảnh ·'), view);
  await f.tap(view, {from:{id:99999}});
  assert.equal(f.calls('sendPhoto').length, 1);
  await f.tap(view);
  const photo = f.calls('sendPhoto').at(-1);
  assert.match(photo.get('caption'),/Ảnh gốc.*\n.*Đã dùng/);
  assert.equal(await photo.get('photo').text(), 'original');
  const toggle = action(JSON.parse(photo.get('reply_markup')), 'Xem ảnh có logo');
  fs.writeFileSync(path.join(f.dir,'Ban-le.png'), Buffer.from('image2'));
  f.advance(6000);
  await f.tap(toggle);
  const marked = f.calls('sendPhoto').at(-1);
  assert.equal(await marked.get('photo').text(),'marked');
  assert.match(marked.get('caption'),/Bản có logo.*2\/2/);
  await f.tap(action(JSON.parse(marked.get('reply_markup')), 'Ảnh trước'));
  assert.match(f.calls('sendPhoto').at(-1).get('caption'), /Ban-le.png.*Đang chờ/);
  fs.writeFileSync(file, Buffer.from('replaced'));
  await f.tap(view);
  assert.equal(f.calls('sendPhoto').length, 4);
  assert.match(f.last().text,/Ảnh đã đổi/);
  assert.equal(f.db.inbox.used.length, 1);
  assert.equal(f.db.jobs.length + f.db.history.length, 0);
});

test('Xem thử gửi đúng ảnh về chủ bot, bỏ callback người lạ, nhóm, bot khác và bản lặp', async t => {
  const f = fixture(t);
  await f.tap('preview',{from:{id:777}});
  await f.tap('preview',{message:{chat:{id:owner,type:'group'},message_id:1,from:{id:botId,is_bot:true},date:1}});
  await f.tap('preview',{message:{chat:{id:owner,type:'private'},message_id:1,from:{id:999,is_bot:true},date:1}});
  await f.tap('preview',{inline_message_id:'forward'});
  await f.tap('preview',{data:'vd1:post;anything'});
  assert.equal(f.calls('answerCallbackQuery').length,0);
  await f.tap('preview');
  await f.service.tick();
  assert.equal(f.calls('answerCallbackQuery').length,1);
  assert.equal(f.calls('sendPhoto').length,1);
  const photo = f.calls('sendPhoto')[0];
  assert.equal(photo.get('chat_id'),String(owner));
  assert.match(photo.get('caption'),/Nội dung thử/);
  assert.equal(photo.get('photo').type,'image/webp');
  assert.equal(f.count().previews,1);
  assert.equal(f.db.history.length,0);
});

test('Điều khiển lịch cần xác nhận đúng tin, chỉ dùng một lần và hết hạn sau 60 giây', async t => {
  const f = fixture(t);
  f.db.jobs.push({mode:'post',status:'queued',at:Date.now()+600000,groups:['Kho lạnh'],name:'Cửa'});
  const confirm = () => f.last().reply_markup.inline_keyboard[0][0].callback_data.slice(4);
  await f.tap('pause');
  const stale = confirm();
  assert.equal(f.db.paused,false);
  f.advance(61000);
  await f.tap(stale);
  assert.equal(f.db.paused,false);
  await f.tap('pause');
  const pause = confirm();
  await f.tap(pause);
  assert.equal(f.db.paused,true);
  await f.tap('resume');
  const resume = confirm();
  await f.tap(resume);
  await f.tap(resume);
  assert.equal(f.db.paused,false);
  assert.equal(f.count().resumes,1);
  await f.tap(pause);
  assert.equal(f.db.paused,false);
  f.db.paused = true;
  f.db.remotePaused = false;
  await f.tap('resume');
  assert.equal(f.db.paused,true);
  assert.equal(f.count().resumes,1);
});

test('Phân trang kết quả chỉ mở đúng nhóm đã xác minh, bỏ qua bài chờ duyệt và URL lạ', () => {
  const r = { groupId:'abc', group:'Kho', date:new Date().toISOString(), status:'posted',
    product:'Cửa', mode:'post', note:'https://www.facebook.com/groups/abc/posts/123/' };
  const db = {history:[r,{...r,note:'https://example.org/go'},{...r,groupId:'xyz'},{...r,status:'pending'},r]};
  const env = {db,now:Date.now()};
  const first = screen('results',env);
  const buttons = first.reply_markup.inline_keyboard.flat();
  assert.deepEqual(buttons.filter(b=>b.url).map(b=>b.url),[r.note]);
  assert.ok(buttons.some(b=>b.callback_data==='vd1:results.today.1'));
  assert.match(screen('results.today.1',env).text,/2\/2/);
  assert.match(screen('results.pending',env).text,/1 lượt/);
  assert.equal(screen('results.pending',env).reply_markup.inline_keyboard.flat().some(b=>b.url),false);
  assert.equal(screen('results.constructor',env),null);
});
