'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const { openStore, hash, parseGroups } = require('../lib/store.cjs');
const { personalDestination } = require('../lib/profile.cjs');
const { createServices } = require('../lib/services.cjs');
const { createInbox } = require('../lib/inbox.cjs');
const { createPlanner } = require('../lib/planner.cjs');
const { createTransfer } = require('../lib/transfer.cjs');
const slots = require('../ui/slots.js');
const { launch } = require('../app.cjs');
const { createDelivery } = require('../lib/delivery.cjs');

const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(),'vd-mobile-plan-'));
const jpg = Buffer.concat([Buffer.from([255,216,255,0,0,0]),Buffer.from('VuDatAgentLogoV1-test'),Buffer.from([255,217])]);
const owner=555555, bot=123456;
function fixture(t, app, geminiRequest, directory) {
  const dir = app?.dir || tmp();
  const store = app?.store || openStore(dir), {db}=store;
  let clock = app ? Date.now() : slots.parse('2040-01-01T23:55');
  const now = () => clock, run = async data => {
    sent.push(data);
    if (db.inbox?.inFlight && data.mobile) {
      const {prepare}=require('../lib/store.cjs');
      const {forGroup}=require('../lib/copy.cjs');
      const post={...prepare(data,db.groups),folderFile:data.folderFile,photoKey:data.mobile.photo};
      for(const group of post.targets)
        store.history(group,forGroup(post,data.variants,group),'posted','ok','post');
    }
    return { outcome:{ kind:'ok',text:'ok' } };
  };
  const planner = app?.planner || createPlanner({store,folder:dir,now,run});
  const writer = geminiRequest && require('../lib/gemini.cjs').createGemini({
    store,now,request:geminiRequest,vault:(data,read)=>read ? {key:'demo'} : 'test-sealed',
  });
  writer?.configure({key:'offline_gemini_fixture_key',enabled:true});
  const folder = app?.inbox.view().path || path.join(dir,'Anh');
  fs.mkdirSync(folder,{recursive:true});
  const inbox = app?.inbox || createInbox({
    store,writer,defaultPath:folder,now,run,busy:()=>false,notify(){},
    render:async file => ({topic:require('../lib/recognize.cjs').filename(file.name)||'sheet',
      url:'data:image/jpeg;base64,' + jpg.toString('base64')}),
  });
  db.profile = '12345';
  db.groups = [...parseGroups('Kho thử | facebook.com/groups/market\nKho hai | facebook.com/groups/testb'), personalDestination(db.profile)];
  const first = 'Panel-tg-' + 'a'.repeat(24) + '.jpg', second='Cua-304-tg-' + 'b'.repeat(24) + (app?'.webp':'.jpg');
  fs.writeFileSync(path.join(folder,first),Buffer.from('panel'));
  const selected = path.join(folder,second);
  fs.writeFileSync(selected,app ? app.bytes : Buffer.from('door'));
  let u, seq=0, mid=10, last, failPreview=false;
  const messages=[], images=[], sent=[];
  const delivery = createDelivery(store,dir);
  const service = createServices({
    test:true, store, inbox, planner, delivery, directory, defaultPath:folder, now, busy:()=>false,refresh(){},
    request:async(url,o)=>{
      const method=url.split('/').at(-1);
      if(method==='incoming.jpg') return new Response(jpg);
      const p=o.body instanceof FormData ? o.body : JSON.parse(o.body);
      let result=true;
      if(method==='getUpdates') result=[u];
      if(method==='getFile') result={file_path:'products/incoming.jpg',file_size:jpg.length};
      if(method==='sendPhoto'){
        images.push(p);
        if(failPreview) throw Error('offline');
        result={message_id:++mid};
        p.sentId=result.message_id;
      }
      if(method==='sendMessage'||method==='editMessageText'){
        last={...p,message_id:p.message_id || ++mid};
        messages.push(last);
        result={...last,chat:{id:owner}};
        for(const b of p.reply_markup?.inline_keyboard?.flat() || [])
          if(b.callback_data) assert.ok(Buffer.byteLength(b.callback_data)<=64);
      }
      return {ok:true,json:async()=>({ok:true,result})};
    },
  });
  service.configure({telegram:true,telegramPhotos:true,chatId:String(owner),botToken:bot+':'+'x'.repeat(35)});
  const m=()=>({message_id:++mid, date:Math.floor(clock/1000),chat:{type:'private',id:owner},from:{id:owner}});
  async function push(obj){u={update_id:++seq,...obj};await service.tick();}
  const message=text=>push({message:{...m(),text}});
  const button=part=>{
    const b=last.reply_markup?.inline_keyboard?.flat().find(b=>b.text.includes(part));
    assert.ok(b?.callback_data,part+' missing from '+last.text);
    return {data:b.callback_data,message_id:last.message_id};
  };
  const tap=(b,who=owner)=>{
    const x=typeof b==='string'?button(b):b;
    return push({callback_query:{id:'tap'+seq,data:x.data,from:{id:who},
      message:{...m(),message_id:x.message_id,from:{id:bot,is_bot:true},...(x.photo?{photo:[{}]}:{text:'test'})}}});
  };
  async function start(){
    await message('📅 Lịch đăng');
    await tap('Hẹn bài mới');
    const rows=last.reply_markup.inline_keyboard;
    const row=rows.find(r=>r.some(b=>b.text.includes('Cua-304')));
    assert.ok(row);
    await tap({data:row.find(b=>b.text.includes('Hẹn')).callback_data,message_id:last.message_id});
    assert.match(last.text,/CHỌN NƠI/);
    await tap('Kho thử');
  }
  async function review(){
    await start();
    await tap('Chọn giờ');
    await tap('+15 phút');
  }
  return {store,db,planner,delivery,inbox,folder,dir,selected,first,service,now,tap,message,last:()=>last,button,
    upload:()=>push({message:{...m(),photo:[{file_id:'incoming'}]}}),
    start,review,images,messages,sent,advance:n=>clock+=n,failPreview:()=>failPreview=true};
}

