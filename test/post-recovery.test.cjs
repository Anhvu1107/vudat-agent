'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { sendWithRecovery, groupError } = require('../lib/post-recovery.cjs');
const { launch } = require('../app.cjs');
const { parseGroups } = require('../lib/store.cjs');
const fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const { once } = require('node:events');
const wait = ms => new Promise(resolve => setTimeout(resolve,ms));
const { createPostReview,reviewResult }=require('../lib/post-review.cjs');
const { createServices }=require('../lib/services.cjs');
const base = { marked:()=>false, stopped:()=>false, session:async()=>'', retry(){}, reset:async()=>{} };

test('Báo cáo mất mạng thử lại đúng thứ tự, không gọi bộ đăng Facebook',async()=>{
  const db={history:[],jobs:[]}, calls=[];
  let clock=2000000000000;
  const service=createServices({test:true,store:{db,save(){}},now:()=>clock,
    busy:()=>false,refresh(){},request:async (url,o)=>{
      let result=[];
      if(url.endsWith('/sendMessage')) {
        calls.push(JSON.parse(o.body).text);
        if (calls.length===1) throw Error('offline');
        result={message_id:calls.length};
      }
      return {ok:true,json:async()=>({ok:true,result})};
    }});
  service.configure({telegram:true,chatId:'999999',botToken:'123456:'+'x'.repeat(30)});
  await service.notifyPost('2/3 · chờ duyệt');
  await service.notifyPost('3/3 · đã đăng');
  assert.equal(db.postNotices.length,2);
  assert.equal(calls.length,1);
  clock+=3500;
  await service.tick();
  await wait(20);
  assert.deepEqual(calls,['2/3 · chờ duyệt','2/3 · chờ duyệt','3/3 · đã đăng']);
  assert.equal(db.postNotices.length,0);
});
test('Đối chiếu chỉ đọc một lần, không nhận nhầm bài thiếu bằng chứng, không bật lịch khác',async()=>{
  const target=parseGroups('Thử | facebook.com/groups/testa')[0];
  const fact={label:'my_pending_content',found:true,exact:true,owner:true,recent:true,photo:true,states:['Đang chờ']};
  for(const change of [{owner:false},{exact:false},{declined:true},{states:[]},{recent:false},{photo:false}]){
    assert.equal(reviewResult([{...fact,...change}],target),null);
  }
  for (const found of [true,false]) {
    const row={id:'row',batchId:'b',mode:'post',groupId:target.id,group:target.name,
      status:'uncertain',key:'key',caption:'đã duyệt',note:'Chưa có thông báo xác nhận rõ ràng',
      date:new Date(Date.now()-100000).toISOString()};
    const job={mode:'post',status:'stopped',keys:{testa:'key'},ids:['testa'],at:Date.now()-110000};
    const db={profile:'demo',history:[row],groups:[target],paused:true,jobs:[job,{status:'queued'}],
      delivery:{id:'b',profile:'demo',groups:[target]}};
    let checked=0;
    const review=createPostReview({store:{db,save(){}},
      delivery:{status:()=>({targets:[row]}),finish(){}},
      inspect:async g=>{checked++;assert.equal(g.id,target.id);return found?[fact]:[];},
      notify:text=>assert.match(text,/Thử/)});
    assert.equal(await review.check(),true);
    await review.check();
    assert.equal(checked,1);
    assert.equal(row.status,found?'pending':'uncertain');
    assert.equal(job.status,found?'done':'stopped');
    assert.equal(db.paused,true);
    if (!found) {
      row.receiptReview={state:'error',at:Date.now()-100000,retryable:false};
      assert.equal(await review.check(),false);
      row.receiptReview.retryable=true;
      assert.equal(await review.check(),true);
      assert.equal(row.receiptReview.attempts,2);
      Object.assign(row.receiptReview,{state:'error',at:Date.now()-100000,retryable:true});
      assert.equal(await review.check(),false);
      assert.equal(checked,2);
    }
  }
});

