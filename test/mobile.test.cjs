'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const { createServices } = require('../lib/services.cjs');
const { openStore, prepare, group } = require('../lib/store.cjs');
const { attachment } = require('../lib/telegram-photos.cjs');
const { filename } = require('../lib/recognize.cjs');
const { personalDestination, isProfileHome } = require('../lib/profile.cjs');
const { launch } = require('../app.cjs');
const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'vd-mobile-'));

test('Khung cá nhân không có liên kết phải khớp ID trang, quyền sửa, tên và ảnh đại diện', async t => {
  const { checkAuthor } = require('../lib/guard.cjs');
  const { ctx } = await launch({ test: true, dataDir: tmp() });
  t.after(() => ctx.close());
  const page = await ctx.newPage();
  const url = 'https://www.facebook.com/profile.php?id=12345';
  const avatar = 'https://test.fbcdn.net/test/123_456_789_n.jpg';
  await ctx.route(url, r => r.fulfill({ contentType: 'text/html; charset=utf-8', body:
    '<img width="160" height="160" src="' + avatar + '"><h1>Chủ trang</h1><button>Chỉnh sửa trang cá nhân</button>' +
    '<section role="dialog"><img width="40" height="40" src="' + avatar + '?a"><span>Chủ trang</span>' +
    '<div contenteditable="true"></div></section>' }));
  await page.goto(url);
  const dialog = page.getByRole('dialog');
  await checkAuthor(dialog, '12345', true);
  await assert.rejects(checkAuthor(dialog, '12345'), /duy nhất/);
  await assert.rejects(checkAuthor(dialog, '99999', true), /không còn khớp/);
  await dialog.locator('img').evaluate(e => e.src = e.src.replace('789', '999'));
  await assert.rejects(checkAuthor(dialog, '12345', true), /ảnh đại diện/);
  await dialog.locator('span').evaluate(e => e.innerText = 'Tài khoản khác');
  await assert.rejects(checkAuthor(dialog, '12345', true), /tên ở đầu/);
  await page.locator('button').evaluate(e => e.remove());
  await assert.rejects(checkAuthor(dialog, '12345', true), /quyền chỉnh sửa/);
});

test('Một lần từ ảnh xem trước • đúng nick, đúng bài, khóa ảnh và giữ lịch tắt',
  { timeout: 60000 }, async (t) => {
    const dir = tmp();
    const { panel, ctx, store, inbox } = await launch({ test: true, dataDir: dir });
    t.after(() => ctx.close());
    const visit = [];
    await ctx.route('https://www.facebook.com/**', async r => {
      visit.push(r.request().url());
      await r.fulfill({ contentType: 'text/html; charset=utf-8', body:
        '<button onclick="document.querySelector(\'section\').hidden=false">Bạn đang nghĩ gì?</button>' +
        '<section role="dialog" hidden><a href="/vd.owner/">Chủ tài khoản</a><button>Bạn bè</button>' +
        '<div role="textbox" contenteditable="true"></div><input type="file" accept="image/*">' +
        '<button id="post">Đăng</button></section><div role="status"></div>' +
        '<script>window.clicks=0;document.querySelector("input").onchange=e=>{const i=new Image(120,120);' +
        'i.src=URL.createObjectURL(e.target.files[0]);document.querySelector("section").append(i)};' +
        'document.querySelector("#post").onclick=()=>{window.clicks++;document.querySelector("section").hidden=true;' +
        'document.querySelector("[role=status]").innerText="Bài viết đã được đăng"}</script>' });
    });
    await panel.waitForSelector('.product');
    const call = (m,d) => panel.evaluate(([m,d]) => window.desktop(m,d), [m,d]);
    await call('profile', 'vd.owner');
    const opts = inbox.view();
    const file = path.join(opts.path, 'Cua.png');
    const png = await panel.evaluate(() => {
      const c = document.createElement('canvas');
      c.width = 600; c.height = 420;
      c.getContext('2d').fillRect(0, 0, 600, 420);
      return c.toDataURL().split(',')[1];
    });
    fs.writeFileSync(file, Buffer.from(png, 'base64'));
    await panel.waitForTimeout(5200);
    const { value: first } = await call('inboxPreview', opts);
    assert.ok(first?.once, first?.empty);
    await call('profile', 'vd.other');
    assert.ok((await call('profileOnce', { id: first.once, confirm: true })).error);
    assert.deepEqual(visit, []);
    await call('profile', 'vd.owner');
    await panel.reload();
    await panel.click('[data-page=inbox]');
    await panel.click('#ibPreview');
    await panel.waitForSelector('#ibProfileOnce', {timeout: 5000});
    const text = await panel.innerText('.ibText');
    await panel.click('#ibProfileOnce');
    await panel.keyboard.press('Escape');
    assert.deepEqual(visit, []);
    await panel.click('#ibProfileOnce');
    await panel.click('#ibApproveOnce');
    await panel.waitForFunction(() => state.outcome && !state.running);
    const row = store.db.history[0];
    assert.equal(row?.status, 'posted', row?.note);
    assert.equal(row.caption, text);
    assert.match(row.note, /Bạn bè/);
    assert.equal(await ctx.pages().at(-1).evaluate(() => window.clicks), 1);
    assert.equal(inbox.view().enabled, false);
    assert.equal(store.db.inbox.used.length, 1);
    assert.ok((await call('inboxPreview', opts)).value.empty);
    assert.ok((await call('profileOnce', { id: first.once, confirm: true })).error);
    assert.deepEqual(visit, ['https://www.facebook.com/vd.owner/']);
    assert.deepEqual(store.db.groups, []);
    assert.deepEqual(store.db.jobs, []);
  });