async function openDaily(f) {
  await f.message('📅 Lịch đăng');
  await f.tap('Lịch hằng ngày');
}
async function dailySlot(f) {
  f.advance(f.db.inbox.nextAt-f.now());
  await f.inbox.tick();
  assert.ok(f.db.inbox.enabled,f.db.inbox.last);
}
function photoButton(f,part) {
  const image=f.images.at(-1);
  const buttons=JSON.parse(image.get('reply_markup')).inline_keyboard.flat();
  const choice=buttons.find(x=>x.text.includes(part));
  assert.ok(choice,part+' missing from '+buttons.map(x=>x.text).join(' · '));
  assert.ok(Buffer.byteLength(choice.callback_data)<=64);
  return {message_id:image.sentId,photo:true,data:choice.callback_data};
}
test('Lịch nhanh 5 chạm chọn nơi, xem đủ mẫu, xác nhận và sửa từng giờ mà không thay lịch gốc',async t=>{
  const f=fixture(t);
  await f.message('📅 Lịch đăng');
  await f.tap('⚡ Mẫu 5 giờ');
  assert.ok(f.button('08:00 📦 Cửa inox 430'));
  assert.ok(f.button('13:00 🏷 Nẹp'));
  await f.tap('Kho hai');
  await f.tap('Xem trước khi bật');
  assert.match(f.last().text,/19:00.*Cửa inox 430/);
  assert.match(f.last().text,/Kho hai/);
  assert.ok(!f.db.inbox?.enabled);
  assert.equal(f.db.calendar,undefined);
  const save=f.button('Bật tự đăng');
  await f.tap(save,98765);
  assert.ok(!f.db.inbox?.enabled);
  await f.tap(save);
  const plan=f.db.inbox.daily;
  assert.deepEqual(plan.stock.hours,['08:00','19:00']);
  assert.deepEqual(plan.common,['testb']);
  assert.deepEqual(plan.slotProducts,{'10:00':'group.sheet','13:00':'group.trim','15:00':'group.parts'});
  assert.ok(plan.reusePhotos);
  const before=JSON.stringify(f.db.inbox);
  await f.message('📅 Lịch đăng');
  for(const k of ['Sửa lịch nhanh','13:00','Ngẫu nhiên','Xem lại thay đổi']) await f.tap(k);
  assert.equal(JSON.stringify(f.db.inbox),before);
  await f.tap('Lưu thay đổi');
  assert.equal(f.db.inbox.daily.slotProducts['13:00'],'random');
  await f.message('📅 Lịch đăng');
  await f.tap('Sửa lịch nhanh');
  assert.ok(f.button('13:00 🎲'));
  await f.tap('Tùy chỉnh');
  for (const k of ['Ưu tiên hàng tồn','Sản phẩm theo giờ','Đổi tỷ lệ','Chọn thứ','Thêm giờ','Dùng lại ảnh cũ','Chọn nơi chung'])
    assert.ok(f.button(k));
  assert.equal(f.sent.length,0);
});
test('Hẹn nhanh một nhóm gộp ảnh, bài và xác nhận, lần sau dùng lại nơi với 3 chạm',async t=>{
  const f=fixture(t);
  await f.message('🗂 Ảnh chờ');
  const row=(name)=>f.last().reply_markup.inline_keyboard.find(r=>r[0].text.includes(name));
  const key=(r,label)=>({data:r.find(b=>b.text.includes(label)).callback_data,message_id:f.last().message_id});
  await f.tap(key(row('Cua-304'),'Hẹn'));
  const id=f.last().message_id;
  await f.tap(key(row('Kho hai'),'⚡ 5 phút'));
  assert.equal(f.last().message_id,id);
  assert.equal(f.images.length,1);
  const caption=f.images[0].get('caption');
  assert.match(caption,/Kho hai/);
  assert.match(caption,/Chưa hẹn/);
  const approve=photoButton(f,'Xác nhận hẹn');
  assert.equal(f.db.jobs.length,0);
  await f.tap(approve);
  await f.tap(approve);
  assert.equal(f.db.jobs.length,1);
  assert.equal(f.db.jobs[0].at,f.now()+300000);
  assert.deepEqual(f.db.jobs[0].ids,['testb']);
  f.advance(300000);
  await f.planner.tick();
  assert.equal(f.sent.length,1);
  assert.ok(caption.includes(f.sent[0].text));
  await f.message('🗂 Ảnh chờ');
  assert.match(f.last().text,/⚡ 5 phút · Kho hai/);
  const fast=key(row('Panel'),'⚡ 5 phút');
  await f.tap(fast);
  assert.match(f.images.at(-1).get('caption'),/Kho hai/);
  await f.tap(photoButton(f,'Xác nhận hẹn'));
  assert.equal(f.db.jobs.length,2);
  assert.equal(f.db.jobs[0].at,f.now()+300000);
  assert.deepEqual(f.db.jobs[0].ids,['testb']);
});
test('Hẹn nhanh từ ảnh vừa nhận không cần gửi lại, chặn đổi nhóm và xử lý trùng phút',async t=>{
  const f=fixture(t);
  f.db.jobs.push({status:'done',mode:'post',photoKey:hash('old'),ids:['market'],groups:['Kho thử']});
  await f.upload();
  await f.tap('Nẹp V');
  assert.match(f.last().text,/Đã nhận Nẹp V/);
  const quick=f.button('⚡ 5 phút · Kho thử');
  f.db.groups[0].name='Tên mới';
  await f.tap(quick);
  assert.equal(f.images.length,0);
  assert.match(f.last().text,/đã đổi/);
  f.db.groups[0].name='Kho thử';
  f.db.jobs.push({status:'queued',mode:'post',ids:['testb'],at:f.now()+300000});
  await f.tap(quick);
  assert.match(f.last().text,/Giờ này đã có lịch/);
  assert.equal(f.images.length,0);
  f.db.jobs.pop();
  await f.tap(quick);
  assert.match(f.images.at(-1).get('caption'),/Nẹp V/);
  await f.tap(photoButton(f,'Xác nhận hẹn'));
  assert.equal(f.db.jobs[0].status,'queued');
  assert.deepEqual(f.db.jobs[0].ids,['market']);
  assert.equal(f.sent.length,0);
});
test('Hẹn nhanh đổi lời, giờ, nơi, nhiều nhóm, chặn nút cũ và ảnh đổi trước khi lưu',async t=>{
  const f=fixture(t);
  await f.start();
  await f.tap('⚡ Hẹn 5 phút');
  const confirm=photoButton(f,'Xác nhận hẹn');
  const first=f.images.at(-1).get('caption');
  await f.tap(photoButton(f,'Viết bài khác'));
  assert.notEqual(f.images.at(-1).get('caption'),first);
  await f.tap(confirm);
  assert.equal(f.db.jobs.length,0);
  await f.tap(photoButton(f,'Đổi giờ'));
  await f.tap('+30 phút');
  await f.tap(photoButton(f,'Đổi nơi'));
  await f.tap('Kho hai');
  await f.tap('Hẹn 15 phút');
  assert.match(f.last().text,/2 nơi/);
  assert.ok(f.messages.some(x=>x.text.includes('1/2 · Kho thử')));
  assert.ok(f.messages.some(x=>x.text.includes('2/2 · Kho hai')));
  fs.writeFileSync(f.selected,'changed');
  await f.tap('Xác nhận hẹn');
  assert.equal(f.db.jobs.length,0);
  assert.equal(f.sent.length,0);
});
test('Sản phẩm theo giờ qua ba ngày, ưu tiên nẹp cũ rồi mới thay hàng đúng giờ, giữ các giờ khác',async t=>{
  const f=fixture(t);
  for(const name of ['Cua-430','Nep-U','Ban-le']) fs.writeFileSync(path.join(f.folder,name+'.jpg'),name);
  await openDaily(f);
  for(const key of ['Chọn nơi chung','Kho thử','Dùng 1 nơi','📍 15:00','Bỏ chọn hết','Kho hai','Dùng 1 nơi',
    'Ưu tiên hàng tồn','Cửa inox 430','2 tồn / 3 khác','Chọn giờ hàng tồn','08:00','19:00','Dùng 2 giờ',
    'Sản phẩm theo giờ','08:00']) await f.tap(key);
  assert.match(f.last().text,/đang dành cho hàng tồn/);
  for(const key of ['10:00','Panel','13:00','Nẹp & thanh la','15:00','Phụ kiện cửa','Về lịch',
    'Lưu, chưa bật']) await f.tap(key);
  assert.match(f.last().text,/ảnh cũ cùng loại với bài mới → chọn mặt hàng khác/);
  for(const line of ['08:00 · 📦 Cửa inox 430','10:00 · 🏷 Panel','13:00 · 🏷 Nẹp & thanh la',
      '15:00 · 🏷 Phụ kiện cửa','19:00 · 📦 Cửa inox 430']) assert.ok(f.last().text.includes(line),f.last().text);
  await f.tap('Xác nhận lưu, chưa bật');
  assert.equal(f.db.inbox.enabled,false);
  const saved=openStore(f.dir).db;
  assert.deepEqual(saved.inbox.daily.slotProducts,{'10:00':'group.sheet','13:00':'group.trim','15:00':'group.parts'});
  assert.deepEqual(require('../lib/inbox.cjs').portable(saved.inbox,saved.groups).daily,saved.inbox.daily);
  f.db.inbox=saved.inbox;
  await openDaily(f);
  await f.tap('Xem trước khi bật');
  await f.tap('Bật tự đăng');
  for (let i=0;i<15;i++) {
    const time=slots.local(f.db.inbox.nextAt).slice(11);
    if (i===7) fs.writeFileSync(path.join(f.folder,'Tay-khoa.jpg'),'lock');
    if (i===12) {
      fs.unlinkSync(path.join(f.folder,'Nep-U.jpg'));
      await f.message('🗂 Ảnh chờ');
      await f.tap('Xem ảnh có logo và nội dung');
      assert.match(f.images.at(-1).get('caption'),/13:00 · Nẹp & thanh la → chọn Bản lề/);
    }
    const sample=await f.inbox.preview(f.inbox.view(),{readOnly:true});
    await dailySlot(f);
    const item=f.sent.at(-1);
    assert.equal(sample.text,item.text);
    assert.deepEqual(item.ids,[time==='15:00'?'testb':'market']);
    if(i===7) {
      assert.ok(sample.reused);
      assert.equal(item.folderFile,'Nep-U.jpg');
      assert.notEqual(item.text,f.sent[2].text);
      assert.equal(sample.replacement,undefined);
    }
    if(i===12) {
      assert.equal(item.folderFile,'Ban-le.jpg');
      assert.ok(sample.reused);
      assert.notEqual(item.text,f.sent[3].text);
      assert.match(item.text,/bản lề/i);
      assert.doesNotMatch(item.text,/nẹp|thay cho lượt này/i);
      assert.match(f.db.inbox.last,/13:00 · Nẹp & thanh la → chọn Bản lề/);
      assert.equal(f.db.inbox.daily.slotProducts['13:00'],'group.trim');
    } else {
      assert.equal(item.product,['door430','sheet','trim','parts','door430'][i%5]);
    }
  }
  assert.equal(f.sent.length,15);
});
test('Sản phẩm theo giờ chọn đúng loại, đổi giờ, xóa và kiểm tra cấu hình chuyển máy',async t=>{
  const f=fixture(t);
  fs.writeFileSync(path.join(f.folder,'Nep-U.jpg'),'trim');
  await openDaily(f);
  for (const k of ['Chọn nơi chung','Kho thử','Dùng 1 nơi','🕒 08:00','Chọn sản phẩm giờ này',
    'Chọn từng loại','Nẹp V','Về lịch','🕒 08:00','Đổi giờ','07 giờ','50','Xem trước khi bật','Bật tự đăng']) await f.tap(k);
  assert.deepEqual(f.db.inbox.daily.slotProducts,{'07:50':'nepv'});
  await dailySlot(f);
  assert.match(f.db.inbox.last,/07:50.*Nẹp V/);
  assert.equal(f.sent.length,1);
  assert.equal(f.sent[0].product,'door304');
  assert.doesNotMatch(f.sent[0].text,/nẹp/i);
  for(const config of [{'10:00':'unknown'}, {'18:20':'random'}, ['smart'],null]) {
    const copy=structuredClone(f.db.inbox);
    copy.daily.slotProducts=config;
    assert.throws(()=>require('../lib/inbox.cjs').portable(copy,f.db.groups),/sản phẩm/);
  }
  await openDaily(f);
  for(const k of ['🕒 07:50','Bỏ giờ này','Xem lại thay đổi','Lưu thay đổi']) await f.tap(k);
  assert.equal(f.db.inbox.daily.slotProducts,undefined);
});
test('Nẹp mới rồi nẹp cũ với lời khác, hết ảnh thay bằng mặt hàng được phép rồi tự về nẹp',async t=>{
  const f=fixture(t);
  const put=name=>fs.writeFileSync(path.join(f.folder,name+'.jpg'),name);
  put('Nep-U');
  await openDaily(f);
  for (const k of ['Chỉ 08:00','Chọn nơi chung','Kho hai','Dùng 1 nơi','Xoay sản phẩm','Panel',
    'Dùng thứ tự này','Sản phẩm theo giờ','08:00','Nẹp & thanh la','Về lịch','Xem trước khi bật','Bật tự đăng'])
    await f.tap(k);
  await dailySlot(f);
  put('Nep-V');
  await dailySlot(f);
  f.db.inbox=openStore(f.dir).db.inbox;
  await dailySlot(f);
  assert.deepEqual(f.sent.map(p=>p.folderFile),['Nep-U.jpg','Nep-V.jpg','Nep-U.jpg']);
  const {copySignature}=require('../lib/caption.cjs');
  assert.notEqual(copySignature(f.sent[2].text),copySignature(f.sent[0].text));
  f.db.inbox.hiddenPhotos=[hash('Nep-U')];
  f.db.inbox.skipPhotos=[hash('Nep-V')];
  const sample=await f.inbox.preview(f.inbox.view(),{readOnly:true});
  assert.match(sample.replacement,/Nẹp.*→ chọn Panel/);
  assert.equal(sample.filename,f.first);
  assert.ok(!sample.reused);
  assert.deepEqual(f.db.inbox.skipPhotos,[hash('Nep-V')]);
  await dailySlot(f);
  assert.equal(f.sent[3].text,sample.text);
  assert.equal(f.sent[3].folderFile,f.first);
  assert.deepEqual(f.sent[3].ids,['testb']);
  assert.doesNotMatch(f.sent[3].text,/nẹp/i);
  await dailySlot(f);
  assert.equal(f.sent[4].folderFile,'Nep-V.jpg');
  assert.notEqual(f.sent[4].text,f.sent[1].text);
  assert.equal(f.db.inbox.daily.slotProducts['08:00'],'group.trim');
  assert.deepEqual(f.db.inbox.used,[hash('Nep-U'),hash('Nep-V'),hash('panel')]);
});
test('Ảnh thay tôn trọng tắt dùng ảnh cũ, ảnh đã hẹn, chưa rõ kết quả và danh sách xoay',async t=>{
  const f=fixture(t);
  fs.writeFileSync(path.join(f.folder,'Nep-U.jpg'),'trim');
  await openDaily(f);
  for (const k of ['Chỉ 08:00','Chọn nơi chung','Kho thử','Dùng 1 nơi','Dùng lại ảnh cũ',
    'Xoay sản phẩm','Panel','Dùng thứ tự này','Sản phẩm theo giờ','08:00','Nẹp & thanh la','Về lịch',
    'Xem trước khi bật','Bật tự đăng']) await f.tap(k);
  await dailySlot(f);
  await dailySlot(f);
  assert.deepEqual(f.sent.map(p=>p.product),['trim','sheet']);
  await dailySlot(f);
  assert.match(f.db.inbox.last,/Bỏ qua khung/);
  await openDaily(f);
  for(const k of ['Dùng lại ảnh cũ','Xem lại thay đổi','Lưu thay đổi']) await f.tap(k);
  // An uncertain send to a different group blocks this photo everywhere.
  // An uncertain send to this destination would stop all posts to it.
  f.db.history.unshift({...f.db.history.find(r=>r.photoKey===hash('trim')),status:'uncertain',groupId:'testb'});
  f.db.jobs.push({at:f.now()+7*86400000,status:'queued',mode:'post',photoKey:hash('panel'),ids:['testb']});
  await dailySlot(f);
  assert.equal(f.sent.length,2);
  assert.match(f.db.inbox.last,/Bỏ qua khung/);
  f.db.jobs.pop();
  await dailySlot(f);
  assert.equal(f.sent.at(-1).folderFile,f.first);
  assert.notEqual(f.sent.at(-1).text,f.sent[1].text);
  assert.match(f.db.inbox.last,/Nẹp.*→ chọn Panel.*Ảnh cũ · Bài mới/);
});
test('Thay hàng không lấn vào giờ hàng tồn hoặc dùng ảnh của hàng tồn khi hết hàng thường',async t=>{
  const f=fixture(t);
  fs.unlinkSync(path.join(f.folder,f.first));
  fs.writeFileSync(path.join(f.folder,'Cua-430.jpg'),'door430');
  await openDaily(f);
  for(const k of ['Chọn nơi chung','Kho thử','Dùng 1 nơi','Ưu tiên hàng tồn','Cửa inox 430',
    '2 tồn / 3 khác','Chọn giờ hàng tồn','08:00','19:00','Dùng 2 giờ','Sản phẩm theo giờ',
    '10:00','Chọn từng loại','Nẹp V','Về lịch','Xem trước khi bật','Bật tự đăng']) await f.tap(k);
  await dailySlot(f);
  await dailySlot(f);
  assert.deepEqual(f.sent.map(p=>p.product),['door430']);
  assert.match(f.db.inbox.last,/10:00.*Nẹp V.*Bỏ qua khung/);
  assert.deepEqual(f.db.inbox.daily.stock.hours,['08:00','19:00']);
});
test('Tự chọn theo lịch sử ưu tiên loại chưa đăng và lâu nhất chưa đăng, giữ khung hàng tồn',async t=>{
  const f=fixture(t);
  fs.writeFileSync(path.join(f.folder,'Nep-U.jpg'),'trim');
  fs.writeFileSync(path.join(f.folder,'Ban-le.jpg'),'hinge');
  await openDaily(f);
  for(const key of ['Chọn nơi chung','Kho thử','Dùng 1 nơi','Xoay sản phẩm','Panel','Phụ kiện cửa',
    'Nẹp & thanh la','Dùng thứ tự này','Ưu tiên hàng tồn','Cửa inox 304','2 tồn / 3 khác',
    'Chọn giờ hàng tồn','08:00','19:00','Dùng 2 giờ','Sản phẩm theo giờ','Tự chọn mọi giờ thường',
    'Về lịch','Xem trước khi bật','Bật tự đăng']) await f.tap(key);
  assert.deepEqual(f.db.inbox.daily.slotProducts,{'10:00':'smart','13:00':'smart','15:00':'smart'});
  f.db.history.unshift({mode:'post',status:'posted',filename:f.first,caption:'Tấm panel hôm trước',groupId:'market'});
  f.db.history.unshift({mode:'post',status:'pending',filename:'Ban-le.jpg',caption:'Bản lề hôm qua',groupId:'market'});
  for(let i=0;i<10;i++) await dailySlot(f);
  const day=['door304','trim','sheet','parts','door304'];
  assert.deepEqual(f.sent.map(x=>x.product),day.concat(day));
  assert.equal(f.db.inbox.daily.productCursor,0);
});
test('Ngẫu nhiên theo từng khung giữ kết quả từ xem thử đến đăng, không vượt danh sách đã chọn',async t=>{
  const f=fixture(t);
  for(let i=0;i<6;i++) fs.writeFileSync(path.join(f.folder,'Cua-304-'+i+'.jpg'),'door-'+i);
  fs.writeFileSync(path.join(f.folder,'Nep-U.jpg'),'trim');
  await openDaily(f);
  for(const key of ['Chọn nơi chung','Kho thử','Dùng 1 nơi','Xoay sản phẩm','Cửa kho lạnh','Panel',
    'Dùng thứ tự này','Sản phẩm theo giờ','Ngẫu nhiên mọi giờ thường','Về lịch',
    'Xem trước khi bật','Bật tự đăng']) await f.tap(key);
  const picks=new Set();
  for(let i=0;i<12;i++) {
    const first=await f.inbox.preview(f.inbox.view(),{readOnly:true});
    const restored=openStore(f.dir).db;
    f.db.inbox=restored.inbox;
    const again=await f.inbox.preview(f.inbox.view(),{readOnly:true});
    assert.equal(first.key,again.key);
    await dailySlot(f);
    assert.equal(f.sent.at(-1).folderFile,first.filename);
    picks.add(f.sent.at(-1).product);
  }
  assert.deepEqual(picks,new Set(['door304','sheet']));
  await openDaily(f);
  for(const k of ['Sản phẩm theo giờ','10:00','Tự chọn theo lịch sử','13:00','Nẹp & thanh la','15:00',
    'Theo vòng chung','Về lịch','Xem lại thay đổi','Lưu thay đổi']) await f.tap(k);
  assert.deepEqual(f.db.inbox.daily.slotProducts,{'08:00':'random','10:00':'smart','13:00':'group.trim','19:00':'random'});
  await dailySlot(f);
  assert.equal(f.sent.at(-1).product,'trim');
});
test('Giờ hàng tồn 08:00 và 19:00 theo tỷ lệ 2/3 khớp xem thử, đúng nơi, lưu và mở lại',async t=>{
  const f=fixture(t);
  fs.writeFileSync(path.join(f.folder,'Cua-430.jpg'),'stock');
  fs.writeFileSync(path.join(f.folder,'Nep-U.jpg'),'trim');
  await openDaily(f);
  for (const key of ['Chọn nơi chung','Kho thử','Dùng 1 nơi','📍 19:00','Bỏ chọn hết',
    'Kho hai','Dùng 1 nơi','Ưu tiên hàng tồn','Cửa inox 430','2 tồn / 3 khác','Chọn giờ hàng tồn']) await f.tap(key);
  assert.match(f.last().text,/Đã chọn 0\/2/);
  await f.tap('19:00');
  assert.ok(!f.last().reply_markup.inline_keyboard.flat().some(b=>b.text.includes('Dùng 2 giờ')));
  await f.tap('08:00');
  await f.tap('13:00');
  assert.match(f.last().text,/Đã đủ giờ/);
  await f.tap('Dùng 2 giờ này');
  await f.tap('Lưu, chưa bật');
  for (const time of ['08:00','19:00']) assert.ok(f.last().text.includes(time+' · 📦 Cửa inox 430'));
  for (const time of ['10:00','13:00','15:00']) assert.ok(f.last().text.includes(time+' · 🔄 Sản phẩm khác'));
  await f.tap('Xác nhận lưu, chưa bật');
  assert.equal(f.db.inbox.enabled,false);
  const saved=openStore(f.dir).db;
  assert.deepEqual(saved.inbox.daily.stock.hours,['08:00','19:00']);
  assert.deepEqual(require('../lib/inbox.cjs').portable(saved.inbox,saved.groups).daily,saved.inbox.daily);
  f.db.inbox=saved.inbox;
  await openDaily(f);
  await f.tap('Xem trước khi bật');
  await f.tap('Bật tự đăng');
  for(let i=0;i<10;i++) {
    if(i===3) f.db.inbox=openStore(f.dir).db.inbox;
    const time=slots.local(f.db.inbox.nextAt).slice(11);
    const preview=await f.inbox.preview(f.inbox.view(),{readOnly:true});
    const expected=time==='08:00'||time==='19:00';
    assert.equal(!!preview.promoted,expected);
    await dailySlot(f);
    assert.equal(f.sent.length,i+1,f.db.inbox.last);
    assert.equal(f.sent[i].product==='door430',expected);
    assert.equal(f.sent[i].text,preview.text);
    assert.deepEqual(f.sent[i].ids,[time==='19:00'?'testb':'market']);
  }
  assert.equal(f.sent.filter(x=>x.product==='door430').length,4);
});
test('Giờ hàng tồn giữ khi đổi số lượt, không bị dời nếu trùng lịch riêng, hoàn tác và chia đều',async t=>{
  const f=fixture(t);
  await openDaily(f);
  for (const key of ['Chọn nơi chung','Kho thử','Dùng 1 nơi','Ưu tiên hàng tồn','Cửa inox 304',
    '2 tồn / 3 khác','Chọn giờ hàng tồn','08:00','19:00','Dùng 2 giờ','Đổi tỷ lệ','5 lượt',
    'Xem trước khi bật','Bật tự đăng']) await f.tap(key);
  const original=structuredClone(f.db.inbox.daily.stock);
  assert.deepEqual(original.hours,['08:00','19:00']);
  assert.equal(original.remaining,5);
  f.db.jobs.push({at:f.db.inbox.nextAt,mode:'post',status:'queued',ids:['testb'],name:'Bài riêng',groups:['Kho hai']});
  const sample=await f.inbox.preview(f.inbox.view(),{readOnly:true});
  assert.ok(!sample.promoted);
  await dailySlot(f);
  assert.equal(f.sent.length,0);
  f.db.jobs[0].status='done';
  await dailySlot(f);
  assert.equal(f.sent.at(-1).product,'sheet');
  assert.deepEqual(f.db.inbox.daily.stock,original);
  await openDaily(f);
  for(const key of ['Chọn giờ hàng tồn','Chọn lại từ đầu','10:00','13:00','Quay lại không đổi',
    'Xem lại thay đổi','Lưu thay đổi']) await f.tap(key);
  assert.deepEqual(f.db.inbox.daily.stock,original);
  await openDaily(f);
  for(const key of ['Chọn giờ hàng tồn','Tự chia đều','Xem lại thay đổi','Lưu thay đổi']) await f.tap(key);
  assert.equal(f.db.inbox.daily.stock.hours,undefined);
  const {stockSlot}=require('../lib/rotation.cjs');
  assert.deepEqual(f.db.calendar.times.filter(t=>stockSlot(f.db.inbox.daily,t)),['10:00','15:00']);
  assert.equal(f.db.inbox.daily.stock.remaining,5);
});
test('Giờ hàng tồn theo giờ đã sửa, phải chọn lại nếu xóa giờ, kiểm tra cả dữ liệu chuyển máy',async t=>{
  const f=fixture(t);
  await openDaily(f);
  for(const key of ['Ưu tiên hàng tồn','Cửa inox 304','2 tồn / 3 khác','Chọn giờ hàng tồn','08:00','19:00',
    'Dùng 2 giờ','🕒 08:00','Đổi giờ','07 giờ','30','Lưu, chưa bật','Xác nhận lưu, chưa bật']) await f.tap(key);
  assert.deepEqual(f.db.inbox.daily.stock.hours,['07:30','19:00']);
  const {portable}=require('../lib/inbox.cjs');
  for(const hours of [['07:30','07:30'],['07:30','19:10'],['07:30'],[],null,'19:00']) {
    const malformed=structuredClone(f.db.inbox);
    malformed.daily.stock.hours=hours;
    assert.throws(()=>portable(malformed,f.db.groups),/Giờ hàng tồn/);
  }
  await openDaily(f);
  for(const key of ['🕒 19:00','Bỏ giờ này','Lưu, chưa bật']) await f.tap(key);
  assert.match(f.last().text,/Chọn giờ hàng tồn/);
  assert.deepEqual(f.db.calendar.times,['07:30','10:00','13:00','15:00','19:00']);
  for(const key of ['Chọn giờ hàng tồn','15:00','Dùng 2 giờ','Lưu, chưa bật','Xác nhận lưu, chưa bật']) await f.tap(key);
  assert.deepEqual(f.db.inbox.daily.stock.hours,['07:30','15:00']);
  await openDaily(f);
  for (const key of ['Đổi tỷ lệ','1 tồn / 3 khác','Lưu, chưa bật','Xác nhận lưu, chưa bật']) await f.tap(key);
  assert.equal(f.db.inbox.daily.stock.hours,undefined);
});
test('Tỷ lệ Telegram 2/3 và 1/4 có đúng giờ, lưu qua khởi động, đổi riêng tỷ lệ giữ nơi đăng',async t=>{
  const f=fixture(t);
  fs.writeFileSync(path.join(f.folder,'Cua-430.jpg'),'stock');
  fs.writeFileSync(path.join(f.folder,'Nep-U.jpg'),'trim');
  fs.writeFileSync(path.join(f.folder,'Ban-le.jpg'),'hinge');
  await openDaily(f);
  for (const key of ['Chọn nơi chung','Kho hai','Kho thử','Dùng 2 nơi','Xoay sản phẩm',
    'Panel','Nẹp & thanh la','Phụ kiện cửa','Dùng thứ tự này','Ưu tiên hàng tồn','Cửa inox 430',
    '2 tồn / 3 khác','Xem trước khi bật']) await f.tap(key);
  assert.match(f.last().text,/10:00 · 📦 Cửa inox 430/);
  assert.match(f.last().text,/15:00 · 📦 Cửa inox 430/);
  assert.match(f.last().text,/13:00 · 🔄 Sản phẩm khác/);
  await f.tap('Bật tự đăng');
  const read=()=>openStore(f.dir).db;
  const runDay=async expected=>{
    for (const product of expected) {
      const sample=await f.inbox.preview(f.inbox.view(),{readOnly:true});
      assert.equal(!!sample.promoted,product==='door430');
      await dailySlot(f);
      assert.equal(f.sent.at(-1).product,product);
      assert.equal(f.sent.at(-1).text,sample.text);
      assert.deepEqual(f.sent.at(-1).ids,['testb','market']);
    }
  };
  await runDay(['sheet','door430','trim','door430','parts']);
  await openDaily(f);
  await f.tap('Đổi tỷ lệ');
  await f.tap('1 tồn / 4 khác');
  assert.deepEqual(f.db.inbox.daily.stock.ratio,{count:2,total:5});
  assert.match(f.last().text,/13:00 · 📦 Cửa inox 430/);
  await f.tap('Xem lại thay đổi');
  await f.tap('Lưu thay đổi');
  const saved=read();
  f.db.inbox=saved.inbox;
  assert.deepEqual(saved.inbox.daily.stock,{product:'door430',repeat:true,ratio:{count:1,total:5}});
  assert.deepEqual(saved.calendar.times,slots.daily().times);
  assert.deepEqual(require('../lib/inbox.cjs').portable(saved.inbox,saved.groups).daily,saved.inbox.daily);
  await runDay(['sheet','trim','door430','parts','sheet']);
  assert.equal(f.sent.length,10);
});
test('Tỷ lệ đổi giữa ngày không đăng bù hay đặt lại số lượt còn lại và không áp dụng nếu hủy',async t=>{
  const f=fixture(t);
  await openDaily(f);
  for (const key of ['Chọn nơi chung','Kho thử','Dùng 1 nơi','Ưu tiên hàng tồn','Cửa inox 304',
    '2 tồn / 3 khác','Đổi tỷ lệ','5 lượt','Xem trước khi bật','Bật tự đăng']) await f.tap(key);
  await dailySlot(f);
  await dailySlot(f);
  const next=f.db.inbox.nextAt;
  assert.equal(f.db.inbox.daily.stock.remaining,4);
  await openDaily(f);
  for(const key of ['Đổi tỷ lệ','1 tồn / 4 khác','Thoát không lưu']) await f.tap(key);
  assert.deepEqual(f.db.inbox.daily.stock.ratio,{count:2,total:5});
  await openDaily(f);
  for(const key of ['Đổi tỷ lệ','1 tồn / 4 khác','Xem lại thay đổi','Lưu thay đổi']) await f.tap(key);
  assert.equal(f.db.inbox.nextAt,next);
  assert.equal(f.sent.length,2);
  assert.deepEqual(f.db.inbox.daily.stock,{product:'door304',remaining:4,ratio:{count:1,total:5}});
  await dailySlot(f);
  assert.equal(f.db.inbox.daily.stock.remaining,3);
  assert.equal(f.sent.at(-1).product,'door304');
});
test('Tỷ lệ đủ mọi số khung và giữ nguyên lịch kiểu cũ, không chấp nhận dữ liệu sai',()=>{
  const rotation=require('../lib/rotation.cjs');
  for (let total=1; total<=36; total++) {
    const times=Array.from({length:total},(_,i)=>String(i));
    const old=rotation.stockOrder({product:'door430',repeat:true});
    assert.deepEqual(old,{product:'door430',repeat:true});
    assert.deepEqual(times.map(t=>rotation.stockSlot({times,stock:old},t)),times.map((_,i)=>i%2===0));
    for(let count=0;count<=total;count++) {
      const stock=rotation.stockOrder({...old,ratio:{count,total}});
      const chosen=times.map(t=>rotation.stockSlot({times,stock},t));
      assert.equal(chosen.filter(Boolean).length,count);
      assert.deepEqual(chosen,times.map(t=>slots.isStockTime({times,stock},t)));
      if(count<=Math.ceil(total/2)) assert.ok(!chosen.some((v,i)=>v && chosen[i+1]));
    }
  }
  assert.equal(slots.stockCount(10,{ratio:{count:2,total:5}}),4);
  assert.equal(slots.stockCount(2,{ratio:{count:1,total:5}}),1);
  for(const ratio of [null,{}, {count:-1,total:5},{count:6,total:5},{count:1,total:0},{count:1.5,total:5}])
    assert.throws(()=>rotation.stockOrder({product:'door430',ratio,repeat:true}),/Tỷ lệ/);
});
test('Tỷ lệ 0/5 tạm loại hàng tồn, 5/0 chỉ dùng đúng hàng tồn',async t=>{
  const f=fixture(t);
  await openDaily(f);
  for(const k of ['Chọn nơi chung','Kho thử','Dùng 1 nơi','Ưu tiên hàng tồn','Cửa inox 304',
    '0 tồn / 5 khác','Xem trước khi bật','Bật tự đăng']) await f.tap(k);
  await dailySlot(f);
  assert.equal(f.sent[0].product,'sheet');
  await openDaily(f);
  for(const key of ['Đổi tỷ lệ','5 tồn / 0 khác','Xem lại thay đổi','Lưu thay đổi']) await f.tap(key);
  await dailySlot(f);
  assert.equal(f.sent[1].product,'door304');
  fs.unlinkSync(f.selected);
  await dailySlot(f);
  assert.equal(f.sent.length,2);
});
test('Xen kẽ 3 tồn / 2 khác mỗi ngày, xem đúng giờ, giữ vòng thường sau khi mở lại',async t=>{
  const f=fixture(t);
  fs.writeFileSync(path.join(f.folder,'Cua-430.jpg'),'stock');
  fs.writeFileSync(path.join(f.folder,'Nep-U.jpg'),'trim');
  await openDaily(f);
  for (const key of ['Mẫu 5 giờ','Chọn nơi chung','Kho hai','Kho thử','Dùng 2 nơi','Xoay sản phẩm',
    'Cửa kho lạnh','Panel','Nẹp & thanh la','Không lặp hai lượt liền','Dùng thứ tự này','Ưu tiên hàng tồn','Cửa inox 430']) await f.tap(key);
  const layout=['08:00 · 📦 Cửa inox 430','10:00 · 🔄 Sản phẩm khác','13:00 · 📦 Cửa inox 430',
    '15:00 · 🔄 Sản phẩm khác','19:00 · 📦 Cửa inox 430'];
  for(const line of layout) assert.ok(f.last().text.includes(line));
  await f.tap('Xen kẽ 3 tồn / 2 khác');
  await f.tap('Xem trước khi bật');
  for(const line of layout) assert.ok(f.last().text.includes(line));
  assert.ok(!f.db.inbox?.enabled);
  await f.tap('Bật tự đăng');
  const expected=['door430','sheet','door430','trim','door430'];
  for (let i=0;i<10;i++) {
    if (i===3) {
      const saved=openStore(f.dir).db;
      assert.deepEqual(require('../lib/inbox.cjs').portable(saved.inbox,saved.groups).daily,saved.inbox.daily);
      f.db.inbox=saved.inbox;
    }
    const before=JSON.stringify(f.db.inbox);
    const preview=await f.inbox.preview(f.inbox.view(),{readOnly:true});
    assert.equal(!!preview.promoted,i%5%2===0,preview.empty);
    assert.equal(JSON.stringify(f.db.inbox),before);
    await dailySlot(f);
    assert.equal(f.sent.length,i+1,f.db.inbox.last);
    assert.equal(f.sent[i].product,expected[i%5]);
    assert.equal(f.sent[i].text,preview.text);
    assert.deepEqual(f.sent[i].ids,['testb','market']);
  }
  assert.deepEqual(f.db.inbox.daily.stock,{product:'door430',repeat:true,ratio:{count:3,total:5}});
  assert.equal(new Set(f.sent.flatMap(x=>Object.values(x.variants))).size,20);
  await openDaily(f);
  for (const key of ['Ưu tiên hàng tồn','Dừng ưu tiên','Xem lại thay đổi','Lưu thay đổi']) await f.tap(key);
  assert.equal(f.db.inbox.daily.stock,undefined);
});
test('Xen kẽ không lấp khung sản phẩm khác bằng ảnh tồn, ngay cả khi còn ảnh mới',async t=>{
  const f=fixture(t);
  fs.unlinkSync(path.join(f.folder,f.first));
  fs.writeFileSync(path.join(f.folder,'Cua-304-moi.jpg'),'another door');
  await openDaily(f);
  for (const k of ['Chọn nơi chung','Kho thử','Dùng 1 nơi','Ưu tiên hàng tồn','Cửa inox 304',
    'Xen kẽ 3 tồn / 2 khác','Xem trước khi bật','Bật tự đăng']) await f.tap(k);
  for (let i=0;i<5;i++) {
    await dailySlot(f);
    if (i%2) assert.match(f.db.inbox.last,/Thiếu ảnh sản phẩm khác/);
  }
  assert.equal(f.sent.length,3);
  assert.equal(f.db.inbox.used.length,2);
  assert.equal(f.db.inbox.daily.stock.repeat,true);
});
test('Xen kẽ hữu hạn không lệch khung sau khi có bài riêng, không trừ lượt khi thiếu hàng tồn',async t=>{
  const f=fixture(t);
  await openDaily(f);
  for (const key of ['Chọn nơi chung','Kho thử','Dùng 1 nơi','Ưu tiên hàng tồn','Cửa inox 430',
    '3 lượt','Xem trước khi bật','Bật tự đăng']) await f.tap(key);
  await dailySlot(f);
  assert.equal(f.sent[0].product,'sheet');
  assert.equal(f.db.inbox.daily.stock.remaining,3);
  fs.writeFileSync(path.join(f.folder,'Cua-430.jpg'),'stock');
  f.db.jobs.push({at:f.db.inbox.nextAt,mode:'post',status:'queued',ids:['testb']});
  const preview=await f.inbox.preview(f.inbox.view(),{readOnly:true});
  assert.ok(preview.promoted);
  await dailySlot(f);
  assert.equal(f.sent.length,1);
  await dailySlot(f);
  assert.equal(f.sent.at(-1).text,preview.text);
  await dailySlot(f);
  await dailySlot(f);
  assert.deepEqual(f.sent.map(x=>x.product),['sheet','door430','sheet','door430']);
  assert.equal(f.db.inbox.daily.stock.remaining,1);
  await dailySlot(f);
  assert.equal(f.db.inbox.daily.stock,undefined);
});
test('Ưu tiên hàng tồn cả khi là ảnh cũ, trừ một lượt cho nhiều nhóm rồi về vòng thường',async t=>{
  const f=fixture(t);
  await openDaily(f);
  for (const key of ['Chỉ 08:00','Chọn nơi chung','Kho hai','Kho thử','Dùng 2 nơi','Xoay sản phẩm',
    'Panel','Dùng thứ tự này','Ưu tiên hàng tồn','Cửa inox 304','3 lượt','Xem trước khi bật']) await f.tap(key);
  assert.match(f.last().text,/Ưu tiên Cửa inox 304 · Còn 3 lượt/);
  assert.ok(!f.db.inbox?.enabled);
  await f.tap('Bật tự đăng');
  const view=await f.inbox.preview(f.inbox.view(),{readOnly:true});
  assert.ok(view.promoted);
  assert.equal(f.db.inbox.daily.stock.remaining,3);
  await dailySlot(f);
  assert.equal(f.sent[0].ids.length,2);
  assert.equal(f.db.inbox.daily.stock.remaining,2);
  const saved=openStore(f.dir).db;
  assert.deepEqual(require('../lib/inbox.cjs').portable(saved.inbox,saved.groups).daily,saved.inbox.daily);
  f.db.inbox=saved.inbox;
  await dailySlot(f);
  assert.equal(f.db.inbox.daily.stock.remaining,1);
  await dailySlot(f);
  assert.equal(f.db.inbox.daily.stock,undefined);
  await dailySlot(f);
  assert.deepEqual(f.sent.map(x=>x.product),['door304','door304','door304','sheet']);
  assert.equal(new Set(f.sent.slice(0,3).flatMap(x=>Object.values(x.variants))).size,6);
  assert.deepEqual(f.db.inbox.daily.productOrder,['group.sheet']);
});
test('Ưu tiên hàng tồn tôn trọng chống lặp, lịch riêng, đúng mác, hết ảnh và dừng sớm',async t=>{
  const f=fixture(t);
  await openDaily(f);
  for (const key of ['Chọn nơi chung','Kho thử','Dùng 1 nơi','Xoay sản phẩm','Panel','Cửa kho lạnh',
    'Không lặp hai lượt liền','Dùng thứ tự này','Ưu tiên hàng tồn','Cửa inox 430','5 lượt',
    'Xem trước khi bật','Bật tự đăng']) await f.tap(key);
  await dailySlot(f);
  assert.equal(f.sent[0].product,'sheet');
  assert.equal(f.db.inbox.daily.stock.remaining,5);
  fs.writeFileSync(path.join(f.folder,'Cua-430.jpg'),'stock430');
  f.db.jobs.push({at:f.db.inbox.nextAt,mode:'post',status:'done'});
  await dailySlot(f);
  assert.equal(f.db.inbox.daily.stock.remaining,5);
  await dailySlot(f);
  await dailySlot(f);
  assert.deepEqual(f.sent.map(x=>x.product),['sheet','door430','sheet']);
  assert.equal(f.db.inbox.daily.stock.remaining,4);
  await openDaily(f);
  for (const key of ['Ưu tiên hàng tồn','Dừng ưu tiên','Xem lại thay đổi','Lưu thay đổi']) await f.tap(key);
  assert.equal(f.db.inbox.daily.stock,undefined);
  assert.equal(f.db.inbox.daily.avoidRepeat,true);
  await dailySlot(f);
  assert.equal(f.sent.at(-1).product,'door304');
});
test('Bỏ qua 1 lượt từ bản xem thử, nút cũ không thể bỏ lượt nữa, lịch riêng không làm mất lượt',async t=>{
  const f=fixture(t);
  await openDaily(f);
  for(const k of ['Chọn nơi chung','Kho hai','Dùng 1 nơi','Ưu tiên hàng tồn','Cửa inox 304','2 lượt',
    'Xem trước khi bật','Bật tự đăng']) await f.tap(k);
  await f.message('🗂 Ảnh chờ');
  await f.tap('Xem ảnh có logo và nội dung');
  const skip=photoButton(f,'Bỏ qua 1 lượt');
  await f.tap(skip,11000);
  assert.ok(!f.db.inbox.skipPhotos);
  await f.tap({...skip,message_id:9999});
  assert.ok(!f.db.inbox.skipPhotos);
  await f.tap(skip);
  assert.deepEqual(f.db.inbox.skipPhotos,[hash('door')]);
  const view=await f.inbox.preview(f.inbox.view(),{readOnly:true});
  assert.equal(view.filename,f.first);
  assert.ok(f.db.inbox.skipPhotos);
  f.db.jobs.push({at:f.db.inbox.nextAt,mode:'post',status:'done'});
  await dailySlot(f);
  assert.ok(f.db.inbox.skipPhotos);
  await dailySlot(f);
  assert.equal(f.db.inbox.daily.stock.remaining,2);
  assert.equal(f.sent.at(-1).product,'sheet');
  assert.equal(f.db.inbox.skipPhotos,undefined);
  await f.tap(skip);
  assert.equal(f.db.inbox.skipPhotos,undefined);
  await dailySlot(f);
  assert.equal(f.sent.at(-1).product,'door304');
  assert.equal(f.db.inbox.daily.stock.remaining,1);
});
test('Sửa dấu xe từ Ảnh chờ, giữ nguyên ảnh, lịch, trạng thái ẩn và đổi văn chào hàng',async t=>{
  const f=fixture(t);
  const ref=hash('door').slice(0,32);
  await f.message('🗂 Ảnh chờ');
  await f.tap('Xem ảnh · Cua-304');
  const mark=photoButton(f,'Đánh dấu xuất hàng');
  await f.tap(mark,11000);
  assert.ok(!f.inbox.identifyPhoto(f.folder,ref).dispatch);
  f.inbox.setPhotoRule(f.folder,ref,'hide');
  const before=JSON.stringify(f.db.inbox);
  await f.tap(mark);
  assert.equal(f.inbox.identifyPhoto(f.folder,ref).dispatch,true);
  assert.equal(JSON.stringify(f.db.inbox),before);
  const draft=()=>f.inbox.planPhoto(f.folder,ref,[f.db.groups[0].id]);
  assert.match((await draft()).post.text,/lên xe|xuất hàng/);
  await f.tap('Xem lại ảnh');
  await f.tap(photoButton(f,'Bỏ dấu'));
  await f.tap(mark);
  assert.ok(!f.inbox.identifyPhoto(f.folder,ref).dispatch);
  assert.doesNotMatch((await draft()).post.text,/lên xe|xuất hàng/);
  assert.equal(fs.readFileSync(f.selected,'utf8'),'door');
  assert.equal(f.db.jobs.length,0);
});
test('Ẩn khỏi tự đăng theo nội dung ảnh, giữ qua lưu lịch và mở lại, có thể bỏ ẩn ngay trên Telegram',async t=>{
  const f=fixture(t);
  fs.unlinkSync(path.join(f.folder,f.first));
  await f.message('🗂 Ảnh chờ');
  await f.tap('Xem ảnh · Cua-304');
  await f.tap(photoButton(f,'Ẩn khỏi tự đăng'));
  assert.deepEqual(f.db.inbox.hiddenPhotos,[hash('door')]);
  assert.ok(!f.db.inbox.enabled);
  const ref=hash('door').slice(0,32);
  assert.equal(f.inbox.identifyPhoto(f.folder,ref).key,hash('door'));
  await openDaily(f);
  for (const k of ['Chọn nơi chung','Kho thử','Dùng 1 nơi','Xem trước khi bật','Bật tự đăng']) await f.tap(k);
  f.db.inbox=openStore(f.dir).db.inbox;
  assert.deepEqual(require('../lib/inbox.cjs').portable(f.db.inbox,f.db.groups).hiddenPhotos,[hash('door')]);
  fs.renameSync(f.selected,path.join(f.folder,'Cua-304-doiten.jpg'));
  await dailySlot(f);
  assert.equal(f.sent.length,0);
  await f.message('🗂 Ảnh chờ');
  assert.match(f.last().text,/Đã ẩn/);
  await f.tap('Xem ảnh · Cua-304');
  await f.tap(photoButton(f,'Bỏ ẩn'));
  await dailySlot(f);
  assert.equal(f.sent.length,1);
  await f.message('🗂 Ảnh chờ');
  await f.tap('Xem ảnh cũ với bài mới');
  await f.tap(photoButton(f,'Bỏ qua 1 lượt'));
  await dailySlot(f);
  assert.equal(f.sent.length,1);
  await dailySlot(f);
  assert.equal(f.sent.length,2);
});
test('Ảnh cũ từ bản trước có thể xem bài mới trước khi tạo lịch, không bật đăng',async t=>{
  const f=fixture(t);
  fs.unlinkSync(path.join(f.folder,f.first));
  const original=await f.inbox.preview(f.inbox.view(),{readOnly:true});
  f.db.inbox={...f.inbox.view(),used:[hash('door')]};
  f.db.history.unshift({mode:'post',status:'posted',groupId:'testb',filename:path.basename(f.selected),caption:original.text});
  await f.message('🗂 Ảnh chờ');
  assert.match(f.last().text,/Ảnh cũ có thể xoay · 1/);
  await f.tap('Xem ảnh cũ với bài mới');
  const sample=f.images.at(-1).get('caption');
  assert.match(sample,/Ảnh cũ · Bài mới/);
  assert.ok(!sample.includes(original.text));
  assert.ok(!f.db.inbox.enabled && !f.db.inbox.daily && !f.db.calendar);
  assert.equal(f.sent.length,0);
  assert.equal(f.db.history.length,1);
});
test('Dùng lại ảnh cũ mỗi sáng với lời mới, chỉ xem không mất lượt, không thêm dấu ảnh trùng',async t=>{
  const f=fixture(t);
  fs.unlinkSync(path.join(f.folder,f.first));
  await openDaily(f);
  assert.ok(f.button('✅ Dùng lại ảnh cũ'));
  for(const k of ['Chỉ 08:00','Chọn nơi chung','Kho hai','Kho thử','Dùng 2 nơi','Xem trước khi bật'])
    await f.tap(k);
  assert.match(f.last().text,/Chỉ có 1 ảnh/);
  await f.tap('Bật tự đăng');
  assert.equal(f.db.inbox.daily.reusePhotos,true);
  await dailySlot(f);
  const old=f.sent[0];
  const saved=openStore(f.dir).db;
  assert.deepEqual(require('../lib/inbox.cjs').portable(saved.inbox,saved.groups).daily,saved.inbox.daily);
  assert.equal(saved.history[0].photoKey,hash('door'));
  f.db.inbox=saved.inbox;
  f.db.history=saved.history;
  await f.message('🗂 Ảnh chờ');
  await f.tap('Xem ảnh cũ với bài mới');
  assert.match(f.images.at(-1).get('caption'),/Ảnh cũ · Bài mới/);
  assert.equal(f.db.history.length,2);
  assert.equal(f.sent.length,1);
  const sample=await f.inbox.preview(f.inbox.view(),{readOnly:true});
  assert.ok(sample.reused);
  assert.notEqual(sample.text,old.text);
  await dailySlot(f);
  assert.equal(f.sent[1].text,sample.text);
  assert.match(f.db.inbox.last,/Ảnh cũ · Bài mới/);
  for(let i=0;i<8;i++) await dailySlot(f);
  assert.equal(f.sent.length,10);
  assert.deepEqual(f.db.inbox.used,[hash('door')]);
  assert.equal(new Set(f.sent.map(p=>p.folderFile)).size,1);
  const {copySignature}=require('../lib/caption.cjs');
  const copies=f.sent.flatMap(p=>Object.values(p.variants)).map(copySignature);
  assert.equal(new Set(copies).size,20);
  await openDaily(f);
  for(const k of ['Dùng lại ảnh cũ','Xem lại thay đổi','Lưu thay đổi']) await f.tap(k);
  assert.ok(!f.db.inbox.daily.reusePhotos);
  await dailySlot(f);
  assert.equal(f.sent.length,10);
});
test('Lời cũ chỉ đổi dấu hoặc Zalo sẽ bị thay, hết lời mới thì bỏ qua và lịch vẫn chạy',async t=>{
  const f=fixture(t);
  fs.unlinkSync(path.join(f.folder,f.first));
  await openDaily(f);
  for (const key of ['Chọn nơi chung','Kho hai','Dùng 1 nơi','Xem trước khi bật','Bật tự đăng']) await f.tap(key);
  await dailySlot(f);
  const {copySignature}=require('../lib/caption.cjs');
  const old=f.sent[0].text;
  const repeated=old.split('\n').slice(0,-1).join('\n')+'!!!\nZalo 0123456789';
  assert.equal(copySignature(old),copySignature(repeated));
  const preview=await require('../lib/inbox.cjs').composeFolder({
    opts:f.inbox.view(),db:f.db,now:f.now,stopRequested:()=>false,mode:'draft',
    render:async()=>({topic:'door304',url:'data:image/jpeg;base64,'+jpg.toString('base64')}),
    writer:{view:()=>({enabled:true}),pick:async()=>({text:repeated,note:'test'})},
  });
  assert.notEqual(copySignature(preview.post.text),copySignature(old));
  const {drafts,format}=require('../ui/sales.js');
  const {pitches}=require('../lib/pitches.cjs');
  const sent=f.db.history[0];
  for(const p of [...pitches('door304'),...drafts('door304','trade')])
    f.db.history.unshift({...sent,caption:format(p,f.db.inbox.contact)});
  await dailySlot(f);
  assert.equal(f.sent.length,1);
  assert.match(f.db.inbox.last,/tránh trùng bài/);
  assert.ok(!f.db.paused);
  fs.writeFileSync(path.join(f.folder,'Nep-U.jpg'),'fresh-trim');
  await dailySlot(f);
  assert.equal(f.sent.at(-1).folderFile,'Nep-U.jpg');
});
test('Ưu tiên ảnh mới rồi xoay ảnh cũ theo mặt hàng và lần dùng gần nhất',async t=>{
  const f=fixture(t);
  fs.writeFileSync(path.join(f.folder,'Cua-430.jpg'),'door-two');
  await openDaily(f);
  for (const key of ['Chọn nơi chung','Kho hai','Dùng 1 nơi','Xoay sản phẩm','Cửa kho lạnh','Panel',
    'Dùng thứ tự này','Xem trước khi bật','Bật tự đăng']) await f.tap(key);
  for(let i=0;i<7;i++) await dailySlot(f);
  const [a,b,c]=f.sent.map(p=>p.folderFile);
  assert.notEqual(a,c);
  assert.equal(b,f.first);
  assert.deepEqual(f.sent.map(p=>p.folderFile),[a,b,c,b,a,b,c]);
  fs.writeFileSync(path.join(f.folder,'Cua-moi.jpg'),'new');
  await dailySlot(f);
  assert.equal(f.sent.at(-1).folderFile,'Cua-moi.jpg');
  assert.equal(f.db.inbox.used.length,4);
  await dailySlot(f);
  assert.equal(f.sent.at(-1).folderFile,b);
  assert.equal(f.db.inbox.used.length,4);
});
test('Ảnh cũ có lịch riêng, kết quả chưa rõ hay bị xóa không được tự xoay lại',async t=>{
  const f=fixture(t);
  fs.unlinkSync(path.join(f.folder,f.first));
  await openDaily(f);
  for(const k of ['Chọn nơi chung','Kho thử','Dùng 1 nơi','Xem trước khi bật','Bật tự đăng']) await f.tap(k);
  await dailySlot(f);
  f.db.jobs.push({at:f.now()+86400000,status:'queued',mode:'post',photoKey:hash('door'),ids:['testb']});
  await dailySlot(f);
  f.db.jobs.pop();
  f.db.history.unshift({...f.db.history[0],status:'uncertain',groupId:'testb'});
  await dailySlot(f);
  f.db.history.shift();
  assert.equal(f.sent.length,1);
  delete f.db.history[0].photoKey;
  await dailySlot(f);
  assert.equal(f.sent.length,2);
  assert.notEqual(f.sent[0].text,f.sent[1].text);
  fs.unlinkSync(f.selected);
  await dailySlot(f);
  assert.equal(f.sent.length,2);
});
test('Xoay sản phẩm lúc 08:00 mỗi ngày, giữ lượt sau xem thử, sửa lịch và mở lại',async t=>{
  const f=fixture(t);
  const put=name=>fs.writeFileSync(path.join(f.folder,name+'.jpg'),name);
  for (const name of ['Cua-430','Nep-U','Ban-le','Cua-304-them']) put(name);
  await openDaily(f);
  for(const key of ['Dùng lại ảnh cũ','Chỉ 08:00','Chọn nơi chung','Kho hai','Kho thử','Dùng 2 nơi','Xoay sản phẩm'])
    await f.tap(key);
  assert.match(f.last().text,/6 ảnh chờ/);
  assert.ok(f.button('Cửa kho lạnh · 3'));
  for (const key of ['Chọn tất cả','Dùng thứ tự này','Lưu, chưa bật','Xác nhận lưu, chưa bật'])
    await f.tap(key);
  assert.equal(f.db.inbox.enabled,false);
  assert.equal(f.db.inbox.daily.productOrder.length,5);
  assert.deepEqual(f.db.calendar.times,['08:00']);
  assert.equal(f.db.calendar.days.length,7);
  await openDaily(f);
  await f.tap('Xem trước khi bật');
  assert.match(f.last().text,/Cửa kho lạnh → Panel → Nẹp & thanh la → Phụ kiện cửa/);
  await f.tap('Bật tự đăng');
  const at=async()=>{
    f.advance(f.db.inbox.nextAt-f.now());
    await f.inbox.tick();
    assert.ok(f.db.inbox.enabled,f.db.inbox.last);
  };
  assert.equal(slots.local(f.db.inbox.nextAt),'2040-01-02T08:00');
  const preview=await f.inbox.preview(f.inbox.view(),{readOnly:true});
  assert.match(preview.filename,/^Cua/);
  assert.equal(f.db.inbox.daily.productCursor,0);
  assert.equal(f.db.inbox.used.length,0);
  await at();
  assert.equal(f.sent[0].folderFile,preview.filename);
  assert.equal(f.sent[0].ids.length,2);
  assert.notEqual(f.sent[0].variants.market,f.sent[0].variants.testb);
  assert.equal(f.db.inbox.daily.productCursor,1);
  assert.equal(slots.local(f.db.inbox.nextAt),'2040-01-03T08:00');
  const saved=openStore(f.dir).db;
  assert.equal(saved.inbox.daily.productCursor,1);
  assert.deepEqual(require('../lib/inbox.cjs').portable(saved.inbox,saved.groups).daily,saved.inbox.daily);
  await openDaily(f);
  for(const key of ['Chọn nơi chung','Kho hai','Dùng 1 nơi','Xem lại thay đổi','Lưu thay đổi'])
    await f.tap(key);
  assert.equal(f.db.inbox.daily.productCursor,1);
  for(let i=0;i<5;i++) await at();
  assert.deepEqual(f.sent.slice(1,4).map(x=>x.product),['sheet','trim','parts']);
  assert.match(f.sent[2].text,/nẹp u/i);
  assert.match(f.sent[3].text,/bản lề/i);
  assert.ok(f.sent.slice(4).every(x=>x.product.startsWith('door')));
  assert.equal(new Set(f.sent.map(x=>x.folderFile)).size,6);
  await at();
  assert.equal(f.sent.length,6);
  assert.equal(f.db.inbox.daily.productCursor,1);
});
test('Không lặp hai lượt liền giữ ảnh cửa cho đến sau lượt panel, kể cả khi khởi động lại',async t=>{
  const f=fixture(t);
  fs.unlinkSync(path.join(f.folder,f.first));
  fs.writeFileSync(path.join(f.folder,'Cua-430.jpg'),'door-two');
  await openDaily(f);
  for (const key of ['Chọn nơi chung','Kho hai','Dùng 1 nơi','Xoay sản phẩm','Cửa kho lạnh','Panel',
    'Không lặp hai lượt liền','Dùng thứ tự này','Xem trước khi bật','Bật tự đăng']) await f.tap(key);
  const at=()=>{f.advance(f.db.inbox.nextAt-f.now());return f.inbox.tick();};
  await at();
  const saved=openStore(f.dir).db;
  assert.equal(saved.inbox.daily.lastProduct,'group.door');
  assert.deepEqual(require('../lib/inbox.cjs').portable(saved.inbox,saved.groups).daily,saved.inbox.daily);
  f.db.inbox=saved.inbox;
  await at();
  assert.equal(f.sent.length,1);
  assert.equal(f.db.inbox.used.length,1);
  assert.match(f.db.inbox.last,/tránh lặp/);
  assert.equal(f.db.inbox.daily.productCursor,1);
  fs.writeFileSync(path.join(f.folder,'Panel-EPS.jpg'),'panel-new');
  await at();
  await at();
  assert.equal(f.sent.length,3,f.db.inbox.last);
  assert.equal(f.sent[1].product,'panel');
  assert.match(f.sent[2].product,/door/);
  assert.notEqual(f.sent[2].folderFile,f.sent[0].folderFile);
});
test('Xoay sản phẩm theo từng loại, bỏ qua ảnh đã hẹn và không lấy ảnh ngoài danh sách',async t=>{
  const f=fixture(t);
  for(const name of ['Cua','Cua-430','Nep-V','Nep-U','Tay-khoa'])
    fs.writeFileSync(path.join(f.folder,name+'.jpg'),name);
  await openDaily(f);
  for (const key of ['Chọn nơi chung','Kho hai','Kho thử','Dùng 2 nơi','Đổi sang luân phiên',
    'Dùng lại ảnh cũ','Xoay sản phẩm','Chọn từng loại','Tay khóa','Cửa inox 430','Nẹp V','Nẹp V','Nẹp U',
    'Dùng thứ tự này','Xem trước khi bật','Bật tự đăng']) await f.tap(key);
  const plan=f.db.inbox.daily;
  assert.deepEqual(plan.productOrder,['lock','door430','nepu']);
  const at=()=>{f.advance(f.db.inbox.nextAt-f.now());return f.inbox.tick();};
  f.db.jobs.push({at:f.db.inbox.nextAt,mode:'post',status:'done'});
  await at();
  assert.equal(plan.productCursor,0);
  assert.equal(f.sent.length,0);
  f.db.jobs.push({mode:'post',at:f.now()+345600000,status:'queued',ids:['market'],text:'Tay khóa',photoKey:hash('Tay-khoa')});
  await at();
  assert.equal(f.sent.length,1,f.db.inbox.last);
  assert.equal(f.sent[0].folderFile,'Cua-430.jpg');
  assert.equal(plan.productCursor,2);
  assert.equal(plan.cursor,1);
  f.db.jobs.pop();
  await at();
  await at();
  assert.deepEqual(f.sent.map(x=>x.folderFile),['Cua-430.jpg','Nep-U.jpg','Tay-khoa.jpg']);
  assert.deepEqual(f.sent.map(x=>x.ids[0]),['testb','market','testb']);
  await at();
  assert.equal(f.sent.length,3);
  assert.match(f.db.inbox.last,/mặt hàng đã chọn/);
  assert.equal(plan.productCursor,1);
  assert.equal(plan.cursor,1);
  assert.equal(f.db.inbox.used.length,3);
  await openDaily(f);
  for(const key of ['Xoay sản phẩm','Tắt xoay','Xem lại thay đổi','Lưu thay đổi']) await f.tap(key);
  assert.ok(!f.db.inbox.daily.productOrder);
  assert.equal(f.db.inbox.daily.cursor,1);
  await at();
  assert.equal(f.sent.length,4);
});
test('Lịch hằng ngày từ Telegram · lưu tắt, đổi giờ, nơi riêng, gửi nhiều nhóm và tắt riêng',async t=>{
  const f=fixture(t);
  await openDaily(f);
  for(const time of slots.daily().times) assert.ok(f.last().text.includes(time));
  await f.tap('Xem trước khi bật');
  assert.match(f.last().text,/Chưa chọn nơi đăng cho 08:00/);
  await f.tap('Chọn nơi chung');
  await f.tap('Kho thử');
  await f.tap('Kho hai');
  await f.tap('Dùng 2 nơi');
  await f.tap('📍 08:00');
  await f.tap('Bỏ chọn hết');
  await f.tap('Trang cá nhân');
  await f.tap('Dùng 1 nơi');
  await f.tap('🕒 08:00');
  await f.tap('Đổi giờ');
  await f.tap('07 giờ');
  await f.tap('37');
  assert.match(f.last().text,/07:37 · Trang cá nhân/);
  await f.tap('Lưu, chưa bật');
  assert.match(f.last().text,/Tối đa 9 bài/);
  await f.tap('Xác nhận lưu, chưa bật');
  assert.equal(f.db.inbox.enabled,false);
  assert.equal(f.db.inbox.nextAt,null);
  await openDaily(f);
  await f.tap('Xem trước khi bật');
  const ok=f.button('Bật tự đăng');
  await f.tap(ok,11111);
  assert.equal(f.db.inbox.enabled,false);
  await f.tap(ok);
  assert.equal(f.db.inbox.enabled,true,f.last().text);
  const first=f.db.inbox.nextAt;
  assert.equal(slots.local(first),'2040-01-02T07:37');
  await f.tap(ok);
  assert.equal(f.db.inbox.nextAt,first);
  f.advance(first-f.now());
  await f.inbox.tick();
  assert.equal(f.sent.length,1,f.db.inbox.last);
  assert.deepEqual(f.sent[0].ids,['profile:12345']);
  assert.equal(slots.local(f.db.inbox.nextAt),'2040-01-02T10:00');
  f.advance(f.db.inbox.nextAt-f.now());
  await f.inbox.tick();
  assert.equal(f.sent.length,2,f.db.inbox.last);
  assert.deepEqual(f.sent[1].ids,['market','testb']);
  assert.notEqual(f.sent[1].variants.market,f.sent[1].variants.testb);
  assert.equal(f.db.inbox.used.length,2);
  await openDaily(f);
  await f.tap('🕒 13:00');
  await f.tap('Bỏ giờ này');
  await f.tap('Thêm giờ');
  await f.tap('12 giờ');
  await f.tap('45');
  await f.tap('Chọn thứ');
  await f.tap('T2 đến T6');
  assert.ok(f.db.calendar.times.includes('13:00'));
  await f.tap('Xem lại thay đổi');
  await f.tap('Lưu thay đổi');
  assert.deepEqual(f.db.calendar.days,[1,2,3,4,5]);
  assert.deepEqual(f.db.calendar.times,['07:37','10:00','12:45','15:00','19:00']);
  assert.equal(f.db.inbox.used.length,2);
  await openDaily(f);
  await f.tap('Tắt lịch lặp');
  await f.tap('Xác nhận tắt lịch lặp');
  assert.equal(f.db.inbox.enabled,false);
  assert.equal(f.db.inbox.nextAt,null);
});
test('Luân phiên chỉ khi có bài, không đổi lượt khi trùng lịch hoặc khi hết ảnh',async t=>{
  const f=fixture(t);
  await openDaily(f);
  await f.tap('Dùng lại ảnh cũ');
  for (const key of ['Chọn nơi chung','Kho hai','Kho thử','Dùng 2 nơi','Đổi sang luân phiên',
      'Xem trước khi bật','Bật tự đăng']) await f.tap(key);
  const at=()=>{f.advance(f.db.inbox.nextAt-f.now());return f.inbox.tick();};
  f.db.jobs.push({at:f.db.inbox.nextAt,mode:'post',status:'done'});
  await at();
  assert.equal(f.db.inbox.daily.cursor,0);
  await at();
  assert.deepEqual(f.sent[0].ids,['testb']);
  await at();
  assert.deepEqual(f.sent[1].ids,['market']);
  await at();
  assert.equal(f.sent.length,2);
  assert.equal(f.db.inbox.daily.cursor,0);
  assert.ok(f.db.inbox.enabled);
  assert.equal(slots.local(f.db.inbox.nextAt),'2040-01-02T19:00');
  await at();
  assert.equal(slots.local(f.db.inbox.nextAt),'2040-01-03T08:00');
});
test('Lịch lặp không nhận nút cũ, mất quyền, tài khoản, nhóm hoặc cấu hình thay đổi',async t=>{
  for (const reason of ['time','profile','place','version','discard','busy','wrong-msg']) {
    const f=fixture(t);
    await openDaily(f);
    for(const k of ['Chọn nơi chung','Kho thử','Dùng 1 nơi','Xem trước khi bật']) await f.tap(k);
    const yes=f.button('Bật tự đăng');
    if(reason==='time') f.advance(121000);
    if(reason==='profile') f.db.profile='67890';
    if(reason==='place') f.db.groups[0].name='Đổi tên';
    if(reason==='version') f.db.calendar={days:[5],times:['06:30']};
    if(reason==='discard') await f.tap('Hủy');
    if(reason==='busy') f.db.delivery={id:'x'};
    if(reason==='wrong-msg') yes.message_id++;
    await f.tap(yes);
    assert.ok(!f.db.inbox?.enabled,reason);
    assert.equal(f.sent.length,0);
  }
});
function interrupted(t, status = 'pending') {
  const f = fixture(t), {db,store,delivery} = f;
  db.groups.push(...parseGroups('Kho ba | facebook.com/groups/kho3'));
  const ids = ['market','testb','kho3'];
  const variants = Object.fromEntries(ids.map((id,i)=>[id,'Cửa kho lạnh số '+(i+1)]));
  const mobile = {photo:hash('photo'),profile:db.profile,
    targets:require('../lib/telegram-job.cjs').snapshot(ids.map(id=>db.groups.find(g=>g.id===id)))};
  const data = {ids,variants,mobile,folderFile:'Cua.jpg',product:'door',usePhoto:false,
    text:variants.market,extra:['data:image/jpeg;base64,'+jpg.toString('base64')]};
  const post=require('../lib/store.cjs').prepare(data,db.groups);
  post.batchId=delivery.begin(data,post);
  store.history(post.targets[0],post,status,'đã thử','post');
  store.history(post.targets[1],post,'stopped','lỗi','post');
  delivery.finish();
  return f;
}

