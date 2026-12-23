'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const path=require('node:path'),os=require('node:os'),fs=require('node:fs');
const {createServices}=require('../lib/services.cjs');
const {createAlbumVision,predict}=require('../lib/album-vision.cjs');
const {hash}=require('../lib/store.cjs');

function folder(t) {
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'vd-album-'));
  t.after(()=>{for(const name of fs.readdirSync(dir)) fs.unlinkSync(path.join(dir,name));fs.rmdirSync(dir);});
  return dir;
}
function fixture(t,vision) {
  const owner=123456,bot=765432,dir=folder(t);
  const db={groups:[],profile:'12345',history:[],jobs:[]};
  let clock=Date.now(),seq=1,updates=[],latest,downloads=0;
  const message=()=>({chat:{id:owner,type:'private'},from:{id:owner},date:Math.floor(clock/1000),message_id:seq});
  const service=createServices({test:true,store:{db,save(){}},defaultPath:dir,now:()=>clock,
    busy:()=>false,refresh(){},albumVision:vision,request:async(url,options)=>{
      const method=url.split('/').at(-1);
      if(method.endsWith('.jpg')){
        downloads++;
        return new Response(Buffer.concat([Buffer.from([255,216,255]),Buffer.alloc(24,1),Buffer.from(method),Buffer.from([255,217])]));
      }
      const form=options.body instanceof FormData;
      const p=form?Object.fromEntries(options.body):JSON.parse(options.body);
      if(form) p.reply_markup=JSON.parse(p.reply_markup);
      let result=true;
      if(method==='getUpdates') result=updates;
      if(method==='getFile') result={file_path:'images/'+p.file_id+'.jpg'};
      if(['sendPhoto','sendMessage','editMessageText','editMessageCaption'].includes(method)){
        latest=p;result={message_id:82};
      }
      return {ok:true,json:async()=>({ok:true,result})};
    }});
  service.configure({telegram:true,telegramPhotos:true,chatId:String(owner),botToken:bot+':'+'x'.repeat(35)});
  const push=async u=>{updates=u?[{update_id:seq++,...u}]:[];await service.tick();};
  return {db,dir,latest:()=>latest,downloads:()=>downloads,files:()=>fs.readdirSync(dir),
    photo:(file_id,extra={})=>push({message:{...message(),media_group_id:'album',photo:[{file_id}],...extra}}),
    wait:async(ms=1300)=>{clock+=ms;await push();},
    keys:()=>latest.reply_markup.inline_keyboard.flat(),
    tap:(button,who=owner,mid=82)=>push({callback_query:{id:'q'+seq,from:{id:who},data:button.callback_data,
      message:{...message(),message_id:mid,photo:[{}],from:{id:bot,is_bot:true}}}})};
}
test('Album ghép qua nhiều lần kiểm tra, một lần duyệt, ảnh trùng, sửa nhãn và chống bấm lại',async t=>{
  const f=fixture(t,async items=>{
    assert.equal(items.length,4);
    assert.ok(items.every(i=>!i.topic));
    return {count:4,rows:[{topic:'door',hint:'door304'},{topic:'sheet'},{},{topic:'door'}],sheet:Buffer.from('preview')};
  });
  await f.photo('foreign',{from:{id:555}});
  await f.photo('redirect',{forward_origin:{type:'user'}});
  await f.photo('a',{caption:'Cửa 304'});
  await f.wait(500);
  await f.photo('b');
  await f.photo('c');
  await f.photo('a');
  assert.equal(f.downloads(),0);
  await f.wait();
  const key=part=>{const b=f.keys().find(x=>x.text.includes(part));assert.ok(b,part);return b;};
  assert.match(f.latest().caption,/4 ảnh.*4 mẫu/);
  assert.match(f.latest().caption,/4 · Trùng/);
  assert.ok(f.keys().every(k=>Buffer.byteLength(k.callback_data)<=64));
  assert.equal(f.files().length,0);
  const old=key('Nhận 2 ảnh');
  await f.tap(old,333);
  await f.tap(old,undefined,1);
  await f.tap(key('3 ·'));
  await f.tap(key('Nẹp V'));
  await f.tap(old);
  assert.equal(f.files().length,0);
  const save=key('Nhận 3 ảnh');
  await f.tap(save);
  assert.match(f.latest().caption,/3\/4/);
  assert.deepEqual(f.files().map(name=>name.split('-tg-')[0]).sort(),['Cua','Nep-V','Panel']);
  await f.tap(save);
  assert.equal(f.downloads(),7);
  assert.equal(f.db.jobs.length,0);
  assert.equal(f.db.inbox,undefined);
});
test('Album chọn chung ảnh mơ hồ, hủy, hết hạn và không dùng nhãn đoán làm mác inox',async t=>{
  const f=fixture(t,async()=>({count:3,rows:[{},{}],sheet:Buffer.from('grid')}));
  const key=part=>f.keys().find(x=>x.text.includes(part));
  for(const mode of ['cancel','expire','save']) {
    await f.photo('one');await f.photo('two');await f.wait();
    assert.ok(!key('Nhận'));
    await f.tap(key('Chọn chung'));
    await f.tap(key('Cửa inox 430'));
    const save=key('Nhận 2 ảnh');
    if(mode==='cancel') await f.tap(key('Hủy cả lô'));
    if(mode==='expire') await f.wait(901000);
    await f.tap(save);
    assert.equal(f.files().length,mode==='save'?2:0);
  }
  assert.ok(f.files().every(n=>n.startsWith('Cua-430')));
});
test('Album đặt mác chung cho nhiều ảnh cửa, giữ nguyên các loại khác',async t=>{
  const f=fixture(t,async()=>({count:3,rows:[{topic:'door'},{topic:'parts'},{topic:'door'}],sheet:Buffer.from('grid')}));
  const key=part=>f.keys().find(x=>x.text.includes(part));
  for(const id of ['a','b','c']) await f.photo(id);
  await f.wait();
  await f.tap(key('Đặt mác cho 2'));
  await f.tap(key('Cửa inox 304'));
  assert.equal(f.files().length,0);
  await f.tap(key('Nhận 3 ảnh'));
  assert.deepEqual(f.files().map(n=>n.split('-tg-')[0]).sort(),['Cua-304','Cua-304','Phu-kien']);
});
test('Album nhận diện qua mẫu nhưng không khẳng định mác, loại ảnh cá nhân và điểm gần nhau',()=>{
  const rank=[{topic:'panel',score:0.28},{topic:'door',score:0.279}];
  const samples=[{topic:'door304',vec:[0.96]}];
  assert.deepEqual(predict([1],[],rank),{});
  assert.deepEqual(predict([1],samples,rank),{topic:'door',hint:'door304',source:'sample'});
  assert.deepEqual(predict([1],[...samples,{topic:'sheet',vec:[0.95]}],rank),{});
  const truck=[{topic:'door',score:0.29},{topic:'general',score:0.28}];
  const neighbours=[{topic:'door304',vec:[0.89]},{topic:'door430',vec:[0.88]},
    {topic:'door430',vec:[0.87]},{topic:'trim',vec:[0.86]}];
  assert.equal(predict([1],neighbours,truck).topic,'door');
  assert.deepEqual(predict([1],neighbours,rank),{});
  assert.deepEqual(predict([1],neighbours.slice(1),truck),{});
  assert.equal(predict([1],[...samples,{topic:'door430',vec:[0.95]}],rank).hint,undefined);
  for(const topic of ['people','unrelated','document']) assert.deepEqual(predict([1],samples,[{topic,score:1},rank[0]]),{});
});
test('Ảnh lẻ cửa trắng và cửa xanh trên Telegram dùng nhãn đã duyệt, cho phép sửa trước khi lưu',async t=>{
  const f=fixture(t,async items=>({rows:[items[0].topic==='door'?
    {topic:'door430',color:'trắng'}:{topic:'door304',color:'xanh dương'}]}));
  const key=part=>f.keys().find(x=>x.text.includes(part));
  await f.photo('white',{media_group_id:undefined,caption:'Cửa kho lạnh'});
  assert.match(f.latest().text,/430.*màu trắng/);
  assert.equal(f.files().length,0);
  await f.tap(key('Nhận · Cửa inox 430'));
  await f.photo('blue',{media_group_id:undefined});
  assert.match(f.latest().text,/304.*màu xanh dương/);
  await f.tap(key('Cửa chưa rõ mác'));
  assert.deepEqual(f.files().map(n=>n.split('-tg-')[0]),['Cua-430','Cua']);
});
test('Sửa dấu xe cho từng ảnh và giữ đúng mặt hàng khi nhận album',async t=>{
  const f=fixture(t,async()=>({count:21,rows:[{topic:'sheet',dispatch:true},{topic:'door430'}],sheet:Buffer.from('grid')}));
  const key=part=>f.keys().find(x=>x.text.includes(part));
  await f.photo('a');await f.photo('b');await f.wait();
  assert.ok(key('1 · 🚚 Panel'));
  await f.tap(key('1 ·'));
  await f.tap(key('Bỏ dấu'));
  assert.ok(key('1 · Panel'));
  await f.tap(key('2 ·'));
  await f.tap(key('Đánh dấu'));
  await f.tap(key('2 ·'));
  await f.tap(key('Nẹp V'));
  assert.ok(key('2 · 🚚 Nẹp V'));
  await f.tap(key('Nhận 2 ảnh'));
  assert.deepEqual(f.files().map(n=>n.split('-tg-')[0]).sort(),['Nep-V-Xuat-hang','Panel-Anh-thuong']);
  assert.match(f.latest().caption,/1 ảnh xuất hàng/);
  const {photoShelf}=require('../lib/inbox.cjs');
  const shelf=photoShelf(f.dir,Date.now(),[]);
  assert.equal(shelf.rows.filter(r=>r.dispatch).length,1);
  assert.equal(f.db.jobs.length,0);
});
test('Ảnh lẻ cho phép tắt gợi ý xe, nhận theo tên hoặc ghi rõ bối cảnh',async t=>{
  const f=fixture(t,async()=>({count:21,rows:[{topic:'sheet',dispatch:true}]}));
  const key=part=>f.keys().find(x=>x.text.includes(part));
  const single={media_group_id:undefined};
  await f.photo('a',single);
  assert.match(f.latest().text,/🚚 Ảnh xuất hàng/);
  const toggle=key('Bỏ dấu');
  await f.tap(toggle);
  await f.tap(toggle);
  assert.ok(key('Đánh dấu'));
  await f.tap(key('Nhận · Panel'));
  await f.photo('b',{...single,caption:'Nẹp U'});
  await f.photo('c',{...single,caption:'Cửa 430 ảnh thường'});
  assert.deepEqual(f.files().map(n=>n.split('-tg-')[0]).sort(),['Cua-430-Anh-thuong','Nep-U-Xuat-hang','Panel-Anh-thuong']);
});
test('Quy ước màu của xưởng chỉ áp dụng cho cửa, bỏ qua ảnh lẫn màu, tối và nhãn cụ thể',()=>{
  const {doorColor}=require('../lib/door-color.cjs');
  const blue=[34,136,215],white=[215,212,205];
  const picture=rgb=>{
    const bytes=Buffer.alloc(224*224*4);
    for(let y=0;y<224;y++) for(let x=0;x<224;x++) bytes.set(rgb(x,y),(224*y+x)*4);
    return bytes;
  };
  const predictColor=pixels=>doorColor({topic:'door'},pixels).topic;
  const a=picture(()=>blue),b=picture(()=>white);
  assert.equal(predictColor(a),'door304');
  assert.equal(predictColor(b),'door430');
  for(const topic of ['sheet','panel','trim','parts','general','door304','door430',undefined]) {
    assert.equal(doorColor({topic},a).topic,topic);
    assert.equal(doorColor({topic},b).topic,topic);
  }
  assert.equal(predictColor(picture(x=>x<112?blue:white)),'door');
  assert.equal(predictColor(picture(()=>[140,140,140])),'door');
  assert.equal(predictColor(picture(()=>[120,145,169])),'door');
  assert.equal(predictColor(picture((x,y)=>y<90?[120,145,169]:white)),'door430');
  assert.equal(predictColor(picture(()=>[0,0,0])),'door');
  assert.equal(predictColor(picture((x,y)=>y<32 || x<32?blue:white)),'door430');
  assert.equal(predictColor(picture((x,y)=>y<32 || x<32?white:blue)),'door304');
  assert.equal(predictColor(picture(x=>x>96 && x<123?blue:[80,80,80])),'door');
});
test('Album CLIP thực trên CPU, ảnh không tên, bảng thu nhỏ và ảnh mẫu đã ẩn', {timeout:45000},async t=>{
  const {chromium}=require('playwright-core');
  const browser=await chromium.launch({channel:'chrome',headless:true});
  t.after(()=>browser.close());
  const page=await browser.newPage({offline:true}),dir=folder(t);
  await page.goto(require('node:url').pathToFileURL(path.join(__dirname,'../ui/worker.html')).href);
  const vision=createAlbumVision(fn=>fn(page));
  const read=n=>fs.readFileSync(path.join(__dirname,'../ui/img',n+'.webp'));
  const data=read('cua-kho-lanh-vu-dat');
  fs.writeFileSync(path.join(dir,'Cua-304.webp'),data);
  const items=['cua-kho-lanh-vu-dat','panel-thu-cong-vu-dat','nep-u-v-la-vu-dat','phu-kien-studio','cua-inox-430-vu-dat'].map(n=>{
    const data=Buffer.concat([read(n),Buffer.from([0,0])]);
    return {photo:{data,key:hash(data)}};
  });
  const first=await vision(items,dir,{},Date.now()+10000);
  assert.equal(first.count,1);
  assert.equal(first.sheet.subarray(0,2).toString('hex'),'ffd8');
  assert.deepEqual(first.rows.map(r=>r.topic),['door304','sheet','trim','parts','door430']);
  assert.equal(first.rows[0].color,'xanh dương');
  assert.equal(first.rows[4].color,'trắng');
  const next=await vision(items.slice(0,1),dir,{inbox:{hiddenPhotos:[hash(data)]}},Date.now()+10000);
  assert.equal(next.count,0);
  assert.equal(next.rows[0].topic,'door304');
  assert.equal(next.rows[0].hint,undefined);
  const explicit=await vision([{...items[0],topic:'door430'},{...items[4],topic:'door304'}],dir,{},Date.now()+10000);
  assert.deepEqual(explicit.rows.map(r=>r.topic),['door430','door304']);
});