test('Đang ghép vẫn xử lý /status chậm, thử gửi lại, bỏ lệnh điều khiển cũ và nhớ ID', async () => {
  const now = Date.now(), store = openStore(tmp()), sent = [];
  const update = (update_id, text, age = 0) => ({ update_id, message: {
    text, date: Math.floor(now / 1000) - age, from: { id: 555555 }, chat: { type: 'private', id: 555555 },
  } });
  let updates = [], failOnce = true;
  const svc = createServices({
    test: true, store, now: () => now, busy: () => false, refresh() {},
    request: async (url, opts) => {
      const ok = result => ({ ok: true, json: async () => ({ ok: true, result }) });
      if (url.endsWith('getMe')) return ok({ username: 'vu_dat_test_bot', is_bot: true });
      if (url.endsWith('getUpdates')) return ok(updates);
      if (failOnce) { failOnce = false; throw Error('timeout'); }
      sent.push(JSON.parse(opts.body).text);
      return ok(true);
    },
  });
  svc.configure({ telegram: true, botToken: '123456:' + 'x'.repeat(35), chatId: '555555' });
  const pair = await svc.beginPair('');
  updates = [update(0, '/photo', 5000), update(1, '/help', 180), update(2, '/status', 120), update(3, '/status', 75),
    update(4, '/pause', 100), update(5, pair.text)];
  await svc.tick();
  assert.equal(store.db.botOffset, 1);
  assert.equal(svc.connection().receipt.accepted, false);
  await svc.tick();
  assert.equal(sent.length, 2);
  assert.match(sent[1], /Chưa bật tự đăng/);
  assert.ok(!store.db.paused);
  assert.equal(store.db.botOffset, 6);
  assert.equal(svc.connection().lastReply, now);
  assert.equal(svc.connection().receipt.kind, 'status');
  assert.equal(svc.connection().receipt.accepted, true);
  store.db.history = ['stopped', 'stopped', 'posted'].map(status => ({
    mode: 'post', status, date: new Date(now).toISOString(),
  }));
  assert.match(svc.report(), /Đã đăng 1/);
  assert.match(svc.report(), /Dừng trước khi gửi 2/);
  assert.match(svc.report(), /Chưa rõ kết quả 0/);
  updates = [];
  assert.equal(await svc.finishPair(''), '555555');
});