test('Nút Telegram hẹn lại sau đúng 5 phút, giữ đúng bài, không gửi nhóm chờ duyệt, chống bấm hai lần',async t=>{
  const f=interrupted(t);
  await f.service.notifyPost('Nhóm thứ hai lỗi');
  await f.service.notifyPost('Tổng kết',true);
  assert.equal(f.db.lastPostNotice.final,true);
  await f.tap('Đăng lại nhóm lỗi');
  assert.doesNotMatch(f.last().text,/Kho thử/);
  assert.match(f.last().text,/Kho hai.*số 2.*Kho ba.*số 3/s);
  const ok=f.button('sau 5 phút');
  await f.tap(ok,11111);
  assert.equal(f.db.jobs.length,0);
  await f.tap(ok);
  assert.match(f.last().text,/Đã hẹn lại/);
  assert.equal(f.db.paused,false);
  assert.equal(f.db.delivery,undefined);
  const j=f.db.jobs[0], data=f.planner.load(j);
  assert.deepEqual(data.ids,['testb','kho3']);
  assert.equal(data.text,data.variants.testb);
  assert.deepEqual(Object.keys(data.variants),data.ids);
  assert.equal(j.at,f.now()+300000);
  await f.tap(ok);
  assert.equal(f.db.jobs.length,1);
  f.advance(299999); await f.planner.tick();
  assert.equal(f.sent.length,0);
  f.advance(1); await f.planner.tick();
  assert.equal(f.sent.length,1);
});
test('Không hẹn lại khi kết quả chưa rõ, xác nhận cũ, sai chủ, dữ liệu đổi, lịch khác hoặc lưu thất bại',async t=>{
  for(const reason of ['uncertain','sending','expired','message','profile','file','name','jobs','write']){
    const f=interrupted(t,['sending','uncertain'].includes(reason)?reason:'posted');
    await f.message('📅 Lịch đăng');
    if (['uncertain','sending'].includes(reason)){
      assert.doesNotMatch(JSON.stringify(f.last()),/Đăng lại nhóm lỗi/);
      continue;
    }
    await f.tap('Đăng lại nhóm lỗi');
    const ok=f.button('sau 5 phút');
    if(reason==='expired') f.advance(120001);
    if(reason==='message') ok.message_id++;
    if(reason==='profile') f.db.profile='98765';
    if(reason==='file') fs.appendFileSync(path.join(f.dir,'delivery-'+f.db.delivery.id+'.json'),' ');
    if(reason==='name') f.db.groups[1].name='Sai tên';
    if(reason==='jobs') f.db.jobs.push({status:'queued',id:'another'});
    if(reason==='write') {
      const save=f.store.save; let calls=0;
      f.store.save=()=>{ if (++calls===2) throw Error('disk'); save(); };
    }
    await f.tap(ok);
    assert.ok(f.db.paused && f.db.delivery,reason);
    assert.equal(f.db.jobs.filter(j=>j.photoKey).length,0,reason);
    assert.equal(f.sent.length,0);
  }
});

