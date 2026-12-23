'use strict';
const fs = require('node:fs'),
  path = require('node:path');
const { execFileSync } = require('node:child_process');
const { fail } = require('./store.cjs');
const { randomBytes } = require('node:crypto');
const { ownerMessage, attachment, receivePhoto, fetchPhoto } = require('./telegram-photos.cjs');
const { createAlbums } = require('./telegram-albums.cjs');
const { shortcut, screen, btn, welcome, commands, photoLink, bookButton, quickButton, products, retryRows } = require('./telegram-menu.cjs');
const { recent } = require('./telegram-shortcuts.cjs');
const { reserved } = require('./telegram-job.cjs');
const { createButtons, ownCallback } = require('./telegram-buttons.cjs');
const { directoryOf } = require('./group-directory.cjs');
const { runtimeSettings, pingURL } = require('./runtime-health.cjs');
const { cleanup, trackBackup } = require('./maintenance.cjs');
const rotation = require('./rotation.cjs');
const menuVersion = 14;
const menuLifetime = 30 * 60;
const allowedUpdates = ['message', 'callback_query'];
const { files } = require('./inbox.cjs');
const tokenPattern = /^\d{5,16}:[\w-]{25,}$/;
const slots = require('../ui/slots.js');
const powershell = path.join(
  process.env.SystemRoot || 'C:\\Windows',
  'System32',
  'WindowsPowerShell',
  'v1.0',
  'powershell.exe'
);
function shell(script, input) {
  return execFileSync(
    powershell,
    ['-NoProfile', '-NonInteractive', '-Command', "$ErrorActionPreference='Stop';" + script],
    { windowsHide: true, input, encoding: 'utf8', timeout: 10000, stdio: ['pipe', 'pipe', 'pipe'] }
  ).trim();
}
// DPAPI is tied to the signed-in Windows user. Secrets never appear in argv.
function vault(data, read = false) {
  const bytes = read ? data : Buffer.from(JSON.stringify(data)).toString('base64');
  const operation = read ? 'Unprotect' : 'Protect';
  try {
    const result = shell(
      'Add-Type -AssemblyName System.Security;$b=[Convert]::FromBase64String([Console]::In.ReadToEnd());' +
        '[Convert]::ToBase64String([Security.Cryptography.ProtectedData]::' +
        operation +
        '($b,$null,[Security.Cryptography.DataProtectionScope]::CurrentUser))',
      bytes
    );
    return read ? JSON.parse(Buffer.from(result, 'base64').toString('utf8')) : result;
  } catch {
    fail('Windows không mở được kho bí mật của người dùng. Cấu hình lại trên máy này.');
  }
}
function startup(enable) {
  const target = path.resolve(__dirname, '../VuDat-Lich.exe');
  if (enable && !fs.existsSync(target)) fail('Không tìm thấy VuDat-Lich.exe.');
  const cmd = '$file=Join-Path ([Environment]::GetFolderPath("Startup")) "VuDatAgent.lnk";';
  if (enable)
    shell(
      cmd +
        '$app=[Text.Encoding]::UTF8.GetString([Convert]::FromBase64String([Console]::In.ReadToEnd()));$lnk=(New-Object -ComObject WScript.Shell).CreateShortcut($file);$lnk.TargetPath=$app;$lnk.Arguments="--background";$lnk.WorkingDirectory=Split-Path -Parent $app;$lnk.Save()',
      Buffer.from(target).toString('base64')
    );
  else shell(cmd + 'if(Test-Path -LiteralPath $file){Remove-Item -LiteralPath $file}', '');
}
function command(update, chatId, now) {
  const m = update.message;
  if (!ownerMessage(update, chatId) || m.forward_origin) return null;
  const age = now / 1000 - m.date;
  if (age < -60) return null;
  const read = shortcut(m.text);
  if (read) return age <= menuLifetime ? read : null;
  return age <= 60 && ['/pause', '/resume'].includes(m.text) ? m.text : null;
}
// A queue can contain several hours of taps after Windows wakes up. Offer one
// fresh menu, never replay a control, an old callback or a forwarded message.
function delayedMenu(updates, chatId, now, offset) {
  let latest;
  for (const update of updates) {
    if (!Number.isSafeInteger(update.update_id) || update.update_id < offset ||
        !ownerMessage(update, chatId) || update.message.forward_origin) continue;
    const m = update.message;
    if (command(update, chatId, now) || m.photo || m.document) return null;
    if (now / 1000 - m.date > menuLifetime && shortcut(m.text)) latest = update;
  }
  return latest;
}
function createServices({
  store,
  transfer,
  planner,
  delivery,
  directory,
  inbox,
  busy,
  refresh,
  test = false,
  now = Date.now,
  request = fetch,
  defaultPath = path.resolve(__dirname, '../Anh-cho-dang'),
  albumVision,
  folder,
  runtime = () => '',
  preview = false,
}) {
  const { db } = store;
  let pairing, menuRetry = 0;
  const unlabelled = new Map();
  const destination = () => !preview && db.inbox?.enabled ? db.inbox.path : defaultPath;
  let secrets = {},
    note = '',
    polling = false,
    backupRetry = 0,
    enabled = false;
  let lastPoll = 0, lastReply = 0, connectionError = '', nextPing = 0, pingOK = false;
  let pollStarted = 0, maintenanceAt = 0, processingUpdates = false;
  const connection = () => ({
    enabled: enabled && !!db.options?.telegram, lastPoll, lastReply, error: connectionError,
    receipt: db.telegramReceipt,
  });
  const view = () => ({ settings: {...db.options,...runtimeSettings(db.options)}, note,
    lastBackup:db.lastBackup, cleanup:db.cleanup, pingOK, photoPath: destination(), connection: connection() });
  function configure(opts) {
    const settings = {
      ...runtimeSettings(opts),
      autoStart: !!opts.autoStart,
      telegram: !!opts.telegram,
      telegramPhotos: !!opts.telegram && opts.telegramPhotos === true,
      autoBackup: !!opts.autoBackup,
      chatId: String(opts.chatId || '').trim(),
    };
    const next = {
      ping: settings.monitor ? opts.ping || secrets.ping : '',
      botToken: settings.telegram ? opts.botToken || secrets.botToken : '',
      backupKey: settings.autoBackup ? opts.backupKey || secrets.backupKey : '',
    };
    if (
      settings.telegram &&
      (!/^\d{5,18}$/.test(settings.chatId) || !tokenPattern.test(next.botToken || ''))
    )
      fail('Cần token bot hợp lệ và ID Telegram cá nhân.');
    if (
      settings.autoBackup &&
      (!next.backupKey || next.backupKey.length < 8 || next.backupKey.length > 256)
    )
      fail('Mật khẩu bản sao cần từ 8 đến 256 ký tự.');
    if (settings.monitor && (!settings.telegram || !pingURL.test(next.ping || '')))
      fail('Bật Telegram và nhập URL dạng https://hc-ping.com/UUID của riêng bạn.');
    const protectedData = test || !(settings.autoBackup || settings.telegram) ? null : vault(next);
    if (!test && (settings.autoStart || db.options?.autoStart)) startup(settings.autoStart);
    const same = settings.chatId === db.options?.chatId && next.botToken === secrets.botToken;
    if (!same) {
      delete db.postNotices;
      delete db.lastPostNotice;
      delete db.telegramMenu;
      delete db.telegramReceipt;
      delete db.fbHealth;
    }
    buttons.reset();
    unlabelled.clear();
    albums?.reset();
    menuRetry = 0;
    if (settings.telegramPhotos)
      settings.photoSince = (same && db.options?.photoSince) || Math.floor(now() / 1000);
    Object.assign(db, { options: settings, protectedData, remotePaused: false,
      botOffset: same ? db.botOffset || 0 : 0 });
    store.save();
    pairing = null;
    lastPoll = lastReply = nextPing = maintenanceAt = 0;
    pingOK = false;
    connectionError = '';
    secrets = next;
    enabled = true;
    note = '';
    backupRetry = 0;
  }
  if (!test && db.protectedData) {
    try {
      secrets = vault(db.protectedData, true);
      enabled = true;
    } catch (e) {
      note = e.message;
    }
  }
  async function telegram(action, payload, token = secrets.botToken) {
    const multipart = payload instanceof FormData;
    const r = await request('https://api.telegram.org/bot' + token + '/' + action, {
      method: 'POST',
      body: multipart ? payload : JSON.stringify(payload),
      redirect: 'error',
      signal: AbortSignal.timeout(action === 'getFile' ? 30000 : 20000),
      headers: multipart ? {} : { 'Content-Type': 'application/json' },
    });
    const data = await r.json();
    if (action === 'editMessageText' && !data.ok && /message is not modified/i.test(data.description || ''))
      return true;
    if (!r.ok || !data.ok) throw Error('telegram');
    return data.result;
  }
  async function beginPair(input) {
    const token = String(input || secrets.botToken || '').trim();
    if (!tokenPattern.test(token)) fail('Dán token từ BotFather vào ô Token bot riêng.');
    const bot = await telegram('getMe', {}, token).catch(() => null);
    if (!bot?.is_bot || !/^\w+$/.test(bot.username)) fail('Không kết nối được bot. Kiểm tra token và mạng.');
    const code = randomBytes(12).toString('hex');
    pairing = { token, text: '/ghep ' + code, deepLinkText: '/start vd_' + code,
      start: now(), matches: new Set() };
    return { text: pairing.text, bot: bot.username, url: 'https://t.me/' + bot.username + '?start=vd_' + code };
  }
  // Polling can acknowledge a pairing message before the operator clicks
  // “Nhận ID”. Retain only matching IDs for this challenge in memory.
  function rememberPair(p, updates) {
    if (!p || now() - p.start > 300000) return;
    for (const u of updates) {
      const m = u.message;
      if ((m?.text === p.text || m?.text === p.deepLinkText) && !m.forward_origin &&
          ownerMessage(u, String(m.from?.id)) && m.date >= Math.floor(p.start / 1000))
        p.matches.add(String(m.from.id));
    }
  }
  async function finishPair(input) {
    const p = pairing;
    if (!p || now() - p.start > 300000 || (input || secrets.botToken) !== p.token)
      fail('Mã hết hạn hoặc token đã đổi. Hãy tạo mã mới.');
    if (!p.matches.size) {
      const updates = await telegram('getUpdates', { limit: 100, timeout: 0,
        allowed_updates: allowedUpdates }, p.token).catch(() => null);
      if (!Array.isArray(updates)) fail('Không đọc được tin nhắn. Dùng bot riêng chưa nối ứng dụng khác.');
      rememberPair(p, updates);
    }
    if (pairing !== p || now() - p.start > 300000 || p.matches.size !== 1)
      fail('Chưa thấy đúng một tài khoản. Hãy gửi mã vào chat riêng của bot rồi thử lại.');
    pairing = null;
    return [...p.matches][0];
  }
  function report() {
    if (preview) return 'Đang ở phiên hẹn nháp. Tự đăng đã tắt.';
    const day = slots.local(now()).slice(0, 10);
    const rows = db.history.filter(
      (r) => r.mode === 'post' && slots.local(Date.parse(r.date)).startsWith(day)
    );
    const count = (s) => rows.filter((r) => r.status === s).length;
    const lines = [
      'Vũ Đạt • ' + (db.paused ? 'Tạm dừng' : db.inbox?.enabled ||
          db.jobs?.some(j => j.mode === 'post' && j.status === 'queued') ? 'Đã bật lịch' : 'Chưa bật tự đăng'),
      day,
      'Đã đăng ' + count('posted'),
      'Chờ duyệt ' + count('pending'),
        'Dừng trước khi gửi ' + count('stopped'),
        'Đang gửi ' + count('sending'),
        'Chưa rõ kết quả ' + count('uncertain'),
      'Hẹn riêng còn chờ ' + (db.jobs || []).filter((j) => j.mode === 'post' && j.status === 'queued').length,
      'Thư mục ' + (db.inbox?.enabled ? 'đang bật' : 'đang tắt'),
    ];
    if (db.inbox?.enabled) {
      const places = db.groups.filter(g => db.inbox.ids.includes(g.id)).map(g => g.name);
      if (places.length) lines.push('Đã chọn ' + places.join(', ').slice(0, 450));
      if (!db.paused && db.inbox.nextAt)
        lines.push('Lượt ảnh tiếp theo lúc ' + slots.local(db.inbox.nextAt).replace('T', ' ') + ' (giờ Việt Nam)');
    }
    if (db.options?.telegramPhotos) {
      try {
        const used = new Set([...(db.inbox?.used || []), ...reserved(db),
          ...(db.inbox?.hiddenPhotos||[]), ...(db.inbox?.skipPhotos||[])]);
        const next = files(destination(), now(), used).next().value;
        const order = rotation.summary(db.inbox?.daily);
        if (order) lines.push(order);
        if (!next && db.inbox?.daily?.reusePhotos)
          lines.push('♻️ Hết ảnh mới. Lịch ưu tiên ảnh cũ lâu chưa đăng và viết bài mới. Mở 🗂 Ảnh chờ để xem thử.');
        else if (!next) lines.push('Chưa có ảnh mới trong hàng chờ');
        else if (order || db.inbox?.daily?.slotProducts) lines.push('Mở 🗂 Ảnh chờ → Xem ảnh có logo và nội dung để kiểm tra lượt tới.');
        else lines.push('Ảnh chờ tiếp theo · ' + next.name.replace(/-tg-[a-p]{24}/, ''));
      } catch { lines.push('Kiểm tra lại thư mục ảnh trên máy.'); }
    }
    if (runtime()) lines.push('',runtime(),
      'Sao lưu · ' + (db.options?.autoBackup ? db.lastBackup || 'chờ tạo bản đầu' : 'đang tắt'),
      'Theo dõi từ ngoài · ' + (db.options?.monitor ? (pingOK ? 'đã gửi tín hiệu' : 'chưa có tín hiệu') : 'đang tắt'));
    return lines.join('\n');
  }
  function send(text, reply_markup, replyTo) {
    if (enabled && db.options?.telegram)
      return telegram('sendMessage', { chat_id: db.options.chatId, text, reply_markup,
        ...(replyTo ? {reply_parameters:{message_id:replyTo}} : {}),
        link_preview_options: { is_disabled: true } }).then((result) => {
        lastReply = now();
        if (note === 'Gửi Telegram không thành công.') note = '';
        return result;
      }).catch(() => {
        note = 'Gửi Telegram không thành công.';
      });
  }
  const environment = () => ({ db, directory: destination(), now: now(), report, preview });
  const sendCard = data => send(data.text, data.reply_markup);
  let flushing;
  function flushNotices() {
    if (flushing) return flushing;
    if (preview || !enabled || !db.options?.telegram || !db.postNotices?.length ||
        db.postNotices[0].next > now()) return;
    const settings = db.options;
    const queue = db.postNotices;
    flushing = (async () => {
      while (settings === db.options && queue.length && queue[0].next <= now()) {
        const item = queue[0];
        if (item.chatId !== settings.chatId || now()-item.at > 3600000) {
          queue.shift();
          store.save();
          continue;
        }
        const markup = item.final ? { inline_keyboard: [
          ...retryRows(environment()), [btn('📊 Kết quả','results'),btn('📅 Lịch đăng','schedule')],
        ] } : undefined;
        const result = await send(item.text, markup);
        if (settings !== db.options || queue !== db.postNotices) return;
        if (!result) {
          item.next = now() + Math.min(60000, 3000 * 2**item.attempts++);
          store.save();
          return;
        }
        queue.shift();
        db.lastPostNotice = { at: now(), final: item.final, messageId: result.message_id };
        store.save();
      }
    })().catch(() => { note = 'Chưa lưu được xác nhận báo cáo Telegram.'; })
      .finally(() => { flushing = null; });
    return flushing;
  }
  function notifyPost(text, final = false) {
    if (preview || !enabled || !db.options?.telegram) return;
    // Retry only the report. This queue never invokes the posting workflow.
    (db.postNotices ??= []).push({chatId:db.options.chatId, at:now(), next:0,
      attempts:0, text:text.slice(0,4000), final});
    try { store.save(); } catch { note = 'Không lưu được hàng chờ báo cáo.'; }
    return flushNotices();
  }
  function control(cmd) {
    if (preview || !planner || !inbox) return report();
    if (busy()) return 'Đang xử lý. Vui lòng đợi lượt hiện tại kết thúc.';
    if (cmd === '/pause' && !db.paused) {
      planner.setPaused(true);
      db.remotePaused = true;
      store.save();
    }
    if (cmd === '/resume') {
      if (!db.remotePaused || !db.paused || db.delivery || !db.profile)
        return 'Cần kiểm tra và bật lại lịch trực tiếp trên máy.';
      db.remotePaused = false;
      inbox.resume();
      planner.setPaused(false);
    }
    refresh();
    return report();
  }
  const buttons = createButtons({ environment, control, busy, inbox, planner, delivery, directory, store, refresh, telegram, sendCard,
    replied: () => { lastReply = now(); } });

  const download=(fileId,current)=>fetchPhoto({fileId,current,telegram,request,token:secrets.botToken});
  const albums=albumVision && !preview ? createAlbums({db,now,vision:albumVision,download,telegram,send,destination,refresh}) : null;
  // Only the paired owner's confirmation can move an unlabelled photo from
  // classification to the live inbox. Keep a reference in RAM, not the bytes.
  async function askProduct(item,m,current) {
    const id=randomBytes(10).toString('hex');
    let guess,key;
    if(albums) {
      try {
        const photo=await download(item.unlabelled,current);
        if(!current()) return;
        if(photo?.key) {
          key=photo.key;
          guess=(await albumVision([{photo,topic:item.topic,dispatch:item.dispatch}],destination(),db,now())).rows[0];
        }
      } catch { /* Manual labels remain available without the model. */ }
    }
    if(!current()) return;
    if(guess?.blocked) return send(guess.blocked+' · Chưa thêm ảnh.',undefined,m.message_id);
    const entry={fileId:item.unlabelled,key,guess,dispatch:item.dispatch??guess?.dispatch,
      directory:destination(),profile:db.profile,until:now()+300000};
    const page=photoChoices(id,entry);
    const sent=await send(page.text,page.reply_markup,m.message_id);
    if (!current() || !Number.isSafeInteger(sent?.message_id)) return;
    for (const [key,value] of unlabelled) if (value.until<=now()) unlabelled.delete(key);
    if (unlabelled.size>=20) unlabelled.delete(unlabelled.keys().next().value);
    unlabelled.set(id,{...entry,messageId:sent.message_id});
  }
  function photoChoices(id,{guess,dispatch}) {
    const picks=Object.keys(products).map(topic=>btn(products[topic],'tag.'+id+'.'+topic));
    const rows=[];
    if(guess?.topic) rows.push([btn('✅ Nhận · '+products[guess.topic],'tag.'+id+'.'+guess.topic)]);
    rows.push([btn(dispatch?'Bỏ dấu 🚚 Xuất hàng':'🚚 Đánh dấu xuất hàng','tag.'+id+(dispatch?'.ordinary':'.dispatch'))]);
    for(let i=0;i<picks.length;i+=2) rows.push(picks.slice(i,i+2));
    rows.push([btn('Hủy nhận ảnh','tag.'+id+'.cancel')]);
    const prompt=guess?.topic?'📷 Gợi ý · '+products[guess.topic]+(guess.color?' · Cửa màu '+guess.color+' theo quy ước Vũ Đạt.':
      guess.hint?' · Giống mẫu '+products[guess.hint]+' (cần xác nhận).':''):
      '📷 Ảnh này là sản phẩm nào?';
    return {text:prompt+(dispatch?'\n🚚 Ảnh xuất hàng.':'')+'\nChọn trong 5 phút, không cần gửi lại ảnh.',
      reply_markup:{inline_keyboard:rows}};
  }
  async function acceptPhoto(item,current,messageId) {
    let saved;
    const receive=()=>receivePhoto({
      item,telegram,request,token:secrets.botToken,destination,current,
      detectScene:albums && !messageId ? async photo=>{
        try {
          const result=await albumVision([{photo,topic:item.topic}],destination(),db,now());
          return result.rows[0]?.dispatch;
        } catch {return undefined;}
      } : undefined,
      used:()=>[...(db.inbox?.used || []),...reserved(db)],saved:row=>{saved=row;},
    });
    const reply=await receive().catch(async()=>{
      if(current()) return receive().catch(()=>'Chưa nhận được ảnh. Kiểm tra kết nối và thư mục rồi gửi lại.');
    });
    if(!current()) return;
    note=reply;
    const last=saved && !preview && recent(db);
    const keyboard={inline_keyboard:[
      ...(last ? [[quickButton(saved,last)]] : []),
      ...(saved && !preview ? [[bookButton(saved)],[btn('🖼 Xem ảnh gốc',photoLink(saved,false)),
        btn('🏷 Xem ảnh có logo',photoLink(saved,true))]] : []),
      [btn('📷 Gửi ảnh khác','photo'),btn('🗂 Ảnh chờ','queue')],[btn('🏠 Menu chính','home')]]};
    if (messageId) {
      try {
        await telegram('editMessageText',{chat_id:db.options.chatId,message_id:messageId,text:reply,reply_markup:keyboard});
        lastReply=now();
      } catch { if(current()) await send(reply,keyboard); }
    } else await send(reply,keyboard);
    if(current()) refresh();
  }
  async function tagPhoto(q,current) {
    const [,id,topic]=q.data.slice(4).split('.');
    const entry=unlabelled.get(id);
    const valid=entry && entry.messageId===q.message.message_id && entry.until>now() &&
      entry.directory===destination() && entry.profile===db.profile && db.options.telegramPhotos &&
      q.data==='vd1:tag.'+id+'.'+topic &&
      (topic==='cancel'||Object.hasOwn(products,topic)||topic===(entry.dispatch?'ordinary':'dispatch'));
    await telegram('answerCallbackQuery',{callback_query_id:q.id,
      ...(valid?{}:{text:'Nút cũ hoặc ảnh đã xử lý. Nếu cần, gửi ảnh mới.'})});
    if(!valid || !current() || entry.until<=now()) return;
    if(topic==='dispatch'||topic==='ordinary') {
      const changed={...entry,dispatch:topic==='dispatch'};
      await telegram('editMessageText',{chat_id:db.options.chatId,message_id:entry.messageId,...photoChoices(id,changed)});
      if(current() && unlabelled.get(id)===entry) unlabelled.set(id,changed);
      return;
    }
    unlabelled.delete(id);
    if(topic==='cancel') return telegram('editMessageText',{chat_id:db.options.chatId,
      message_id:entry.messageId,text:'Đã hủy, chưa lưu ảnh.'});
    buttons.reset();
    await acceptPhoto({fileId:entry.fileId,topic,key:entry.key,dispatch:entry.dispatch},current,entry.messageId);
  }

  // Install only for the paired private chat. Send the keyboard once per
  // version, even if registering Telegram's secondary command menu fails.
  async function installMenu() {
    if (!enabled || !db.options?.telegram || preview) return false;
    const settings = db.options;
    const current = () => settings === db.options;
    const chat_id = settings.chatId;
    const scope = { type: 'chat', chat_id };
    if (db.telegramMenu?.version !== menuVersion) {
      const upgrade = db.telegramMenu?.version === 1 && directoryOf(db);
      const old=db.telegramMenu?.version;
      const section=(old===12 || old===13) && albums && db.options.telegramPhotos?'photo':
        old>=2 && old<menuVersion?'schedule':upgrade?'targets':'home';
      const ok = await sendCard(screen(section,environment()));
      if (!ok || !current()) return false;
      db.telegramMenu = { version: menuVersion, sentAt: now(), verified: false };
      store.save();
    }
    if (db.telegramMenu.verified) return true;
    await telegram('setMyCommands', { scope, commands });
    if (!current()) return false;
    await telegram('setChatMenuButton', { chat_id, menu_button: { type: 'commands' } });
    if (!current()) return false;
    const list = await telegram('getMyCommands', { scope });
    if (!current()) return false;
    const button = await telegram('getChatMenuButton', { chat_id });
    if (!current() || button?.type !== 'commands' || !Array.isArray(list) ||
        list.length !== commands.length || commands.some((c, i) =>
          c.command !== list[i]?.command || c.description !== list[i]?.description)) return false;
    db.telegramMenu.verified = true;
    store.save();
    return true;
  }
  function maintain() {
    if (!folder || preview || now()<maintenanceAt || busy() || db.delivery) return;
    maintenanceAt=now()+3600000;
    if (db.options?.cleanup===false || (db.cleanup && now()-db.cleanup.at<86400000)) return;
    db.cleanup=cleanup({db,folder,photos:destination(),now:now()});
    store.save();
  }
  function ping() {
    if (preview || !db.options?.monitor || !pingURL.test(secrets.ping || '') || now()<nextPing) return;
    const settings=db.options;
    nextPing=now()+60000;
    // Only a successful owner-bot poll is a sign of life. Never forward any payload.
    request(secrets.ping, { method:'GET',redirect:'error',signal:AbortSignal.timeout(10000) })
      .then(r=>{if(settings===db.options) pingOK=r.ok; return r.body?.cancel();})
      .catch(()=>{if(settings===db.options) pingOK=false;});
  }
  async function tick() {
    void flushNotices();
    try { maintain(); } catch { note='Chưa dọn được tệp tạm. Kiểm tra dung lượng trống.'; }
    if (!enabled || polling) return;
    pollStarted = now();
    polling = true;
    try {
      const day = slots.local(now()).slice(0, 10);
      if (
        !preview && db.options?.autoBackup &&
        !busy() &&
        !db.delivery &&
        db.lastBackup !== day &&
        now() > backupRetry
      ) {
        backupRetry = now() + 3600000;
        try {
          const file=transfer.backup(secrets.backupKey, day);
          if (file) trackBackup(db,file,db.options.keepBackups);
          db.lastBackup = day;
          store.save();
          note = 'Đã sao lưu ngày ' + day;
        } catch {
          note = 'Không sao lưu được. Kiểm tra Downloads và dung lượng ổ đĩa.';
          if (db.options.alerts!==false && db.backupAlert!==day && await send('⚠️ Vũ Đạt · '+note)) {
            db.backupAlert=day;
            store.save();
          }
        }
        refresh();
      }
      if (!db.options?.telegram) return;
      if (pairing && now() - pairing.start > 300000) pairing = null;
      const expected = db.options.chatId;
      const settings = db.options;
      const current = () => db.options === settings && settings.telegram;
      if (!test && !preview && now() >= menuRetry &&
          (db.telegramMenu?.version !== menuVersion || !db.telegramMenu?.verified)) {
        menuRetry = now() + 300000;
        const ready = await installMenu().catch(() => false);
        if (!current()) return;
        if (!ready) note = 'Chưa cập nhật xong menu Telegram. Sẽ thử lại sau.';
        else if (note.startsWith('Chưa cập nhật xong menu Telegram')) note = '';
      }
      const updates = await telegram('getUpdates', {
        offset: db.botOffset || 0,
        limit: 20,
        timeout: test ? 0 : albums?.pending() ? 1 : 5,
        allowed_updates: allowedUpdates,
      });
      if (!current()) return;
      lastPoll = now();
      ping();
      connectionError = '';
      if (pairing?.token === secrets.botToken) rememberPair(pairing, updates);
      const answered = new Set();
      processingUpdates=true;
      const delayed = delayedMenu(updates, expected, now(), db.botOffset || 0);
      for (const u of updates) {
        if (!current()) return;
        if (!Number.isSafeInteger(u.update_id) || u.update_id < (db.botOffset || 0)) continue;
        const acknowledge = () => {
          if (!current()) return;
          db.botOffset = u.update_id + 1;
          store.save();
        };
        if (u.callback_query) {
          const q = u.callback_query;
          acknowledge();
          if (ownCallback(q, expected, secrets.botToken.split(':')[0])) {
            answered.clear();
            try {
              if (q.data.startsWith('vd1:tag.')) await tagPhoto(q,current);
              else if (albums && q.data.startsWith('vd1:batch.')) await albums.handle(q,current);
              else await buttons.handle(q, current);
            }
            catch {
              if (current()) await send('Không xử lý được nút này. Chọn lại từ bàn phím bên dưới.',
                welcome().reply_markup);
            }
          }
          continue;
        }
        const m = u.message;
        // Store only a known action and timestamps, never message bodies or photos.
        async function respond(kind, data) {
          const result = await sendCard(data);
          if (!current()) return false;
          const accepted = !!result && (!result.chat || String(result.chat.id) === expected);
          db.telegramReceipt = { kind, requested: m.date * 1000, checked: now(), accepted };
          if (!accepted) {
            store.save();
            return false;
          }
          return true;
        }
        if (u === delayed) {
          const prior = db.telegramReceipt;
          if (prior?.kind !== 'delayed' || !prior.accepted || now() - prior.checked >= menuLifetime * 1000) {
            const data = welcome();
            data.text = '🟢 Trợ lý đã kết nối lại. Có yêu cầu xem menu đã chờ hơn 30 phút. ' +
              'Bạn bấm lại mục cần xem để lấy thông tin mới nhé.\n\n' +
              'Khi rời máy, chọn Lịch đăng → Chạy nền. Đóng cửa sổ bằng dấu × sẽ tắt bot.';
            if (!await respond('delayed', data)) return;
          }
          acknowledge();
          continue;
        }
        const incoming = settings.telegramPhotos && ownerMessage(u, expected) &&
          !m.forward_origin && m.date >= settings.photoSince && m.date <= now() / 1000 + 60 &&
          (m.photo || m.document);
        if(incoming && albums && m.media_group_id) {
          buttons.takeProduct(m);
          albums.collect(m);
          acknowledge();
          continue;
        }
        const selected = incoming && buttons.takeProduct(m);
        const item = incoming && attachment(m, selected);
        if (item) {
          if (item.unlabelled) await askProduct(item,m,current);
          else if (albums && !selected && item.topic==='door')
            await askProduct({...item,unlabelled:item.fileId},m,current);
          else await acceptPhoto(item,current);
          if (!current()) return;
        }
        const cmd = command(u, expected, now());
        if (cmd && !['/pause','/resume'].includes(cmd)) {
          const kind = ['/start','/menu'].includes(cmd) ? 'home' : cmd.slice(1);
          buttons.reset();
          if (!answered.has(kind) && !await respond(kind, screen(kind, environment()))) return;
          answered.add(kind);
          acknowledge();
          continue;
        }
        acknowledge();
        if (!cmd) {
          if (!preview && ownerMessage(u,expected) && !m.forward_origin && m.text && !m.text.startsWith('/') &&
              Math.abs(now()/1000-m.date)<60 && await buttons.input(m,current)) {
            answered.clear();
            continue;
          }
          if (ownerMessage(u, expected) && !m.forward_origin && m.text && !m.text.startsWith('/') &&
              Math.abs(now()/1000 - m.date) < 60 && !answered.has('home')) {
            await sendCard(welcome());
            answered.add('home');
          }
          continue;
        }
        answered.clear();
        buttons.reset();
        await send(control(cmd), { inline_keyboard: [[btn('📅 Lịch đăng','schedule'),btn('🏠 Menu chính','home')]] });
      }
      if(albums?.pending()) await albums.flush(current);
      return true;
    } catch {
      connectionError = 'Telegram chưa kết nối. Kiểm tra bot riêng và mạng.';
    } finally {
      processingUpdates=false;
      polling = false;
    }
  }
  const hung = () => polling && now()-pollStarted>6*60000;
  return { configure, view, connection, tick, report, send, notifyPost, beginPair, finishPair, installMenu, hung,
    processing:()=>processingUpdates };
}
module.exports = { createServices, command, vault, shell };