test('Lối tắt ghép Telegram mở ô token trống và không tự bật bot', async (t) => {
  const { panel, ctx, store } = await launch({ dataDir: tmp(), test: true, openTelegram: true });
  t.after(() => ctx.close());
  await panel.waitForSelector('#telegramSetup[open] #botToken:focus', { timeout: 8000 });
  assert.equal(await panel.getAttribute('#botToken', 'type'), 'password');
  assert.equal(await panel.inputValue('#botToken'), '');
  assert.equal(await panel.isChecked('#telegram'), false);
  assert.ok(!store.db.options?.telegram);
  assert.equal(ctx.pages().length, 1);
});

test('Telegram → thư mục → hẹn nháp trang cá nhân, một ảnh có logo, không gửi',
  { timeout: 60000 }, async (t) => {
    const dataDir = tmp();
    fs.writeFileSync(path.join(dataDir, 'data.json'), JSON.stringify({
      profile: 'vd.owner', history: [], groups: [], jobs: [],
    }));
    const { panel, ctx, store } = await launch({ dataDir, test: true, folderDraft: {} });
    t.after(() => ctx.close());
    const seen = [];
    await ctx.route('https://www.facebook.com/**', async (r) => {
      seen.push(r.request().url());
      await r.fulfill({ contentType: 'text/html; charset=utf-8', body:
        '<button onclick="document.querySelector(\'section\').hidden=false">Bạn đang nghĩ gì?</button>' +
        '<section role="dialog" hidden><a href="/vd.owner">Vũ Đạt</a><div contenteditable="true" role="textbox"></div>' +
        '<input type="file" accept="image/*"><button id="post" onclick="window.sent=true">Đăng</button></section>' +
        '<script>window.sent=false; document.querySelector("input").onchange=e=>{const i=new Image(125,125);' +
        'i.src=URL.createObjectURL(e.target.files[0]);document.querySelector("section").append(i)}</script>' });
    });
    const bytes = Buffer.from(await panel.evaluate(() => {
      const c = document.createElement('canvas');
      c.width = 640; c.height = 460;
      const g = c.getContext('2d');
      g.fillStyle = '#677b88'; g.fillRect(0, 0, c.width, c.height);
      return c.toDataURL('image/jpeg').split(',')[1];
    }), 'base64');
    const messages = [];
    const service = createServices({
      store, test: true, preview: true, defaultPath: path.join(dataDir, 'Anh-cho-dang'),
      refresh() {}, busy: () => false,
      request: async (url, opts) => {
        const ret = result => ({ ok: true, json: async () => ({ ok: true, result }) });
        if (url.endsWith('/getUpdates')) return ret([{ update_id: 77, message: {
          from: { id: 555555 }, chat: { id: 555555, type: 'private' }, date: Math.floor(Date.now()/1000),
          caption: 'Cua-430', photo: [{ file_id: 'test-photo' }],
        } }]);
        if (url.endsWith('/getFile')) return ret({ file_path: 'photos/test.jpg' });
        if (url.endsWith('/sendMessage')) {
          messages.push(JSON.parse(opts.body).text);
          return ret(true);
        }
        return new Response(bytes);
      },
    });
    service.configure({ telegram: true, telegramPhotos: true, chatId: '555555', botToken: '112233:' + 'x'.repeat(35) });
    await service.tick();
    assert.match(messages[0], /Đã nhận.*430/);
    assert.deepEqual(seen, []);
    await panel.check('#own');
    await panel.evaluate(() => {
      const then = new Date(Date.now() + 7500);
      document.querySelector('#when').value =
        new Date(+then - then.getTimezoneOffset()*60000).toISOString().slice(0,19);
    });
    await panel.click('#start');
    await panel.waitForFunction(() => ['draft', 'stopped'].includes(document.body.dataset.status));
    const row = store.db.history[0];
    assert.equal(row?.status, 'draft', await panel.innerText('#status'));
    assert.match(row.caption, /inox 430/i);
    assert.match(row.filename, /^Cua-430-tg-[a-p]+\.jpg$/);
    assert.deepEqual(seen, ['https://www.facebook.com/vd.owner/']);
    const fb = ctx.pages().at(-1);
    const sent = await fb.evaluate(async () => {
      const files = document.querySelector('input').files;
      const contents = new TextDecoder().decode(await files[0].arrayBuffer());
      return [files.length, contents.split('VuDatAgentLogoV1').length - 1, window.sent];
    });
    assert.deepEqual(sent, [1, 1, false]);
    assert.equal(await fb.isEnabled('#post'), true);
  });