for(const background of [false,true]) test((background?'Chạy nền sau khi đóng Chrome · ':'')+
  'Ngoại tuyến từ nút Telegram đến xác minh đúng nhóm và lưu kết quả chờ duyệt',
  {timeout:65000}, async t=>{
    const dir=tmp(), real=Date.now;
    let offset=0;
    // The app captures a clock at startup. Advance that clock only after review.
    const mock=t.mock.method(Date,'now',()=>real()+offset);
    const app=await launch({test:true,dataDir:dir,tray:true,background,lowMemory:background});
    mock.mock.restore();
    t.after(async ()=>{
      if (!background) return app.ctx.close();
      const closed=require('node:events').once(app.lifetime,'close');
      app.requestExit();
      await closed;
    });
    const bytes=fs.readFileSync(path.resolve(__dirname,'../ui/img/cua-kho-lanh-vu-dat.webp'));
    if (background) assert.ok(!app.ctx);
    else await app.panel.waitForSelector('.product');
    const f=fixture(t,{...app,dir,bytes});
    const avatar='https://test.fbcdn.net/p/123_456_789_n.jpg';
    const contentType='text/html; charset=utf-8';
    let visits=0;
    async function mockFacebook() {
    await app.ctx.route('https://www.facebook.com/profile.php?id=12345',r=>r.fulfill({contentType,
      body:'<img width="160" height="160" src="'+avatar+'"><h1>Chủ trang</h1><button>Chỉnh sửa trang cá nhân</button>'}));
    await app.ctx.route('https://www.facebook.com/groups/market/',r=>{
      visits++;
      return r.fulfill({contentType,body:
        '<title>Kho lạnh thử | Facebook</title><button>Đã tham gia</button>' +
        '<button onclick="document.querySelector(\'section\').hidden=false">Viết gì đó...</button>' +
        '<section role="dialog" hidden><img width="40" height="40" src="' + avatar + '"><span>Chủ trang</span>' +
        '<div role="textbox" contenteditable="true"></div><input type="file" accept="image/*">' +
        '<button id="post">Đăng</button></section><div role="status"></div>' +
        '<script>document.querySelector("input").onchange=e=>{const i=new Image(120,120);' +
        'i.src=URL.createObjectURL(e.target.files[0]);document.querySelector("section").append(i)};' +
        'document.querySelector("#post").onclick=()=>{document.querySelector("section").hidden=true;' +
        'document.querySelector("[role=status]").innerText="Bài viết đang chờ phê duyệt"}</script>'});
    });
    }
    // The destination comes only from the joined-groups directory.
    f.db.groups=[];
    f.db.groupDirectory={profile:f.db.profile,at:f.now(),groups:parseGroups('Kho lạnh thử | facebook.com/groups/market')};
    await f.message('📍 Nơi đăng');
    await f.tap('Chọn nhóm Facebook');
    await f.tap('Kho lạnh thử');
    await f.tap('Chọn ảnh để hẹn');
    await f.tap('Cua-304');
    await f.tap('+15 phút');
    assert.equal(f.db.groups.length,0);
    assert.match(f.last().text,/XÁC NHẬN HẸN/);
    await f.tap('Xác nhận hẹn');
    const [job]=f.db.jobs;
    const reviewed=f.planner.load(job);
    assert.equal(visits,0);
    if (background) {
      assert.ok(app.ctx);
      await app.idle(Date.now()+65000);
      assert.ok(!app.ctx);
      assert.match(app.services.report(),/đang nghỉ/);
    }
    await app.useBrowser(mockFacebook);
    offset=job.at-real()+100;
    await f.planner.tick();
    if (!background) await app.panel.waitForFunction(()=>state.jobs?.[0]?.status==='done'||state.jobs?.[0]?.status==='stopped');
    assert.equal(job.status,'done',job.note);
    assert.equal(visits,1);
    assert.equal(f.db.history[0].status,'pending');
    assert.equal(f.db.history[0].caption,reviewed.variants.market);
    assert.deepEqual(f.db.inbox.used,[hash(bytes)]);
    assert.equal(f.db.inbox.enabled,false);
  });

