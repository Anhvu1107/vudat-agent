'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs'), os=require('node:os'), path=require('node:path');
const {createGemini,checked} = require('../lib/gemini.cjs');
const {composeTexts} = require('../lib/copy.cjs');
const {pitches} = require('../lib/pitches.cjs');
const {catalog} = require('../ui/sales.js');
const {launch} = require('../app.cjs');
const key='test_only_key_for_local_fixture';
const contact='0900 222 555';
const rows = [
  {head:'Vũ Đạt bán cửa kho lạnh theo số đo.',body:'Chừa lối cho cả xe hàng lẫn người đẩy nhé.'},
  {head:'Xưởng Vũ Đạt nhận làm cửa kho lạnh.',body:'Kho có mấy phòng, mình tính khổ cửa riêng cho từng phòng.'},
  {head:'Vũ Đạt nhận gia công cửa kho lạnh.',body:'Tay nào thường mở cửa khi đẩy hàng? Mình cùng chọn bên đặt khóa.'},
  {head:'Cửa kho lạnh do Vũ Đạt sản xuất.',body:'Kệ sát góc, coi chừng cánh mở ra vướng hàng.'},
  {head:'Vũ Đạt nhận làm cửa kho lạnh theo mẫu.',body:'Ưng mẫu nào gửi em, em báo giá cho mình.'},
];
const reply = data => ({ok:true,json:async()=>({candidates:[{finishReason:'STOP',content:{parts:[{text:JSON.stringify(data)}]}}]})});
const opts={contact,ids:['secret-group'],facts:'Ghi chú nội bộ.'};
const file={key:'12345678',name:'Cua-tg-private.jpg'};
const args={topic:'door',key:file.key,contact,tone:'trade',ids:opts.ids};
function fixture(request) {
  const db={history:[{mode:'post',status:'posted',groupId:'secret-group',caption:'Nội dung riêng của tôi.'}],jobs:[]};
  let now=Date.UTC(2026,3,4,16,58);
  const vault=(x,read)=>read?{key}:'fake-sealed';
  const store={db,save(){}};
  const init=()=>createGemini({store,request,vault,now:()=>now});
  const writer=init();
  writer.configure({key,enabled:true});
  return {writer,db,init,advance:n=>now+=n};
}

test('Gemini tách bài xuất hàng khỏi bài thường, không đưa ảnh lên API',async()=>{
  const prompts=[];
  const sale={head:'Vũ Đạt bán cửa kho lạnh.',body:'Hàng lên xe như hình. Ưng mẫu này, nhắn em lấy giá!'};
  const {db,writer}=fixture(async(url,options)=>{
    prompts.push(options.body);
    return reply([sale,...rows]);
  });
  const run=dispatch=>composeTexts(opts,{...file,dispatch},'door',db,null,undefined,writer);
  const normal=await run(false),truck=await run(true);
  assert.doesNotMatch(normal.text,/lên xe/);
  assert.match(truck.text,/lên xe/);
  assert.equal(prompts.length,2);
  assert.ok(prompts[1].includes('xuất hàng') && !prompts[1].includes(file.name));
  assert.equal((await run(true)).text,truck.text);
  assert.equal(prompts.length,2);
  for(const body of ['Hôm nay hàng lên xe.', 'Xuất hàng đã giao thành công.', 'Hàng lên xe đi Hà Nội.'])
    assert.equal(checked({...sale,body},'door','trade',true),undefined);
});
test('Không đưa dữ liệu cá nhân vào nội dung gọi Gemini, lưu lại năm bài dùng được sau khởi động',async()=>{
  const requests=[];
  const {writer,db,init,advance}=fixture(async(url,options)=>{requests.push({url,options});return reply(rows)});
  const calls=async(w,skipped)=>composeTexts({...opts,skipped},file,'door',db,null,undefined,w);
  const used=[];
  for(let i=0;i<5;i++) {
    const result=await calls(i?init():writer,used);
    assert.ok(result.text.includes(contact) && result.text.includes(opts.facts));
    assert.match(result.sources[opts.ids[0]],/Gemini/);
    used.push(result.text);
  }
  assert.equal(new Set(used).size,5);
  assert.equal(requests.length,1);
  const {url,options}=requests[0];
  assert.match(url,/^https:\/\/generativelanguage\.googleapis\.com\/v1beta\/models\/gemini-3\.1-flash-lite:generateContent$/);
  assert.equal(options.headers['x-goog-api-key'],key);
  assert.equal(options.redirect,'error');
  const prompt=JSON.stringify(JSON.parse(options.body));
  assert.equal(JSON.parse(prompt).generationConfig.responseJsonSchema.maxItems,5);
  assert.equal(JSON.parse(prompt).generationConfig.thinkingConfig.thinkingLevel,'minimal');
  for (const word of [key,opts.ids[0],contact,opts.facts,file.name,db.history[0].caption,'12345678']) assert.ok(!prompt.includes(word));
  assert.ok(!JSON.stringify(db).includes(key) && !JSON.stringify(writer.view()).includes(key));
  const fallback=await calls(writer,used);
  assert.match(fallback.sources[opts.ids[0]],/bài trên máy/);
  assert.ok(!used.includes(fallback.text));
  assert.equal(requests.length,2);
  assert.equal(writer.view().used,2);
  advance(121000);
  assert.equal(writer.view().used,0);
  await calls(writer,used);
  assert.equal(requests.length,3);
  writer.configure({forget:true});
  assert.equal(writer.view().configured,false);
  assert.equal(db.gemini,undefined);
  assert.equal(writer.view().used,1);
});

