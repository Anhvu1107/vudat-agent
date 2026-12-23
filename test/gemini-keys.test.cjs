'use strict';
const {test}=require('node:test'), assert=require('node:assert/strict');
const {createGemini}=require('../lib/gemini.cjs');
const primary='primary'.repeat(4), spare='spare'.repeat(6), spare2='third'.repeat(6);
const args={topic:'door',tone:'trade',key:'ab000000',contact:'0912345678',ids:[]};
const invalid={ok:false,status:400,json:async()=>({error:{details:[{reason:'API_KEY_INVALID'}]}})};
const ok={ok:true,json:async()=>({candidates:[{finishReason:'STOP',content:{parts:[{text:JSON.stringify([
  {head:'Xưởng Vũ Đạt bán cửa kho lạnh.',body:'Ưng mẫu nào gửi em báo giá mẫu đó!'},
])}]}}]})};
function fixture(replies) {
  let clock=Date.UTC(2026,3,5,1,0);
  const saved=new Map(),db={jobs:[],history:[]}, used=[];
  const vault=(obj,read)=>{
    if(read) return saved.get(obj);
    const ref='opaque'+saved.size;
    saved.set(ref,obj);
    return ref;
  };
  const request=async(url,options)=>{
    used.push(options.headers['x-goog-api-key']);
    return replies.shift();
  };
  const init=()=>createGemini({store:{db,save(){}},vault,request,now:()=>clock});
  const w=init();
  w.configure({key:primary,enabled:true});
  w.configure({addBackups:[spare,spare,spare2,primary]});
  return {w,db,used,init,advance:ms=>clock+=ms};
}
test('Chuyển khóa hết hiệu lực, lưu thứ tự sau khởi động và dùng chung bộ đếm',async()=>{
  const f=fixture([invalid,ok,ok]);
  assert.equal(f.w.view().backups,2);
  assert.throws(()=>f.w.configure({addBackups:[spare]}),/đã được lưu/);
  const r=await f.w.pick(args);
  assert.match(r.text,/Vũ Đạt/);
  assert.deepEqual(f.used,[primary,spare]);
  const next=f.init();
  assert.equal(next.view().used,2);
  assert.equal(next.view().backups,1);
  await next.pick({...args,tone:'owner'});
  assert.deepEqual(f.used,[primary,spare,spare]);
  for(const s of [primary,spare,spare2]) assert.ok(!JSON.stringify([f.db,next.view()]).includes(s));
  next.configure({forget:true});
  assert.equal(next.view().used,3);
  assert.equal(f.db.gemini,undefined);
});
test('Giữ nguyên khóa và chờ Retry-After khi hết hạn mức, không reset bằng Chỉ lưu',async()=>{
  const f=fixture([{ok:false,status:429,headers:{get:()=> '1500'},json:async()=>({error:{status:'RESOURCE_EXHAUSTED'}})},ok]);
  assert.match((await f.w.pick(args)).note,/giới hạn/);
  f.w.configure({key:'',enabled:true});
  f.advance(1499000);
  await f.init().pick(args);
  assert.deepEqual(f.used,[primary]);
  assert.equal(f.w.view().backups,2);
  f.advance(2000);
  assert.match((await f.w.pick(args)).text,/Vũ Đạt/);
  assert.deepEqual(f.used,[primary,primary]);
});
test('Quyền truy cập, lỗi máy chủ và sai yêu cầu không tự chuyển khóa',async()=>{
  for(const status of [400,401,403,500,503]){
    const f=fixture([{ok:false,status,json:async()=>({error:{message:'model unavailable'}})}]);
    await f.w.pick(args);
    assert.deepEqual(f.used,[primary]);
    assert.equal(f.w.view().backups,2);
  }
});
test('Nâng cấp cấu hình cũ vẫn gọi được lượt thứ sáu và thử khóa dự phòng ở lượt thứ bảy',async()=>{
  const f=fixture([invalid,ok]);
  f.db.gemini.limit=5;
  f.db.geminiUsage={day:'2026-04-05',calls:5};
  const writer=f.init();
  assert.equal(writer.view().used,5);
  assert.ok(!Object.hasOwn(f.db.gemini,'limit'));
  assert.ok(!Object.hasOwn(writer.view(),'limit'));
  assert.match((await writer.pick(args)).text,/Vũ Đạt/);
  assert.deepEqual(f.used,[primary,spare]);
  assert.equal(f.init().view().used,7);
});
test('Luân phiên theo ngày Thái Bình Dương, giữ đúng thứ tự qua khởi động và khi lưu lại',async()=>{
  const f=fixture([ok,ok,ok,ok,ok]);
  const start=f.w.configure({rotate:true,enabled:true});
  assert.equal(start.rotating,3);
  const hour=3600000;
  // 01:00 UTC on April 5 is 18:00 on April 4 in California.
  await f.w.pick(args);
  f.advance(6*hour-1);
  await f.init().pick({...args,tone:'owner'});
  f.advance(1);
  f.w.configure({rotate:true,enabled:true});
  await f.init().pick({...args,tone:'short'});
  f.advance(24*hour);
  f.db.gemini.cache={};
  await f.init().pick(args);
  f.advance(24*hour);
  await f.init().pick({...args,tone:'owner'});
  assert.deepEqual(f.used,[primary,primary,spare,spare2,primary]);
  const status=f.w.configure({rotate:false,enabled:true});
  assert.equal(status.rotating,1);
  assert.equal(status.standby,2);
});
test('Không gọi khóa ngưng vì thanh toán, chỉ dùng dự phòng khi khóa thường trực hỏng',async()=>{
  const f=fixture([ok,invalid,ok]);
  f.db.gemini.roles=['daily','standby','billing'];
  const status=f.w.configure({rotate:true,enabled:true});
  assert.deepEqual([status.total,status.rotating,status.standby,status.paused],[3,1,1,1]);
  await f.w.pick(args);
  f.advance(86400000);
  await f.init().pick({...args,tone:'owner'});
  assert.deepEqual(f.used,[primary,primary,spare]);
  assert.equal(f.init().view().paused,2);
  f.w.configure({key:spare2,enabled:true});
  assert.equal(f.w.view().paused,0);
  assert.equal(f.w.view().rotate,false);
});
test('Lỗi giới hạn ngày chặn toàn bộ khóa tới ngày Google mới, kể cả khi đã hết Retry-After',async()=>{
  const response={ok:false,status:429,headers:{get:()=> '30'},json:async()=>({error:{
    status:'RESOURCE_EXHAUSTED',details:[{violations:[{quotaId:'GenerateRequestsPerDayPerProjectPerModel-FreeTier'}]}],
  }})};
  const f=fixture([response,ok]);
  f.w.configure({rotate:true,enabled:true});
  await f.w.pick(args);
  f.advance(3600000);
  assert.match((await f.init().pick(args)).note,/hạn mức ngày/);
  assert.deepEqual(f.used,[primary]);
  f.advance(5*3600000);
  assert.match((await f.init().pick(args)).text,/Vũ Đạt/);
  assert.deepEqual(f.used,[primary,spare]);
});
test('Lỗi giới hạn có ưu tiên cao hơn lỗi xác thực và thời gian chờ vẫn áp dụng khi đổi ngày',async()=>{
  const f=fixture([{ok:false,status:403,headers:{get:()=> '25200'},json:async()=>({error:{
    status:'RESOURCE_EXHAUSTED',details:[{reason:'API_KEY_INVALID'}],
  }})},ok]);
  f.w.configure({rotate:true,enabled:true});
  assert.match((await f.w.pick(args)).note,/giới hạn/);
  f.advance(6*3600000);
  await f.init().pick(args);
  assert.deepEqual(f.used,[primary]);
  assert.equal(f.init().view().paused,0);
  f.advance(3600000);
  await f.init().pick(args);
  assert.deepEqual(f.used,[primary,spare]);
});