test('Telegram chọn đúng ảnh, nhóm và cá nhân, đặt đến từng phút, giữ bản đã duyệt khi mở lại',async t=>{
  const f=fixture(t);
  await f.start();
  await f.tap('Trang cá nhân');
  await f.tap('Chọn giờ');
  await f.tap('Ngày mai');
  await f.tap('08 giờ');
  await f.tap('37');
  assert.match(f.last().text,/08:37 · 02\/01\/2040/);
  assert.equal(f.db.jobs.length,0);
  assert.equal(f.images.length,1);
  const texts=f.messages.filter(m=>/^[12]\/2 ·/.test(m.text)).map(m=>m.text.split('\n\n').slice(1).join('\n\n'));
  assert.equal(texts.length,2);
  assert.notEqual(texts[0],texts[1]);
  const ok=f.button('Xác nhận hẹn');
  await f.tap(ok,11111);
  await f.tap({...ok,message_id:9800});
  assert.equal(f.db.jobs.length,0);
  await f.tap(ok);
  assert.match(f.last().text,/Đã hẹn/);
  const [job]=f.db.jobs;
  assert.deepEqual(job.ids,['market','profile:12345']);
  assert.equal(job.photoKey,hash(Buffer.from('door')));
  assert.equal(job.at,slots.parse('2040-01-02T08:37'));
  await f.tap(ok);
  assert.equal(f.db.jobs.length,1);
  assert.equal(f.sent.length,0);
  const saved=openStore(f.dir);
  let executed;
  const planner=createPlanner({store:saved,folder:f.dir,now:f.now,run:async d=>{
    executed=d;return {outcome:{kind:'ok',text:'ok'}};
  }});
  const copy=planner.load(saved.db.jobs[0]);
  assert.deepEqual(Object.values(copy.variants),texts);
  assert.equal(copy.extra[0].split(',')[1],Buffer.from(await f.images[0].get('photo').arrayBuffer()).toString('base64'));
  const backup=createTransfer({store:saved,planner,folder:f.dir,downloads:f.dir});
  const pass='example pass';
  const output=backup.output({pass,draft:null,images:[]});
  const moved=fixture(t);
  createTransfer({store:moved.store,planner:moved.planner,folder:moved.dir,downloads:moved.dir})
    .restore({pass,b64:fs.readFileSync(output).toString('base64')});
  assert.deepEqual(moved.planner.load(moved.db.jobs[0]).variants,copy.variants);
  planner.setPaused(false);
  f.advance(job.at-f.now());
  await planner.tick();
  assert.deepEqual(executed,copy);
  assert.equal(saved.db.jobs[0].status,'done');
});

