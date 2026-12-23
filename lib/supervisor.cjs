'use strict';
const path = require('node:path');
const fs = require('node:fs');
const net = require('node:net');
const { fork } = require('node:child_process');
const { createInterface } = require('node:readline');
const { createHash } = require('node:crypto');

// The browser used to enforce single-instance access. It can now sleep, so the
// lock must live as long as the supervisor, including restarts and RDP sessions.
function lock(folder) {
  const id=createHash('sha256').update(path.resolve(folder).toLowerCase()).digest('hex').slice(0,32);
  const address=process.platform==='win32' ? '\\\\.\\pipe\\VuDat-Agent-'+id : '\0vudat-'+id;
  const server=net.createServer(socket=>socket.destroy());
  return new Promise((resolve,reject)=>{
    server.once('error',()=>reject(Error('Vũ Đạt đang chạy hoặc không tạo được khóa riêng.')));
    server.listen(address,()=>{server.unref(); resolve(server);});
  });
}
function restartDelay(failures) {
  return Math.min(300000,5000*2**Math.min(6,failures-1));
}
// Independent from the worker. Never writes to its database or reads bot updates.
async function warnOwner(folder,text) {
  try {
    const db=JSON.parse(fs.readFileSync(path.join(folder,'data.json'),'utf8'));
    const opts=db.options;
    if (!opts?.telegram || opts.alerts===false || !/^\d{5,18}$/.test(opts.chatId)) return;
    const { botToken }=require('./services.cjs').vault(db.protectedData,true);
    if (!/^\d{5,16}:[\w-]{25,}$/.test(botToken)) return;
    const reply=await fetch('https://api.telegram.org/bot'+botToken+'/sendMessage',{
      method:'POST',signal:AbortSignal.timeout(10000),redirect:'error',
      headers:{'Content-Type':'application/json'},body:JSON.stringify({chat_id:opts.chatId,text}),
    });
    return reply.ok && (await reply.json()).ok;
  } catch { return false; }
}
function supervise({folder,daemon=false,entry=path.resolve(__dirname,'../app.cjs'),
  warn=warnOwner, delay=restartDelay, args=process.argv.slice(2), output=process.stdout,
  input=process.stdin, onSpawn=()=>{}, timeout=120000, interval=10000}) {
  const background=daemon || args.includes('--background');
  const stopFile=path.join(folder,'vps.stop');
  let child, retry, failures=0, lastBeat=0, started=0, stopped=false;
  let sentAt=0, recovered=false, quitting=false, alert=Promise.resolve();
  const lines=daemon ? null : createInterface({input});
  function send(value) {
    if (!child?.stdin?.writable) return;
    child.stdin.write(value+'\n');
  }
  lines?.on('line',s=>{
    if (s==='EXIT' || s==='OPEN') {
      if (!child && s==='EXIT') end(0);
      else send(s);
    }
  });
  const timer=setInterval(()=>{
    if (daemon && fs.existsSync(stopFile)) {
      try { fs.unlinkSync(stopFile); quitting=true; } catch {}
    }
    if (quitting) {
      if (!child) return end(0);
      send('EXIT');
    }
    if (child && Date.now()-lastBeat>timeout) child.kill();
  },interval);
  let resolve;
  const finished=new Promise(done=>{resolve=done;});
  function end(code) {
    stopped=true;
    clearInterval(timer);
    clearTimeout(retry);
    lines?.close();
    input.pause();
    resolve(code);
  }
  function notify(text) {
    alert=alert.then(()=>warn(folder,text)).catch(()=>{});
  }
  function launch() {
    if (stopped) return;
    started=lastBeat=Date.now();
    const flags=daemon ? ['--tray','--background'] : args;
    const proc=child=fork(entry,[...flags,'--managed'],{
      silent:true,windowsHide:true,execArgv:[],
    });
    proc.stdin.on('error',()=>{});
    proc.stderr.resume();
    proc.stdout.pipe(output,{end:false});
    proc.on('message',s=>{
      if (s!=='pulse' && s!=='ready') return;
      lastBeat=Date.now();
      if (s==='ready' && failures && !recovered) {
        recovered=true;
        notify('🟢 Vũ Đạt đã khởi động lại. Kiểm tra Lịch đăng nếu có lượt dở. Tool không tự gửi lại bài chưa rõ kết quả.');
      }
    });
    proc.on('error',()=>{});
    proc.once('close',code=>{
      child=null;
      if (code===0 || quitting) return end(code===0 ? 0 : 1);
      if (Date.now()-started>600000) failures=0;
      failures++;
      if (Date.now()-sentAt>=900000) {
        sentAt=Date.now();
        recovered=false;
        notify(background ? '⚠️ Bot Vũ Đạt đã dừng bất thường. Máy đang thử khởi động lại.' :
          '⚠️ Bảng điều khiển Vũ Đạt gặp lỗi. Hãy mở lại ứng dụng để tiếp tục.');
      }
      if (!background) return end(1);
      retry=setTimeout(launch,delay(failures));
    });
    onSpawn(proc);
  }
  launch();
  return finished;
}
async function boot(folder) {
  const daemon=process.argv.includes('--daemon');
  if (process.argv.includes('--stop-daemon')) {
    fs.writeFileSync(path.join(folder,'vps.stop'),'stop');
    return;
  }
  const guard=await lock(folder);
  try {
    if (daemon) {
      if (!fs.existsSync(path.join(folder,'data.json'))) throw Error('Chưa thiết lập Vũ Đạt trên tài khoản này.');
      fs.rmSync(path.join(folder,'vps.stop'),{force:true});
    }
    process.exitCode=await supervise({folder,daemon});
  } finally { guard.close(); }
}
module.exports={supervise,lock,restartDelay,boot};