test('Tối đa một lần gọi mỗi lượt soạn, nhóm khác nhau dùng lời khác nhau, mẫu riêng và nút tắt không gọi',async()=>{
  let n=0;
  const {writer,db}=fixture(async()=>{n++;return reply(rows)});
  const multi=await composeTexts({...opts,ids:['a','b','c','d','e','f']},file,'door',db,null,undefined,writer);
  assert.equal(n,1);
  assert.equal(new Set(Object.values(multi.variants)).size,6);
  assert.match(multi.sources.f,/bài trên máy/);
  writer.configure({key,enabled:false});
  const off=await composeTexts(opts,file,'door',db,null,undefined,writer);
  assert.equal(Object.keys(off.sources).length,0);
  writer.configure({key,enabled:true});
  const custom=await composeTexts(opts,file,'general',db,{title:'Đơn riêng',body:'Bài soạn riêng.'},undefined,writer);
  assert.match(custom.text,/Đơn riêng/);
  assert.equal(n,1);
});
test('Loại câu sai vai, sai vật liệu, hứa giá, lộ liên hệ và câu không phù hợp',()=>{
  for (const bad of ['Cần mua cửa kho lạnh','Bên mình bán cửa kho lạnh','Vũ Đạt bán cửa kho lạnh inox 304.','Vũ Đạt bán panel EPS.'])
    assert.ok(!checked({...rows[0],head:bad},'door','trade'));
  for (const bad of ['giao ngay','miễn phí','có sẵn','Zalo','https://other.com','bảo hành','inox','EPS','4 bộ','lắp đặt','tính toán kỹ','êm ru','x'.repeat(106)])
    assert.ok(!checked({...rows[0],body:bad},'door','trade'),bad);
  assert.ok(checked({...rows[0],head:'Vũ Đạt bán cửa kho lạnh inox 304.'},'door304','trade'));
  for(const id of Object.keys(catalog)){
    const examples=pitches(id);
    assert.ok(examples.length>=2,id);
    for(const example of examples) assert.ok(checked(example,id,'trade'),id+' '+example.body);
  }
});
test('Hết hạn mức, mất mạng hoặc kết quả rỗng đều có bản dự phòng, không lộ lỗi thô',async()=>{
  for (const request of [async()=>({ok:false,status:429}),async()=>{throw Error(key)},async()=>reply([])]){
    const {writer,db}=fixture(request);
    const r=await composeTexts(opts,file,'door',db,null,undefined,writer);
    assert.match(r.text,/Vũ Đạt/);
    assert.match(r.sources[opts.ids[0]],/bài trên máy/);
    assert.ok(!JSON.stringify(r).includes(key));
    assert.equal(writer.view().used,1);
    assert.equal(db.jobs.length,0);
  }
});
test('Thử trong giao diện thật với máy chủ mô phỏng, khóa được Windows mã hóa, không tự gửi', {timeout:45000},async t=>{
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'vd-api-check-'));
  let n=0;
  const app=await launch({test:true,tray:true,dataDir:dir,geminiRequest:async()=>{
    n++;
    return n===1 ? reply(rows) : {ok:false,status:429};
  }});
  t.after(()=>app.ctx.close());
  const p=app.panel;
  await p.waitForSelector('.product');
  const original=await p.inputValue('#body');
  await p.click('#gemini');
  assert.equal(await p.locator('#gmLimit').count(),0);
  await p.fill('#gmKey',key);
  await p.selectOption('#gmTopic','door');
  await p.click('#gmTry');
  await p.waitForSelector('#gmPreview:not([hidden])',{timeout:15000});
  assert.equal(await p.inputValue('#gmKey'),'');
  assert.match(await p.innerText('#gmUsage'),/đã gọi 1 lượt hôm nay/);
  assert.equal(n,1);
  const first=await p.innerText('#gmPreview');
  assert.match(first,/Vũ Đạt/);
  await p.click('#gmTry');
  await p.waitForFunction(a=>document.querySelector('#gmPreview').innerText!==a && !document.querySelector('#gmPreview').hidden,first);
  assert.equal(n,1);
  assert.equal(await p.inputValue('#body'),original);
  await p.fill('#gmKey','offline_fixture_second_key');
  await p.click('#gmAdd');
  await p.waitForSelector('#gmRotateRow:not([hidden])');
  await p.check('#gmRotate');
  await p.selectOption('#gmTopic','door304');
  await p.click('#gmTry');
  await p.waitForFunction(()=>document.querySelector('#gmNote').innerText.includes('Dùng bài trên máy'));
  assert.match(await p.innerText('#gmPreview'),/304/);
  assert.match(await p.innerText('#gmKeys'),/2 luân phiên/);
  assert.equal(n,2);
  await p.click('#gmTry');
  await p.waitForFunction(()=>document.querySelector('#gmNote').innerText.includes('Dùng bài trên máy'));
  assert.equal(n,2);
  assert.equal(await p.inputValue('#body'),original);
  assert.ok(!fs.readFileSync(path.join(dir,'data.json'),'utf8').includes(key));
  const {value}=await p.evaluate(()=>window.desktop('state'));
  assert.equal(value.gemini.enabled,true);
  assert.equal(value.gemini.rotate,true);
  assert.ok(!JSON.stringify(value).includes(key));
  assert.ok(!value.gemini.secret);
  assert.equal(value.jobs.length+value.history.length,0);
});