test('Viết bài khác trên Telegram đổi lời từng nơi, chỉ lưu bản cuối cùng và giữ ảnh, giờ, nơi đăng',async t=>{
  const f=fixture(t);
  await f.start();
  await f.tap('Kho hai');
  await f.tap('Chọn giờ');
  await f.tap('+15 phút');
  const stale=f.button('Xác nhận hẹn');
  const texts=()=>f.messages.filter(m=>/^[12]\/2 ·/.test(m.text)).map(m=>m.text.split('\n\n')[1]);
  for(let i=0;i<4;i++) await f.tap('Viết bài khác');
  const all=texts();
  assert.equal(all.length,10);
  assert.equal(new Set(all.map(s=>s.split('\n')[0])).size,10);
  assert.equal(new Set(all.map(s=>s.split('\n')[1])).size,10);
  assert.equal(f.images.length,1);
  assert.equal(f.db.jobs.length + f.db.history.length + f.sent.length,0);
  const latest=f.button('Xác nhận hẹn');
  await f.tap(stale);
  assert.equal(f.db.jobs.length,0);
  await f.tap(latest);
  assert.equal(f.db.jobs.length,1);
  const job=f.db.jobs[0], saved=f.planner.load(job);
  assert.deepEqual(job.ids,['market','testb']);
  assert.equal(job.at,f.now()+900000);
  assert.equal(saved.extra[0].split(',')[1],Buffer.from(await f.images[0].get('photo').arrayBuffer()).toString('base64'));
  assert.deepEqual(Object.values(saved.variants),all.slice(-2));
  assert.equal(saved.text,all.at(-2));
  assert.ok(!JSON.stringify(saved).includes(all[0].split('\n')[0]));
  assert.equal(f.sent.length,0);
});