test('Nhận ảnh Telegram riêng, mã ghép có hạn, bỏ tin cũ, tệp trùng và sai nguồn', async () => {
  const dir = tmp(), store = openStore(dir), chatId = '123456';
  const token = '112233:' + 'x'.repeat(35);
  const bytes = fs.readFileSync(path.resolve(__dirname, '../ui/img/cua-kho-lanh-vu-dat.webp'));
  let now = Date.now(), updates = [], downloads = 0, lookups = 0;
  const replies = [];
  const msg = (update_id, extra) => ({ update_id, message: {
    chat: { id: 123456, type: 'private' }, from: { id: 123456 }, date: Math.floor(now / 1000), ...extra,
  } });
  const service = createServices({
    store, defaultPath: dir, test: true, now: () => now, busy: () => false, refresh() {},
    async request(address, opts) {
      const method = address.split('/').pop();
      const result = (r) => ({ ok: true, json: async () => ({ ok: true, result: r }) });
      if (method === 'getMe') return result({ is_bot: true, username: 'vd_test_bot' });
      if (method === 'getUpdates') return result(updates);
      if (method === 'sendMessage') {
        replies.push(JSON.parse(opts.body));
        return result(true);
      }
      if (method === 'getFile') {
        if (++lookups === 1) throw new Error('timeout');
        return result({ file_path: 'photos/file_1.webp', file_size: bytes.length });
      }
      assert.equal(opts.redirect, 'error');
      assert.equal(method, 'file_1.webp');
      downloads++;
      return new Response(bytes);
    },
  });
  const expired = await service.beginPair(token);
  now += 301000;
  updates = [msg(1, { text: expired.text })];
  await assert.rejects(service.finishPair(token), /hết hạn/);
  const valid = await service.beginPair(token);
  updates = [msg(2, { text: valid.text, chat: { id: 123456, type: 'group' } })];
  await assert.rejects(service.finishPair(token), /Chưa thấy/);
  updates.push(msg(3, { text: valid.text }));
  assert.equal(await service.finishPair(token), chatId);
  const direct = await service.beginPair(token);
  const link = new URL(direct.url);
  assert.equal(link.origin + link.pathname, 'https://t.me/vd_test_bot');
  assert.ok(!direct.url.includes(token));
  const start = '/start ' + link.searchParams.get('start');
  updates = [msg(3, { text: start, forward_origin: { type: 'user' } })];
  await assert.rejects(service.finishPair(token), /Chưa thấy/);
  updates = [msg(3, { text: start })];
  assert.equal(await service.finishPair(token), chatId);
  await assert.rejects(service.finishPair(token), /hết hạn/);
  service.configure({ telegram: true, telegramPhotos: true, chatId, botToken: token });
  const image = { caption: 'Cửa 304', photo: [{ file_id: 'small' }, { file_id: 'large' }] };
  updates = [
    msg(4, { ...image, from: { id: 678901 } }),
    msg(5, { ...image, chat: { id: 123456, type: 'group' } }),
    msg(6, { ...image, date: Math.floor(now / 1000) - 3600 }),
    msg(7, { ...image, caption: '' }),
    msg(8, { ...image, caption: 'Cua-304-430' }),
    msg(9, image),
  ];
  await service.tick();
  await service.tick();
  assert.equal(downloads, 1);
  assert.equal(lookups, 2);
  assert.equal(replies.length, 3);
  assert.match(replies.at(-1).text, /Đã nhận/);
  assert.ok(replies.every((r) => r.chat_id === chatId));
  const files = () => fs.readdirSync(dir).filter((n) => n.endsWith('.webp'));
  assert.equal(files().length, 1);
  assert.equal(filename(files()[0]), 'door304');
  assert.deepEqual(fs.readFileSync(path.join(dir, files()[0])), bytes);
  updates = [msg(10, { document: { file_id: 'doc', file_name: '../../Cua-304.webp' } })];
  await service.tick();
  assert.equal(files().length, 1);
  assert.match(replies.at(-1).text, /trùng/);
  assert.ok(attachment({ caption: 'Cua-430', document: { file_name: 'Cua-304.jpg', file_id: 'doc' } }).error);
  assert.ok(attachment({ ...image, photo: [{ file_id: 'x', file_size: 21000000 }] }).error);
  assert.equal(store.db.history.length, 0);
  assert.ok(!JSON.stringify([store.db, service.view(), replies]).includes(token));
});