test('Chỉ thử lại một lần khi lỗi tạm thời, tuyệt đối không bấm lại sau khi ghi sổ',async()=>{
  for (const type of ['click','timeout','network','rules','stop','wrong','login','verify','media']) {
    let attempts = 0, retries = 0;
    const fault = type === 'media' ? groupError('ảnh',true) : type === 'rules' ? groupError('nội quy') :
      type === 'wrong' ? Error('Sai tài khoản') : type === 'network' ? Error('net::ERR_CONNECTION_RESET') :
        Object.assign(Error('timeout'),{name:'TimeoutError'});
    await assert.rejects(sendWithRecovery({...base,
      marked:()=>type==='click', stopped:()=>type==='stop', retry:()=>retries++,
      session:async()=>['login','verify'].includes(type)?type:'',
      action:async()=>{ attempts++; throw fault; }
    }),e=>!!e.groupOnly===!['stop','wrong','login','verify'].includes(type));
    assert.equal(retries,Number(['timeout','network','media'].includes(type)),type);
    assert.equal(attempts,1+retries);
  }
});
test('Một lần thử quá hạn không thể bấm Đăng muộn sau khi đã mở lại Chrome',async()=>{
  let attempts=0, clicks=0, restarts=0;
  const result = await sendWithRecovery({...base,timeout:25,
    action:async check=>{
      if (++attempts===1) await wait(85);
      check();
      clicks++;
      return 'posted';
    },
    reset:async fault=>{assert.equal(fault,true);restarts++;}
  });
  await wait(100);
  assert.deepEqual([result,attempts,clicks,restarts],['posted',2,1,1]);
});

test('Chrome nền ngoại tuyến · khởi động lại khi mất kết nối, bỏ qua nhóm lỗi và gửi nhóm sau đúng một lần',
  {timeout:60000},async t=>{
    const dataDir=fs.mkdtempSync(path.join(os.tmpdir(),'vd-3groups-'));
    const app=await launch({dataDir,test:true,background:true,lowMemory:true,tray:true});
    t.after(async()=>{
      const closed=once(app.lifetime,'close');
      app.requestExit();
      await closed;
    });
    await app.useBrowser(()=>{});
    const first=app.ctx, proto=Object.getPrototypeOf(first), newPage=proto.newPage;
    const {db}=app.store;
    db.profile='demo.author';
    db.groups=parseGroups('A | facebook.com/groups/a\nB | facebook.com/groups/b\nC | facebook.com/groups/c');
    const clicks=[], visits=[], messages=[];
    t.mock.method(app.services,'notifyPost',text=>messages.push(text));
    t.mock.method(proto,'newPage',async function(...args) {
      const page=await newPage.apply(this,args);
      page.on('console',m=>{if(m.text().startsWith('post-')) clicks.push(m.text());});
      await page.route('https://www.facebook.com/groups/**',route=>{
        const id=route.request().url().split('/').at(-2);
        visits.push(id);
        if (visits.length===1) return route.abort('connectionreset');
        const form = '<button onclick="document.querySelector(\'section\').hidden=false">Write something...</button>' +
          '<section role="dialog" hidden><a href="/demo.author">Author</a><div role=textbox contenteditable=true></div>'+
          '<button id="send">Post</button></section><div role="status"></div>'+
          '<script>document.querySelector("#send").onclick=()=>{console.log("post-'+id+'");'+
          'document.querySelector("section").hidden=true;document.querySelector("[role=status]").innerText='+
          JSON.stringify(id==='c'?'pending approval':'Your post was published')+'}</script>';
        return route.fulfill({contentType:'text/html',body:id==='b'?form.replace('section role="dialog" hidden','section role="dialog"'):form});
      });
      return page;
    });
    const job=app.planner.schedule({ids:['a','b','c'],product:'door304',text:'Cửa inox 304',
      extra:[],mode:'post',confirm:true,at:Date.now()+350});
    await wait(410);
    await app.planner.tick();
    for(let i=0;job.status==='working' && i<450;i++) await wait(100);
    assert.notEqual(first,app.ctx);
    assert.deepEqual(visits,['a','a','b','c'],job.note);
    assert.deepEqual(clicks,['post-a','post-c']);
    assert.deepEqual(db.history.map(r=>r.status),['pending','stopped','posted']);
    assert.equal(job.status,'stopped');
    assert.ok(db.paused && db.delivery);
    assert.match(messages[0],/Thử lại/);
    assert.match(messages[1],/Đã đăng/);
    assert.match(messages[2],/Chưa gửi/);
    assert.match(messages[3],/Chờ duyệt/);
    await app.idle(Date.now()+71000);
    assert.ok(!app.ctx);
  });