test('Viết bài khác kiểm tra lại giờ hẹn, ảnh gốc và nơi đăng',async t=>{
  for(const reason of ['time','image','target']){
    const f=fixture(t);
    await f.review();
    const ok=f.button('Xác nhận hẹn');
    if(reason==='time') f.advance(900001);
    if(reason==='image') fs.writeFileSync(f.selected,'new');
    if(reason==='target') f.db.groups[0].name='Changed';
    await f.tap('Viết bài khác');
    await f.tap(ok);
    assert.equal(f.db.jobs.length + f.sent.length,0);
  }
});

test('Gemini từ Telegram tới giờ chạy chỉ dùng bài đã duyệt, không gọi lại khi gửi',async t=>{
  let requests=0;
  const rows=[
    {head:'Vũ Đạt nhận làm cửa kho lạnh inox 304.',body:'Gửi chiều ngang xe đẩy để mình tính khoảng trống hai bên.'},
    {head:'Vũ Đạt bán cửa kho lạnh inox 304 theo số đo.',body:'Kệ nằm sát góc kho, mình cùng tính xem mở cửa bên nào tiện hơn nhé.'},
  ];
  const request=async(url,options)=>{
    requests++;
    assert.ok(!options.body.includes('Kho thử') && !options.body.includes('facebook.com'));
    return {ok:true,json:async()=>({candidates:[{finishReason:'STOP',content:{parts:[{text:JSON.stringify(rows)}]}}]})};
  };
  const f=fixture(t,null,request);
  await f.review();
  await f.tap('Viết bài khác');
  const previews=f.messages.filter(r=>/^1\/1 ·/.test(r.text));
  assert.equal(previews.length,2);
  assert.match(previews[0].text,/Gemini · vừa viết/);
  assert.match(previews[1].text,/Gemini · bản đã viết sẵn/);
  const chosen=previews[1].text.split('\n\n')[1];
  assert.ok(!chosen.includes('Gemini'));
  assert.notEqual(chosen,previews[0].text.split('\n\n')[1]);
  await f.tap('Xác nhận hẹn');
  const job=f.db.jobs[0];
  assert.equal(f.planner.load(job).text,chosen);
  assert.equal(f.sent.length,0);
  f.advance(job.at-f.now());
  await f.planner.tick();
  assert.equal(f.sent.length,1);
  assert.equal(f.sent[0].text,chosen);
  assert.equal(requests,1);
});

