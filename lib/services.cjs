'use strict';
const fs = require('node:fs'),
  path = require('node:path');
const { execFileSync } = require('node:child_process');
const { fail } = require('./store.cjs');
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
        '$app=[Text.Encoding]::UTF8.GetString([Convert]::FromBase64String([Console]::In.ReadToEnd()));$lnk=(New-Object -ComObject WScript.Shell).CreateShortcut($file);$lnk.TargetPath=$app;$lnk.WorkingDirectory=Split-Path -Parent $app;$lnk.Save()',
      Buffer.from(target).toString('base64')
    );
  else shell(cmd + 'if(Test-Path -LiteralPath $file){Remove-Item -LiteralPath $file}', '');
}
function command(update, chatId, now) {
  const m = update.message;
  if (
    !m ||
    !Number.isFinite(m.date) ||
    m.chat?.type !== 'private' ||
    m.from?.is_bot ||
    String(m.chat.id) !== chatId ||
    String(m.from?.id) !== chatId ||
    Math.abs(now / 1000 - m.date) > 60
  )
    return null;
  return ['/status', '/pause', '/resume'].includes(m.text) ? m.text : null;
}
function createServices({
  store,
  transfer,
  planner,
  inbox,
  busy,
  refresh,
  test = false,
  now = Date.now,
  request = fetch,
}) {
  const { db } = store;
  let secrets = {},
    note = '',
    polling = false,
    backupRetry = 0,
    enabled = false;
  const view = () => ({ settings: db.options || {}, note });
  function configure(opts) {
    const settings = {
      autoStart: !!opts.autoStart,
      telegram: !!opts.telegram,
      autoBackup: !!opts.autoBackup,
      chatId: String(opts.chatId || '').trim(),
    };
    const next = {
      botToken: settings.telegram ? opts.botToken || secrets.botToken : '',
      backupKey: settings.autoBackup ? opts.backupKey || secrets.backupKey : '',
    };
    if (
      settings.telegram &&
      (!/^\d{5,18}$/.test(settings.chatId) || !/^\d{5,16}:[\w-]{25,}$/.test(next.botToken || ''))
    )
      fail('Cần token bot hợp lệ và ID Telegram cá nhân.');
    if (
      settings.autoBackup &&
      (!next.backupKey || next.backupKey.length < 8 || next.backupKey.length > 256)
    )
      fail('Mật khẩu bản sao cần từ 8 đến 256 ký tự.');
    const protectedData = test || !(settings.autoBackup || settings.telegram) ? null : vault(next);
    if (!test && (settings.autoStart || db.options?.autoStart)) startup(settings.autoStart);
    Object.assign(db, { options: settings, protectedData, remotePaused: false, botOffset: 0 });
    store.save();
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
  async function telegram(action, payload) {
    const r = await request('https://api.telegram.org/bot' + secrets.botToken + '/' + action, {
      method: 'POST',
      body: JSON.stringify(payload),
      redirect: 'error',
      signal: AbortSignal.timeout(10000),
      headers: { 'Content-Type': 'application/json' },
    });
    const data = await r.json();
    if (!r.ok || !data.ok) throw Error('telegram');
    return data.result;
  }
  function report() {
    const day = slots.local(now()).slice(0, 10);
    const rows = db.history.filter(
      (r) => r.mode === 'post' && slots.local(Date.parse(r.date)).startsWith(day)
    );
    const count = (s) => rows.filter((r) => r.status === s).length;
    return [
      'Lịch ' + (db.paused ? 'tạm dừng' : 'đang bật'),
      day,
      'Đã đăng ' + count('posted'),
      'Chờ duyệt ' + count('pending'),
      'Cần kiểm tra ' + (count('stopped') + count('sending') + count('uncertain')),
      'Hẹn riêng còn chờ ' + db.jobs.filter((j) => j.mode === 'post' && j.status === 'queued').length,
      'Thư mục ' + (db.inbox?.enabled ? 'đang bật' : 'đang tắt'),
    ].join(' · ');
  }
  function send(text) {
    if (enabled && db.options?.telegram)
      return telegram('sendMessage', { chat_id: db.options.chatId, text }).catch(() => {
        note = 'Gửi Telegram không thành công.';
      });
  }
  async function tick() {
    if (!enabled || polling) return;
    polling = true;
    try {
      const day = slots.local(now()).slice(0, 10);
      if (
        db.options?.autoBackup &&
        !busy() &&
        !db.delivery &&
        db.lastBackup !== day &&
        now() > backupRetry
      ) {
        backupRetry = now() + 3600000;
        try {
          transfer.backup(secrets.backupKey, day);
          db.lastBackup = day;
          store.save();
          note = 'Đã sao lưu ngày ' + day;
        } catch {
          note = 'Không sao lưu được. Kiểm tra Downloads và dung lượng ổ đĩa.';
        }
        refresh();
      }
      if (!db.options?.telegram) return;
      const expected = db.options.chatId;
      const updates = await telegram('getUpdates', {
        offset: db.botOffset || 0,
        limit: 20,
        timeout: 0,
        allowed_updates: ['message'],
      });
      for (const u of updates) {
        if (!db.options.telegram || db.options.chatId !== expected) return;
        db.botOffset = u.update_id + 1;
        store.save();
        const cmd = command(u, expected, now());
        if (!cmd) continue;
        if (cmd !== '/status' && busy()) {
          await send('Đang xử lý. Vui lòng đợi lượt hiện tại kết thúc.');
          continue;
        }
        if (cmd === '/pause' && !db.paused) {
          planner.setPaused(true);
          db.remotePaused = true;
          store.save();
        }
        if (cmd === '/resume') {
          if (!db.remotePaused || !db.paused || db.delivery || !db.profile) {
            await send('Cần kiểm tra và bật lại lịch trực tiếp trên máy.');
            continue;
          }
          db.remotePaused = false;
          inbox.resume();
          planner.setPaused(false);
        }
        refresh();
        await send(report());
      }
    } catch {
      note = 'Telegram chưa kết nối. Kiểm tra bot riêng và mạng.';
    } finally {
      polling = false;
    }
  }
  return { configure, view, tick, report, send };
}
module.exports = { createServices, command, vault };
