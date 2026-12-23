'use strict';
const { personalDestination } = require('./profile.cjs');
const { fail } = require('./store.cjs');

const pingURL = /^https:\/\/hc-ping\.com\/[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/i;
function runtimeSettings(opts={}) {
  const idle = Number(opts.idleSeconds ?? 60);
  const keep = Number(opts.keepBackups ?? 0);
  if (![0,30,60,180,300].includes(idle) || ![0,7,14,30].includes(keep))
    fail('Thời gian nghỉ hoặc số bản sao không hợp lệ.');
  return {
    idleSeconds:idle, keepBackups:keep, cleanup:opts.cleanup!==false,
    alerts:opts.alerts!==false, checkLogin:opts.checkLogin!==false, monitor:!!opts.monitor,
  };
}
async function sessionProblem(page) {
  if (!page || page.isClosed()) return '';
  try {
    const u=new URL(page.url());
    if (u.protocol!=='https:' || !/^(?:www\.|m\.|web\.)?facebook\.com$/.test(u.hostname)) return '';
    if (/^\/(?:checkpoint|two_step_verification|two_factor|auth_platform)(?:\/|$)/.test(u.pathname))
      return 'verify';
    if (/^\/(?:login(?:\.php)?|recover)(?:\/|$)/.test(u.pathname)) return 'login';
    // A frozen renderer must not also block the recovery probe.
    let timer;
    try {
      const issue = await Promise.race([
        (async () => {
          if (await page.locator('input[type="password"]:visible').first().isVisible()) return 'login';
          if (await page.locator('iframe[src*="captcha"]:visible,[id*="captcha_response"]:visible').first().isVisible())
            return 'verify';
          return '';
        })(),
        new Promise(resolve => { timer=setTimeout(()=>resolve(''),2500); }),
      ]);
      if (issue) return issue;
    } finally { clearTimeout(timer); }
  } catch {}
  return '';
}
async function probeLogin(page,profile) {
  const url=personalDestination(profile).url;
  await page.goto(url,{waitUntil:'domcontentloaded',timeout:30000});
  const edit = page.getByRole('button',{name:/^(Chỉnh sửa trang cá nhân|Edit profile)$/i}).first();
  if (!await sessionProblem(page)) await edit.waitFor({state:'visible',timeout:10000}).catch(()=>{});
  const issue = await sessionProblem(page);
  if (issue) return issue;
  const { isProfileHome } = require('./profile.cjs');
  if (isProfileHome(page.url(),personalDestination(profile)) && await edit.isVisible()) return 'ok';
  return ''; // a network or layout error is not proof of logout
}

function createHealth({store,send,now=Date.now}) {
  const {db}=store;
  let sending=false, retryAt=0, lastCheck=0;
  function session(status) {
    if (!status) return;
    lastCheck=now();
    if (!db.profile || !db.options?.telegram || db.options.alerts===false) return;
    const old=db.fbHealth;
    if (status==='ok' && (!old || old.profile!==db.profile)) return;
    if (old?.profile===db.profile && old.status===status) return;
    db.fbHealth={profile:db.profile,status,at:now(),pending:true};
    retryAt=0;
    store.save();
  }
  function due() {
    return db.profile && db.options?.telegram && db.options.alerts!==false &&
      db.options.checkLogin!==false && now()-lastCheck>=6*3600000;
  }
  async function flush() {
    const item=db.fbHealth;
    if (!item?.pending || item.profile!==db.profile || sending || now()<retryAt ||
        !db.options?.telegram || db.options.alerts===false) return;
    sending=true;
    retryAt=now()+300000;
    try {
      const text=item.status==='ok' ? '🟢 Đã thấy Facebook đăng nhập lại. Kiểm tra lịch đã tạm dừng trước khi bật lại.' :
        (item.status==='verify' ? '⚠️ Facebook yêu cầu xác minh.' : '⚠️ Facebook yêu cầu đăng nhập lại.') +
        ' Mở Facebook trong Vũ Đạt trên máy chạy bot và kiểm tra lịch. Bài đã quá giờ sẽ không tự đăng bù.';
      if (await send(text) && db.fbHealth===item) {
        if (item.status==='ok') delete db.fbHealth;
        else item.pending=false;
        store.save();
      }
    } finally { sending=false; }
  }
  return {session,due,flush,checked:()=>{lastCheck=now();}};
}
module.exports={runtimeSettings,sessionProblem,probeLogin,createHealth,pingURL};