test('Telegram chặn nút cũ, ảnh đổi, nhóm đổi, tạm dừng, xem lỗi và giờ đã đặt',async t=>{
  for(const reason of ['stale','image','target','pause','preview','collision','profile']){
    const f=fixture(t);
    if(reason==='preview') f.failPreview();
    await f.review();
    if(reason!=='preview'){
      const ok=f.button('Xác nhận hẹn');
      if(reason==='stale') f.advance(301000);
      if(reason==='image') fs.writeFileSync(f.selected,'new');
      if(reason==='target') f.db.groups[0].name='Changed';
      if(reason==='pause') f.db.paused=true;
      if(reason==='profile') f.db.profile='54321';
      if(reason==='collision') f.db.jobs.push({mode:'post',at:f.now()+900000,status:'queued',ids:['testb']});
      await f.tap(ok);
    }
    assert.equal(f.db.jobs.filter(j=>j.photoKey).length,0,reason);
    assert.equal(f.sent.length,0);
  }
});

test('Ảnh đã dùng cần thao tác mới, hủy đúng lịch, không ảnh hưởng lịch khác',async t=>{
  const f=fixture(t);
  f.db.inbox={...f.inbox.view(),used:[hash(Buffer.from('door'))]};
  await f.review();
  assert.match(f.last().text,/Ảnh đã dùng/);
  await f.tap('Xác nhận hẹn');
  await f.message('📅 Lịch đăng');
  await f.tap('Hủy ·');
  assert.equal(f.db.jobs[0].status,'queued');
  const cancel=f.button('Xác nhận hủy lịch');
  await f.tap(cancel);
  assert.equal(f.db.jobs[0].status,'cancelled');
  assert.equal(f.db.inbox.used.length,1);
  await f.tap(cancel);
  assert.equal(f.db.jobs.length,1);
});

test('Lịch Telegram giữ ảnh khỏi lượt thư mục, không gửi nếu nơi đăng đã đổi',async t=>{
  const f=fixture(t);
  f.db.inbox={...f.inbox.view(),used:[],enabled:true,ids:['market']};
  await f.review();
  await f.tap('Xác nhận hẹn');
  assert.equal(f.db.jobs.length,1);
  fs.unlinkSync(path.join(f.folder,f.first));
  f.advance(7000);
  const draft=await f.inbox.preview(f.inbox.view(),{readOnly:true});
  assert.ok(draft.empty);
  f.db.groups[0].name='Changed';
  f.advance(900000);
  await f.planner.tick();
  assert.equal(f.db.jobs[0].status,'stopped');
  assert.equal(f.sent.length,0);
});

test('Telegram đồng bộ nhóm, tìm không dấu, lưu yêu thích, giữ lựa chọn qua các trang và chạy không cần thao tác sau khi hẹn',async t=>{
  let updates=0;
  const directory={async sync(){
    updates++;
    const rows=Array.from({length:12},(_,i)=>'Kho lạnh Sài Gòn '+(i+1)+' | facebook.com/groups/saigon'+i);
    rows.push('Kho lạnh Hà Nội | facebook.com/groups/hanoi','Tuyển dụng kho lạnh | facebook.com/groups/jobs');
    f.db.groupDirectory={at:f.now(),profile:f.db.profile,groups:parseGroups(rows.join('\n'))};
  }};
  const f=fixture(t,null,null,directory);
  await f.message('📍 Nơi đăng');
  await f.tap('Chọn nhóm Facebook');
  const sync=f.button('Cập nhật nhóm');
  await f.tap(sync,1111222);
  assert.equal(updates,0);
  await f.tap(sync);
  assert.equal(updates,1);
  await f.tap('Lĩnh vực');
  await f.tap('Kho lạnh và vật tư');
  await f.tap('Khu vực');
  await f.tap('TP.HCM');
  assert.match(f.last().text,/12 nơi/);
  assert.doesNotMatch(f.last().text,/Hà Nội|Tuyển dụng/);
  await f.tap('⋯');
  await f.tap('Thêm yêu thích');
  const star=f.db.groupFavorites.ids[0];
  await f.tap('Yêu thích');
  await f.tap('Kho lạnh Sài Gòn');
  await f.tap('Xóa bộ lọc');
  await f.tap('Sau ›');
  await f.tap('Tìm');
  await f.message('ha noi');
  await f.tap('Kho lạnh Hà Nội');
  await f.tap('Đã chọn');
  await f.tap('Xóa bộ lọc');
  await f.tap('Đã chọn');
  assert.match(f.last().text,/Đã chọn 2 nơi/);
  await f.tap('Chọn ảnh để hẹn');
  await f.tap('Cua-304');
  await f.tap('+5 phút');
  assert.equal(f.db.groups.length,3);
  assert.equal(f.db.jobs.length,0);
  await f.tap('Xác nhận hẹn');
  const [job]=f.db.jobs;
  assert.ok(job, f.last().text);
  assert.equal(job.awake,true);
  assert.deepEqual(new Set(job.ids),new Set([star,'hanoi']));
  assert.equal(f.db.groups.length,5);
  f.db.groupDirectory.groups=[];
  f.advance(job.at-f.now()+100);
  await f.planner.tick();
  await f.planner.tick();
  assert.equal(f.sent.length,1);
  assert.equal(job.status,'done');
  assert.deepEqual(f.sent[0].ids,job.ids);
});

test('Chọn từ ảnh, hủy trước khi lưu hoặc danh sách đổi thì không thêm nhóm, không tạo lịch',async t=>{
  const f=fixture(t);
  f.db.groupDirectory={at:f.now(),profile:f.db.profile,groups:parseGroups('Kho lạnh mới | facebook.com/groups/newroom')};
  await f.start();
  await f.tap('Kho lạnh mới');
  await f.tap('Chọn giờ');
  await f.tap('+5 phút');
  await f.tap('Bỏ soạn');
  assert.equal(f.db.groups.length,3);
  await f.start();
  await f.tap('Kho lạnh mới');
  await f.tap('Chọn giờ');
  await f.tap('+5 phút');
  f.db.groupDirectory.groups=[];
  await f.tap('Xác nhận hẹn');
  assert.equal(f.db.groups.length,3);
  assert.equal(f.db.jobs.length,0);
});

test('Chỉ lưu link nhóm chính sau khi xác nhận, không xóa nhóm đang hẹn',async t=>{
  const f=fixture(t);
  await f.message('📍 Nơi đăng');
  await f.tap('Chọn nhóm Facebook');
  await f.tap('Thêm link');
  await f.message('https://example.com/groups/fake');
  assert.match(f.last().text,/Link chưa đúng/);
  await f.tap('Thêm link');
  await f.message('Kho lạnh | https://www.facebook.com/groups/myroom/');
  assert.equal(f.db.groups.length,3);
  await f.tap('Xác nhận lưu');
  assert.equal(f.db.groups.length,4);
  await f.tap('Tìm');
  await f.message('Kho thử');
  await f.tap('⋯');
  await f.tap('Bỏ khỏi nhóm');
  f.db.jobs.push({status:'queued',ids:['market']});
  await f.tap('Xác nhận bỏ');
  assert.equal(f.db.groups.length,4);
  assert.match(f.last().text,/đang có lịch/);
});
