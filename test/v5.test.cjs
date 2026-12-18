'use strict';
const test = require('node:test'),
  assert = require('node:assert/strict');
const fs = require('node:fs'),
  os = require('node:os'),
  path = require('node:path');
const { openStore, parseGroups, prepare } = require('../lib/store.cjs');
const { classify } = require('../lib/recognize.cjs');
const { writingOptions, matchProduct, composeTexts } = require('../lib/copy.cjs');
const { createDelivery } = require('../lib/delivery.cjs');
const { createPlanner } = require('../lib/planner.cjs');
const { createTransfer } = require('../lib/transfer.cjs');
const { command, createServices, vault } = require('../lib/services.cjs');
const { operate } = require('../lib/browser.cjs');
const { launch } = require('../app.cjs');
const { profileKey } = require('../lib/guard.cjs');
const folder = () => fs.mkdtempSync(path.join(os.tmpdir(), 'v5-check-'));
function fixture() {
  const dir = folder(),
    store = openStore(dir);
  const groups = parseGroups(
    'A | facebook.com/groups/a\nB | facebook.com/groups/b\nC | facebook.com/groups/c'
  );
  Object.assign(store.db, { profile: 'demo.author', groups, jobs: [] });
  const data = {
    mode: 'post',
    confirm: true,
    ids: ['a', 'b', 'c'],
    product: 'panel',
    text: 'Bài gốc',
    usePhoto: true,
    extra: [],
    variants: { b: 'Bài nhóm B' },
  };
  return { store, dir, groups, data };
}
test(
  'Khung soạn có ảnh cũ, sai nick, nick không rõ hoặc ảnh bị đổi đều dừng trước nút gửi',
  { timeout: 30000 },
  async (t) => {
    const { ctx } = await launch({ test: true, dataDir: folder() });
    t.after(() => ctx.close());
    const { groups, data } = fixture();
    const pic =
      'data:image/webp;base64,' +
      fs.readFileSync(path.resolve(__dirname, '../ui/img/cua-kho-lanh-vu-dat.webp')).toString('base64');
    assert.equal(profileKey('https://www.facebook.com/profile.php?id=123456'), '123456');
    assert.equal(profileKey('https://other.example/demo.author'), '');
    assert.equal(profileKey('https://www.facebook.com/groups/a/user/123456/'), '123456');
    for (const scenario of ['old', 'wrong', 'absent', 'changed', 'extra', 'avatar']) {
      const page = await ctx.newPage();
      const old = '<img width=96 height=96 src="' + pic + '">';
      const avatar =
        '<a href="/demo.author"><img alt="Profile picture" width=64 height=64 src="' + pic + '"></a>';
      const author =
        scenario === 'absent'
          ? ''
          : scenario === 'avatar'
            ? avatar
            : '<a href="/' + (scenario === 'wrong' ? 'someone.else' : 'demo.author') + '">Demo</a>';
      const html =
        '<!doctype html><meta charset=utf-8><button onclick="document.querySelector(\'article\').hidden=false">Write something...</button><article role="dialog" hidden>' +
        author +
        '<div role="textbox" contenteditable=true></div><div id="media">' +
        (scenario === 'old' ? old : '') +
        '</div><input type=file accept="image/*"><button id="post">Post</button></article><div role=status></div>' +
        '<script>document.querySelector("input").onchange=e=>{let img=new Image(96,96);img.src=URL.createObjectURL(e.target.files[0]);document.querySelector("#media").append(img);' +
        (scenario === 'changed' ? 'setTimeout(()=>img.src="' + pic + '",400);' : '') +
        (scenario === 'extra' ? 'document.querySelector("#media").append(img.cloneNode());' : '') +
        '};document.querySelector("#post").onclick=()=>{window.clicked=true;document.querySelector("article").hidden=true;document.querySelector("[role=status]").innerText="Your post was published"}</script>';
      await page.route('**/*', (r) =>
        r.request().url() === groups[0].url
          ? r.fulfill({ contentType: 'text/html; charset=utf-8', body: html })
          : r.abort()
      );
      const result = operate({
        page,
        g: groups[0],
        post: { ...prepare(data, groups), profile: 'demo.author' },
        mode: 'post',
        stop() {},
        event() {},
        mark() {},
      });
      if (scenario === 'avatar') assert.equal((await result)[0], 'posted');
      else await assert.rejects(result, /đã có ảnh|Tài khoản|tài khoản|Ảnh đã thay đổi|ảnh thừa/);
      assert.equal(await page.evaluate(() => !!window.clicked), scenario === 'avatar');
      await page.close();
    }
  }
);
test('Phân biệt vật liệu, thêm thông tin xưởng, mẫu riêng và nội dung theo nhóm', async () => {
  const { store } = fixture();
  const opts = {
    topic: 'auto',
    contact: '0123456789',
    ids: ['a', 'b'],
    ...writingOptions(
      {
        tones: { a: 'trade', b: 'short' },
        facts: 'Tư vấn từ thứ hai.',
        products: 'quatlanh | Quạt lạnh | Gửi xưởng thông số quạt.',
      },
      ['a', 'b']
    ),
  };
  const file = { key: 'a'.repeat(64), name: 'Panel.jpg' };
  for (const name of ['Panel-PU.jpg', 'PANEL_PIR_2.png', 'Cua-304-430.jpg'])
    assert.ok((await classify({ ...file, name }, 'auto')).skip);
  assert.equal((await classify({ ...file, name: 'Panel-EPS.jpg' }, 'auto')).topic, 'panel');
  assert.equal((await classify(file, 'auto')).topic, 'sheet');
  const { variants } = await composeTexts(opts, file, 'sheet', store.db);
  assert.notEqual(variants.a, variants.b);
  assert.match(variants.a, /Tư vấn từ thứ hai/);
  assert.doesNotMatch(variants.a, /EPS|PIR|\bPU\b/);
  assert.equal(matchProduct(opts, { ...file, name: 'quatlanh-2.jpg' }).title, 'Quạt lạnh');
  await assert.rejects(
    composeTexts(
      { ...opts, model: 'local' },
      file,
      'sheet',
      store.db,
      null,
      async () => variants.a + ' bảo hành'
    ),
    /đổi dữ kiện/
  );
});
test('Khởi động lại khi đang gửi, xác minh kết quả rồi tiếp tục đúng nhóm còn thiếu', () => {
  const { store, dir, groups, data } = fixture(),
    post = prepare(data, groups);
  const a = createDelivery(store, dir);
  post.batchId = a.begin(data, post);
  store.history(groups[0], post, 'posted', 'ok', 'post');
  const change = store.history(groups[1], post, 'sending', 'waiting', 'post');
  const b = openStore(dir),
    resumed = createDelivery(b, dir);
  assert.ok(b.db.paused);
  assert.ok(resumed.status().blocked);
  assert.throws(() => resumed.resume(post.batchId));
  change('cleared', 'no post');
  const c = openStore(dir),
    next = createDelivery(c, dir);
  const retry = next.resume(post.batchId);
  assert.deepEqual(retry.ids, ['b', 'c']);
  assert.equal(retry.variants.b, 'Bài nhóm B');
  c.history(groups[1], post, 'pending', 'pending', 'post');
  c.history(groups[2], post, 'stopped', 'blocked', 'post');
  assert.deepEqual(next.resume(post.batchId).ids, ['c']);
  c.history(groups[2], post, 'posted', 'ok', 'post');
  next.finish();
  assert.equal(next.status(), null);
});
test('Lịch riêng bị gián đoạn giữ lại bài tương lai và tạm dừng mọi lịch', () => {
  const { store, dir, data } = fixture(),
    now = Date.now();
  const p = createPlanner({ store, folder: dir });
  const first = p.schedule({ ...data, at: now + 300000 }),
    second = p.schedule({ ...data, text: 'Bài khác', at: now + 500000 });
  first.status = 'working';
  store.save();
  createPlanner({ store, folder: dir });
  assert.equal(first.status, 'stopped');
  assert.equal(second.status, 'queued');
  assert.ok(store.db.paused);
});
test('Bot chỉ nhận lệnh mới từ đúng chat riêng. Sao lưu mã hóa và khôi phục không ảnh hưởng lịch nguồn', async () => {
  const { store, dir, data } = fixture(),
    now = Date.now();
  const planner = createPlanner({ store, folder: dir });
  planner.schedule({ ...data, at: now + 300000 });
  const transfer = createTransfer({ store, folder: dir, planner, downloads: dir });
  const make = (id, text, kind = 'private', owner = 123456) => ({
    update_id: id,
    message: {
      chat: { id: 123456, type: kind },
      date: Math.floor(now / 1000),
      text,
      from: { id: owner },
    },
  });
  assert.equal(command(make(1, '/resume', 'group'), '123456', now), null);
  assert.equal(command(make(1, '/resume', 'private', 42), '123456', now), null);
  assert.equal(command(make(1, '/resume'), '123456', now + 62000), null);
  let updates = [],
    sent = [];
  const service = createServices({
    store,
    transfer,
    planner,
    inbox: { resume() {} },
    refresh() {},
    busy: () => false,
    test: true,
    now: () => now,
    request: async (url, o) => {
      const poll = url.endsWith('/getUpdates');
      if (!poll) sent.push(JSON.parse(o.body).text);
      return { ok: true, json: async () => ({ ok: true, result: poll ? updates : true }) };
    },
  });
  service.configure({
    autoBackup: true,
    backupKey: 'example pass',
    telegram: true,
    botToken: '123456:' + 'x'.repeat(33),
    chatId: '123456',
  });
  await service.tick();
  assert.equal(!!store.db.paused, false);
  const out = path.join(dir, 'VuDat-Backups');
  const bytes = fs.readFileSync(path.join(out, fs.readdirSync(out)[0]));
  assert.ok(!bytes.includes(Buffer.from(data.text)));
  const b = fixture();
  const restore = createTransfer({
    store: b.store,
    planner: createPlanner({ store: b.store, folder: b.dir }),
    folder: b.dir,
    downloads: b.dir,
  });
  assert.equal(restore.restore({ pass: 'example pass', b64: bytes.toString('base64') }).count, 1);
  updates = [make(2, '/pause')];
  await service.tick();
  assert.equal(store.db.paused, true);
  updates = [make(3, '/resume')];
  await service.tick();
  assert.equal(store.db.paused, false);
  planner.setPaused(true);
  updates = [make(4, '/resume')];
  await service.tick();
  assert.equal(store.db.paused, true);
  assert.equal(sent.length, 3);
  assert.equal(fs.readdirSync(out).length, 1);
  assert.ok(!JSON.stringify(store.db).includes('example pass'));
});
test('Bí mật cục bộ được Windows bảo vệ', { skip: process.platform !== 'win32' }, () => {
  const s = { example: 'offline test only' };
  const encrypted = vault(s);
  assert.ok(!encrypted.includes(s.example));
  assert.deepEqual(vault(encrypted, true), s);
});
