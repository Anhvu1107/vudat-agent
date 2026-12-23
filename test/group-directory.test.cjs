'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {createDirectory,availableGroups,directoryOf}=require('../lib/group-directory.cjs');
const {selectGroups}=require('../lib/joined-groups.cjs');
const {loadPlaces,placesPage}=require('../lib/telegram-places.cjs');
const {parseGroups}=require('../lib/store.cjs');

const url=id=>'https://www.facebook.com/groups/'+id+'/';
function setup() {
  let clock=Date.now(),calls=0,locked=false;
  const db={profile:'123456',groups:parseGroups('Tên đã lưu | '+url('one')),options:{telegram:true}};
  const store={db,save(){}};
  const links=[[url('one'),'Kho lạnh Sài Gòn'],[url('two'),'Cửa kho lạnh Hà Nội'],
    [url('two'),'Cửa kho lạnh Hà Nội'],[url('sales'),'Kho lạnh cấm quảng cáo'],
    [url('jobs'),'Tuyển dụng kỹ sư kho lạnh'],[url('foo'),'Mua bán ô tô'],['https://example.com/groups/bad','Kho lạnh']];
  const data={count:6,total:6,labeled:6,groups:selectGroups(links,[])};
  let scan=async()=>data;
  const dir=createDirectory({store,now:()=>clock,busy:()=>locked,scan:profile=>{calls++;return scan(profile);}});
  return {db,dir,data,calls:()=>calls,advance:n=>clock+=n,busy:v=>locked=v,scan:fn=>scan=fn};
}
test('Tự đồng bộ theo tài khoản, bỏ nhóm sai ngành hoặc cấm bán, không ghi đè nhóm đã lưu',async()=>{
  const f=setup();
  await f.dir.tick();
  assert.equal(f.db.groups.length,1);
  assert.deepEqual(availableGroups(f.db).map(g=>g.name),['Tên đã lưu','Cửa kho lạnh Hà Nội']);
  await f.dir.tick();
  assert.equal(f.calls(),1);
  f.advance(86400000);
  f.busy(true);
  await f.dir.tick();
  assert.equal(f.calls(),1);
  f.busy(false);
  await f.dir.tick();
  assert.equal(f.calls(),2);
  f.db.profile='456789';
  assert.equal(directoryOf(f.db),null);
  assert.equal(availableGroups(f.db).length,1);
});
test('Tải lại bị lỗi, thiếu trang hoặc đổi nick trong lúc quét đều không làm mất dữ liệu',async()=>{
  const f=setup();
  const old=await f.dir.sync();
  f.scan(async()=>({...f.data,partial:true,count:1}));
  await assert.rejects(f.dir.sync(),/một phần/);
  f.scan(async()=>{throw Error('login')});
  await assert.rejects(f.dir.sync());
  let resolve;
  f.scan(()=>new Promise(r=>resolve=r));
  const first=f.dir.sync();
  assert.equal(first,f.dir.sync());
  f.db.profile='7654321';
  resolve(f.data);
  await assert.rejects(first,/đã đổi/);
  assert.deepEqual(f.db.groupDirectory,old);
});
test('Danh sách nhiều trang chỉ đưa mã lựa chọn vào nút và hiển thị đúng trang cuối',()=>{
  const f=setup();
  f.db.groupDirectory={profile:f.db.profile,at:Date.now(),groups:Array.from({length:447},(_,i)=>({
    id:'item'+i,url:url('item'+i),name:'Hội kho lạnh '+i+' '+ 'a'.repeat(140)}))};
  const s={manage:true,ids:new Set()};
  loadPlaces(s,f.db);
  assert.equal(s.targets.length,448);
  const view=placesPage(s,f.db,999);
  assert.match(view.text,/Trang 90\/90/);
  assert.ok(view.text.length<=4096);
  assert.equal(view.rows.flat().filter(b=>b[1]==='toggle').length,3);
  assert.ok(!view.rows.flat().some(b=>b[0].includes('Sau ›')));
});
