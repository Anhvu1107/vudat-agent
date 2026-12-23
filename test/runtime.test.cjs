'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {once}=require('node:events');
const {PassThrough}=require('node:stream');
const {spawn}=require('node:child_process');
const fs=require('node:fs'), os=require('node:os'), path=require('node:path');
const {cleanup,trackBackup}=require('../lib/maintenance.cjs');
const {sessionProblem,createHealth}=require('../lib/runtime-health.cjs');
const {lock,supervise,restartDelay}=require('../lib/supervisor.cjs');
const {taskXML}=require('../lib/vps-task.cjs');
const {createServices}=require('../lib/services.cjs');
const {openStore,hash}=require('../lib/store.cjs');
const {launch}=require('../app.cjs');
const tmp=()=>fs.mkdtempSync(path.join(os.tmpdir(),'vd-runtime-'));
const wait=ms=>new Promise(resolve=>setTimeout(resolve,ms));

test('Chỉ dọn ảnh tải dở cũ và lịch đã hoàn tất còn đúng dấu kiểm',()=>{
  const folder=tmp(), photos=path.join(folder,'Anh'), dir=path.join(folder,'Lich');
  for(const p of [photos,dir]) fs.mkdirSync(p);
  const base='Cua-304-tg-'+'a'.repeat(24)+'.jpg', expired='~'+base+'.part';
  const old=Date.now()-90000000;
  function file(parent,name,mtime=old) {
    const target=path.join(parent,name);
    fs.writeFileSync(target,'ảnh');
    fs.utimesSync(target,mtime/1000,mtime/1000);
  }
  for(const name of [base,expired,'~other.part','~Other-tg-'+'a'.repeat(24)+'.jpg.part']) file(photos,name);
  file(photos,expired.replace('Cua-304','Panel'),Date.now());
  const db={jobs:['queued','working','done','stopped','cancelled','missed'].map((status,i)=>{
    const id=require('node:crypto').randomUUID();
    file(dir,id+'.json');
    return {id,status,checksum:hash(i===4?'sửa':'ảnh')};
  })};
  const result=cleanup({db,folder,photos,now:Date.now()});
  assert.equal(result.removed,3);
  assert.equal(result.failed,0);
  assert.equal(fs.readdirSync(photos).length,4);
  assert.ok(!fs.existsSync(path.join(photos,expired)));
  assert.deepEqual(db.jobs.filter(j=>fs.existsSync(path.join(dir,j.id+'.json'))).map(j=>j.status),
    ['queued','working','stopped','cancelled']);
});
test('Luân phiên bản sao giữ nguyên tệp xuất tay và tệp đã sửa',()=>{
  const dir=tmp(), db={};
  const name=i=>path.join(dir,'VuDat-2026-12-01-'+String(i).padStart(8,'0')+'.vudat');
  fs.writeFileSync(name(0),'manual');
  for(let i=1;i<=9;i++){
    fs.writeFileSync(name(i),'backup');
    trackBackup(db,name(i),7);
    if (i===1) fs.writeFileSync(name(i),'changed');
  }
  assert.ok(fs.existsSync(name(0)) && fs.existsSync(name(1)) && !fs.existsSync(name(2)));
  assert.equal(db.backupFiles.length,7);
});
test('Báo đúng màn hình đăng nhập, thử lại khi mạng lỗi và không lặp tin',async()=>{
  const page=url=>({url:()=>url,isClosed:()=>false,locator:()=>({first:()=>({isVisible:()=>false})})});
  assert.equal(await sessionProblem(page('https://www.facebook.com/login/?next=x')),'login');
  assert.equal(await sessionProblem(page('https://www.facebook.com/checkpoint/')),'verify');
  assert.equal(await sessionProblem(page('https://example.org/login/')),'');
  assert.equal(await sessionProblem(page('https://www.facebook.com/groups/test')),'');
  let clock=Date.now();
  const store=openStore(tmp());
  Object.assign(store.db,{profile:'demo',options:{telegram:true}});
  const messages=[];
  const health=createHealth({store,now:()=>clock,send:async text=>messages.push(text)>1});
  health.session('login');
  await health.flush();
  await health.flush();
  assert.equal(messages.length,1);
  clock+=301000;
  await health.flush();
  health.session('login');
  await health.flush();
  assert.equal(messages.length,2);
  health.session('ok');
  await health.flush();
  assert.match(messages[2],/đăng nhập lại/);
  assert.ok(!store.db.fbHealth);
});
test('Tín hiệu bên ngoài cần bật riêng, đúng địa chỉ và bot phải đọc Telegram thành công',async()=>{
  const store=openStore(tmp()), signals=[];
  let clock=Date.now(), online=false;
  const service=createServices({store,test:true,now:()=>clock,busy:()=>false,refresh(){},
    request:async (url,options)=>{
      if (url.startsWith('https://api.telegram.org/')) {
        if (!online) throw Error('offline');
        return {ok:true,json:async()=>({ok:true,result:[]})};
      }
      signals.push({url,options});
      return {ok:true};
    }});
  const settings={telegram:true,chatId:'333333',botToken:'123456:'+'x'.repeat(33),monitor:true};
  assert.throws(()=>service.configure({...settings,ping:'https://example.org/'}));
  assert.throws(()=>service.configure({...settings,idleSeconds:-1}));
  const ping='https://hc-ping.com/'+require('node:crypto').randomUUID();
  service.configure({...settings,ping});
  await service.tick();
  assert.equal(signals.length,0);
  online=true;
  await service.tick();
  await service.tick();
  assert.equal(signals.length,1);
  assert.equal(signals[0].options.body,undefined);
  assert.equal(signals[0].options.redirect,'error');
  assert.ok(!JSON.stringify(service.view()).includes(ping));
  assert.ok(!JSON.stringify(store.db).includes(ping));
  clock+=61000;
  await service.tick();
  assert.equal(signals.length,2);
  service.configure({...settings,monitor:false});
  clock+=61000;
  await service.tick();
  assert.equal(signals.length,2);
});
test('Khóa dữ liệu chặn chạy trùng và tác vụ dùng đúng người dùng, không chứa mật khẩu',async()=>{
  const dir=tmp();
  const guard=await lock(dir);
  try { await assert.rejects(lock(dir)); } finally {guard.close();}
  const xml=taskXML('C:\\Apps & tools','S-1-5-21-1');
  assert.match(xml,/<BootTrigger>/);
  assert.match(xml,/Apps &amp; tools\\runtime\\node\.exe/);
  assert.match(xml,/--daemon/);
  assert.match(xml,/PT0S/);
  assert.doesNotMatch(xml,/<Password>|HighestAvailable/);
});
test('Tiến trình giám sát phục hồi sau lỗi và treo, tôn trọng lệnh thoát', {timeout:20000},async()=>{
  const folder=tmp(), entry=path.join(folder,'offline.cjs'), signals=[], input=new PassThrough();
  fs.writeFileSync(entry,"const fs=require('fs');const marker=__filename+'.counter';"+
    "const n=fs.existsSync(marker)?Number(fs.readFileSync(marker)):0;fs.writeFileSync(marker,String(n+1));"+
    "if (!n) process.exit(1);else if(n===1) setInterval(()=>{},500);else {process.send('ready');setTimeout(()=>process.exit(0),50);}");
  let count=0;
  const result=await supervise({folder,entry,args:['--tray','--background'],timeout:1500,interval:100,
    delay:()=>10,warn:(_,text)=>signals.push(text),input,output:new PassThrough(),onSpawn:()=>count++});
  assert.equal(result,0);
  assert.equal(count,3);
  assert.equal(signals.length,2);
  assert.equal(restartDelay(100),300000);
});
test('Chạy nền thật với dữ liệu trống, không trình duyệt, đóng đúng lệnh', {timeout:25000}, async t=>{
  const home=tmp();
  const worker=spawn(process.execPath,[path.resolve(__dirname,'../app.cjs'),'--tray','--background'],{
    env:{...process.env,LOCALAPPDATA:home},windowsHide:true,stdio:'pipe'});
  t.after(()=>{if(worker.exitCode===null) worker.kill();});
  const exit=once(worker,'close');
  const [bytes]=await once(worker.stdout,'data');
  assert.match(bytes.toString(),/VD:HIDDEN/);
  assert.ok(!fs.existsSync(path.join(home,'VuDatAgent','TrinhDuyet')));
  worker.stdin.write('EXIT\n');
  assert.equal((await exit)[0],0);
});
test('Chế độ VPS tự chạy không cần cửa sổ và từ chối bản thứ hai trên cùng dữ liệu', {timeout:30000}, async t=>{
  const home=tmp(), data=path.join(home,'VuDatAgent');
  openStore(data).save();
  const run=option=>spawn(process.execPath,[path.resolve(__dirname,'../app.cjs'),option],{
    env:{...process.env,LOCALAPPDATA:home},windowsHide:true,stdio:'pipe'});
  const task=run('--daemon');
  t.after(()=>{if(task.exitCode===null) task.kill();});
  const exit=once(task,'close');
  const [bytes]=await once(task.stdout,'data');
  assert.match(bytes.toString(),/VD:HIDDEN/);
  assert.equal((await once(run('--daemon'),'close'))[0],1);
  assert.equal((await once(run('--stop-daemon'),'close'))[0],0);
  assert.equal((await exit)[0],0);
  assert.ok(!fs.existsSync(path.join(data,'TrinhDuyet')));
});
test('Cài đặt trên bảng điều khiển lưu thời gian nghỉ và tùy chọn dọn dẹp',async t=>{
  const app=await launch({test:true,tray:true,dataDir:tmp()});
  t.after(()=>app.ctx.close());
  const p=app.panel;
  await p.click('[data-page=plans]');
  await p.click('#telegramSetup > summary');
  assert.equal(await p.inputValue('#idleSeconds'),'60');
  assert.ok(await p.isChecked('#cleanup'));
  await p.selectOption('#idleSeconds','180');
  await p.uncheck('#checkLogin');
  await p.click('#saveOptions');
  await p.waitForFunction(()=>state.services.settings.idleSeconds===180,null,{timeout:5000});
  assert.equal(app.store.db.options.checkLogin,false);
  assert.equal(app.store.db.options.monitor,false);
  assert.equal(app.store.db.options.autoBackup,false);
  assert.equal(app.store.db.options.autoStart,false);
});
test('Tắt Chrome riêng ngoài ý muốn, xử lý lại ảnh và đóng khi rảnh', {timeout:45000}, async t=>{
  const dir=tmp();
  const app=await launch({test:true,dataDir:dir,tray:true,background:true,lowMemory:true});
  t.after(async()=>{const closed=once(app.lifetime,'close');app.requestExit();await closed;});
  const name=path.join(app.inbox.view().path,'Cua-430-tg-'+'a'.repeat(24)+'.webp');
  fs.copyFileSync(path.join(__dirname,'../ui/img/cua-inox-430-vu-dat.webp'),name);
  const ref=hash(fs.readFileSync(name)).slice(0,32);
  const render=()=>app.inbox.viewPhoto(app.inbox.view().path,ref,true);
  assert.ok((await render()).url.startsWith('data:image/'));
  const first=app.ctx;
  await first.close();
  assert.ok(!app.ctx);
  assert.ok((await render()).url.startsWith('data:image/'));
  assert.notEqual(app.ctx,first);
  await app.useBrowser(async()=>{
    await app.idle(Date.now()+120000);
    assert.ok(app.ctx);
  });
  await app.idle(Date.now()+61000);
  assert.ok(!app.ctx);
  const job=app.planner.schedule({mode:'demo',text:'Bài thử',usePhoto:true,product:'door304',extra:[],ids:[]});
  assert.equal(job.status,'queued');
  for (let i=0;i<105 && ['queued','working'].includes(job.status);i++) await wait(200);
  assert.equal(job.status,'done',job.note);
  assert.equal(app.store.db.history[0].status,'demo');
});