test('Trang cá nhân không bị nhầm với nhóm, bài riêng lẻ hay nick khác', () => {
  const g = personalDestination('https://web.facebook.com/profile.php?id=100123');
  assert.equal(g.id, 'profile:100123');
  assert.ok(isProfileHome('https://web.facebook.com/profile.php?id=100123', g));
  assert.ok(!isProfileHome('https://www.facebook.com/profile.php?id=100124', g));
  assert.ok(!isProfileHome('https://www.facebook.com/groups/a/user/100123/', g));
  assert.ok(!isProfileHome('https://www.facebook.com/profile.php?id=100123&story_fbid=111', g));
  assert.ok(!isProfileHome('https://example.net/profile.php?id=100123', g));
  assert.throws(() => group(g.url));
  const data = { product: 'panel', ids: [g.id], text: 'x', extra: [] };
  assert.throws(() => prepare(data, [{ ...g, url: 'https://www.facebook.com/other/' }]));
});

test('Chrome ngoại tuyến • chọn trang cá nhân, nháp, đăng mô phỏng và dừng khi sai nick',
  { timeout: 60000 }, async (t) => {
    const { panel: p, ctx, store } = await launch({ test: true, dataDir: tmp() });
    t.after(() => ctx.close());
    let author = 'vd.owner';
    const errors = [];
    p.on('pageerror', e => errors.push(e.message));
    await ctx.route('https://www.facebook.com/vd.owner/', r => r.fulfill({
      contentType: 'text/html; charset=utf-8', body:
        '<button onclick="document.querySelector(\'section\').hidden=false">Bạn đang nghĩ gì thế?</button>' +
        '<section role="dialog" hidden><a href="/' + author + '/">Chủ tài khoản</a>' +
        '<div role="textbox" contenteditable="true"></div><button id="post">Đăng</button></section>' +
        '<div role="status"></div><script>document.querySelector("#post").onclick=()=>{' +
        'document.querySelector("section").hidden=true;document.querySelector("[role=status]").innerText="Bài viết đã được đăng"}</script>',
    }));
    await p.waitForSelector('.product');
    await p.click('[data-page=plans]');
    await p.fill('#profileKey', 'https://web.facebook.com/vd.owner/');
    await p.click('#saveProfile');
    await p.waitForFunction(() => state.profile === 'vd.owner');
    assert.equal(store.db.groups.length, 0);
    await p.click('[data-page=groups]');
    await p.click('#addProfile');
    await p.waitForFunction(() => state.groups.length === 1);
    await p.click('[data-page=compose]');
    assert.equal(await p.locator('#picks input:checked').count(), 0);
    await p.click('[data-page=inbox]');
    assert.equal(await p.locator('#ibGroups input[value="profile:vd.owner"]').count(), 1);
    const run = (mode, text) => p.evaluate(([mode, text]) => window.desktop('run', {
      mode, product: 'panel', ids: ['profile:vd.owner'], text, extra: [], confirm: true,
    }), [mode, text]);
    await run('draft', 'Nháp cá nhân');
    assert.equal(store.db.history[0]?.status, 'draft', store.db.history[0]?.note);
    assert.ok(await ctx.pages().at(-1).isVisible('#post'));
    await run('post', 'Đăng mô phỏng');
    assert.equal(store.db.history[0]?.status, 'posted', store.db.history[0]?.note);
    author = 'vd.another';
    await run('draft', 'Sai tài khoản');
    assert.equal(store.db.history[0]?.status, 'stopped');
    assert.equal(await ctx.pages().at(-1).innerText('[role=textbox]'), '');
    assert.deepEqual(errors, []);
  });
