'use strict';
const test = require('node:test'),
  assert = require('node:assert/strict');
const fs = require('node:fs'),
  os = require('node:os'),
  path = require('node:path');
const { launch } = require('../app.cjs');
const { createInbox, portable, files } = require('../lib/inbox.cjs');
const { openStore, parseGroups, hash } = require('../lib/store.cjs');
const { classify, filename } = require('../lib/recognize.cjs');
const slots = require('../ui/slots.js');
const dir = () => fs.mkdtempSync(path.join(os.tmpdir(), 'VD-inbox-'));
const groups =
  'Kho lạnh | facebook.com/groups/a\nĐiện lạnh | facebook.com/groups/b\nKhác | facebook.com/groups/c';
const spec = { days: [0, 1, 2, 3, 4, 5, 6], times: ['08:00', '14:00'] };
const pic = fs.readFileSync(path.resolve(__dirname, '../ui/img/cua-kho-lanh-vu-dat.webp'));
test('Tên ảnh có dấu, viết liền, số thứ tự và hai mác mâu thuẫn', async () => {
  for (const [name, topic] of [
    ['Cua-304.jpg', 'door304'],
    ['CỬA KHO LẠNH INOX 430_2.jpg', 'door430'],
    ['CuaInox304.png', 'door304'],
    ['Cua430.jpg', 'door430'],
    ['Nep-U-V.jpg', 'trim'],
    ['Tấm Panel - 01.jpg', 'sheet'],
    ['phu_kien_cua-2.jpeg', 'parts'],
    ['IMG_304.jpeg', undefined],
    ['Cua 304 430.JPG', 'conflict'],
  ])
    assert.equal(filename(name), topic, name);
  assert.ok((await classify({ key: hash(pic), name: 'Cua-430.jpg' }, 'auto')).skip);
  assert.ok((await classify({ key: 'x', name: 'Cua-304-430.png' }, 'auto')).skip);
  assert.equal((await classify({ key: hash(pic), name: 'Cua-304.jpg' }, 'auto')).topic, 'door304');
});
function example() {
  const dataDir = dir(),
    inPath = path.join(dataDir, 'Anh');
  fs.mkdirSync(inPath);
  const store = openStore(dataDir),
    db = store.db;
  Object.assign(db, { groups: parseGroups(groups), calendar: spec, jobs: [] });
  const incoming = path.join(inPath, 'Cua-304.webp');
  fs.writeFileSync(incoming, pic);
  const time = { ms: slots.parse('2040-04-22T07:40') };
  const input = {
    calendar: spec,
    ids: ['a', 'b'],
    path: inPath,
    topic: 'auto',
    contact: '0363 003 507',
    enabled: true,
    confirm: true,
  };
  const sent = [];
  const options = {
    store,
    defaultPath: inPath,
    render: async (file) => ({
      url: 'data:image/webp;base64,' + file.buffer.toString('base64'),
      topic: 'door304',
    }),
    busy: () => false,
    notify: () => {},
    run: async (data) => {
      sent.push(data);
      return { outcome: { kind: 'ok', text: 'ok' } };
    },
    now: () => time.ms,
  };
  return { options, db, sent, input, time, incoming };
}
test('Chỉ chạy sau khi bật, không dùng ảnh mới chép, bản sao, giờ cũ, lịch bị dừng hoặc phút đã hẹn', async () => {
  const { options, db, sent, input, time, incoming } = example();
  const box = createInbox(options);
  await box.tick();
  assert.equal(sent.length, 0);
  assert.equal([...files(input.path, fs.statSync(incoming).birthtimeMs + 100, new Set())].length, 0);
  assert.throws(() => box.configure({ ...input, confirm: false }), /xác nhận/);
  assert.throws(() => box.configure({ ...input, ids: [] }), /nhóm/);
  assert.throws(() => box.configure({ ...input, calendar: { ...spec, times: ['20:00'] } }), /khung giờ/);
  box.configure(input);
  const preview = await box.preview(input);
  assert.match(preview.text, /inox 304/);
  assert.equal(db.inbox.used.length, 0);
  db.jobs.push({ mode: 'post', status: 'done', at: db.inbox.nextAt + 9000 });
  time.ms = db.inbox.nextAt;
  await box.tick();
  assert.equal(sent.length, 0);
  time.ms = db.inbox.nextAt + 122000;
  await box.tick();
  assert.equal(sent.length, 0);
  time.ms = db.inbox.nextAt;
  db.paused = true;
  await box.tick();
  assert.equal(sent.length, 0);
  box.resume();
  db.paused = false;
  await box.tick();
  assert.equal(sent.length, 0);
  time.ms = db.inbox.nextAt;
  await Promise.all([box.tick(), box.tick()]);
  assert.equal(sent.length, 1);
  assert.equal(sent[0].text, preview.text);
  fs.copyFileSync(incoming, path.join(input.path, 'doi-ten.webp'));
  time.ms = db.inbox.nextAt;
  await box.tick();
  assert.equal(sent.length, 1);
  assert.match(db.inbox.last, /Chưa có ảnh/);
  assert.equal(fs.readFileSync(incoming).equals(pic), true);
  const moved = portable(db.inbox, db.groups);
  assert.equal(moved.enabled, false);
  assert.equal(moved.path, undefined);
  assert.deepEqual(moved.used, [hash(pic)]);
});
test('Không đăng bù khi khởi động lại, dừng sau kết quả không rõ và không gửi lại khi mất điện', async () => {
  const { options, db, time, input } = example();
  const box = createInbox({
    ...options,
    run: async () => ({ outcome: { kind: 'warn', text: 'Chưa rõ kết quả.' } }),
  });
  box.configure(input);
  time.ms = db.inbox.nextAt;
  createInbox(options);
  assert.ok(db.inbox.nextAt > time.ms);
  time.ms = db.inbox.nextAt;
  await box.tick();
  assert.equal(db.paused, true);
  assert.equal(db.inbox.enabled, false);
  assert.deepEqual(db.inbox.used, [hash(pic)]);
  db.inbox.inFlight = hash(pic);
  db.inbox.enabled = true;
  db.paused = false;
  createInbox(options);
  assert.equal(db.inbox.enabled, false);
  assert.equal(db.paused, true);
});
test(
  'Chrome ngoại tuyến • từ thư mục qua nhận diện, logo, lịch và hai nhóm giả lập',
  { timeout: 65000 },
  async (t) => {
    const dataDir = dir();
    const { panel: p, ctx, store, inbox } = await launch({ dataDir, test: true, tray: true });
    t.after(() => ctx.close());
    const errors = [],
      hits = [];
    p.on('pageerror', (e) => errors.push(e.message));
    p.setDefaultTimeout(12000);
    await ctx.route('https://www.facebook.com/groups/**', async (route) => {
      const id = route.request().url().split('/').at(-2);
      hits.push(id);
      const html =
        '<!doctype html><meta charset="utf-8"><body>' +
        '<button onclick="document.querySelector(\'article\').hidden=false">Viết gì đó...</button>' +
        '<article role="dialog" hidden><a href="/demo.author">Test</a><div role="textbox" contenteditable="true"></div>' +
        '<input type="file" accept="image/*" multiple><span></span><button id="post">Đăng</button></article><div role="status"></div>' +
        '<script>document.querySelector("input").onchange=e=>{for(const f of e.target.files){let img=new Image();img.width=96;img.height=96;img.src=URL.createObjectURL(f);document.querySelector("span").append(img)}};' +
        'document.querySelector("#post").onclick=()=>{document.querySelector("article").hidden=true;document.querySelector("[role=status]").innerText=' +
        JSON.stringify(id === 'b' ? 'Đang chờ phê duyệt' : 'Bài viết của bạn đã được đăng') +
        '}</script>';
      await route.fulfill({ contentType: 'text/html; charset=utf-8', body: html });
    });
    const file = path.join(inbox.view().path, 'Cua-304.jpg');
    const jpeg = (buf) =>
      p.evaluate(async (b64) => {
        const bmp = new Image();
        bmp.src = 'data:image/webp;base64,' + b64;
        await bmp.decode();
        const c = document.createElement('canvas');
        c.width = bmp.width;
        c.height = bmp.height;
        c.getContext('2d').drawImage(bmp, 0, 0, c.width, c.height);
        return c.toDataURL('image/jpeg').split(',')[1];
      }, buf.toString('base64'));
    const data = await jpeg(pic);
    fs.writeFileSync(file, Buffer.from(data, 'base64'));
    await p.waitForSelector('.product');
    await p.evaluate(() => window.desktop('profile', 'demo.author'));
    await p.click('#addHere');
    await p.fill('#links', groups);
    await p.click('#saveGroup');
    await p.click('[data-page=plans]');
    await p.click('[data-day="1"]');
    await p.fill('#dailyTimes', '08:00, 14:00');
    await p.click('#storeTimes');
    await p.waitForFunction(() => state.calendar !== null);
    await p.click('[data-page=inbox]');
    await p.check('#ibGroups input[value=a]');
    await p.check('#ibGroups input[value=b]');
    await p.waitForTimeout(5100);
    await p.click('#ibPreview');
    await p.waitForSelector('#ibExample img');
    assert.match(await p.innerText('#ibExample'), /inox 304/);
    assert.match(await p.innerText('#ibExample'), /Đã chèn logo/);
    assert.ok(
      Buffer.from((await p.getAttribute('#ibExample img', 'src')).split(',')[1], 'base64').includes(
        'VuDatAgentLogoV1'
      )
    );
    assert.deepEqual(hits, []);
    assert.equal(inbox.view().count, 0);
    await p.click('#ibToggle');
    await p.click('#approveAction');
    await p.waitForFunction(() => state.inbox.enabled);
    assert.equal(
      (
        await p.evaluate(() => window.desktop('calendar', { days: [4], times: ['11:00'] }))
      ).error.includes('Tắt'),
      true
    );
    store.db.inbox.nextAt = Date.now() - 10;
    await inbox.tick();
    await p.waitForFunction(() => !state.running && state.history.length === 2);
    assert.deepEqual(hits, ['a', 'b']);
    assert.deepEqual(
      store.db.history.map((r) => r.status),
      ['pending', 'posted']
    );
    assert.equal(store.db.history[0].filename, 'Cua-304.jpg');
    assert.match(store.db.history[0].caption, /inox 304/);
    assert.match(store.db.history[1].caption, /inox 304/);
    const [a,b] = store.db.history.map(r => r.caption.split('\n'));
    assert.equal(a.length, 3);
    assert.equal(b.length, 3);
    assert.notEqual(a[0], b[0]);
    assert.notEqual(a[1], b[1]);
    assert.equal(inbox.view().count, 1);
    assert.equal(await p.isEnabled('#ibToggle'), true);
    await p.click('#ibToggle');
    await p.waitForFunction(() => !state.inbox.enabled);
    const ref = hash(fs.readFileSync(file)).slice(0, 32);
    const before = JSON.stringify(store.db);
    const original = await inbox.viewPhoto(inbox.view().path, ref, false);
    const marked = await inbox.viewPhoto(inbox.view().path, ref, true);
    assert.equal(original.rows[0].used, true);
    assert.match(original.url, /^data:image\/jpeg;base64,/);
    assert.notEqual(marked.url, original.url);
    assert.equal(JSON.stringify(store.db), before);
    assert.equal(await inbox.viewPhoto(dataDir, ref, false), null);
    assert.equal(await inbox.viewPhoto(inbox.view().path, '0'.repeat(32), false), null);
    assert.deepEqual(hits, ['a', 'b']);
    const unknown = path.join(inbox.view().path, 'IMG_9822.jpg');
    const alt = await jpeg(fs.readFileSync(path.join(__dirname, '../ui/img/nep-u-v-la-vu-dat.webp')));
    fs.writeFileSync(unknown, Buffer.from(alt, 'base64'));
    await p.waitForTimeout(5100);
    await p.click('#ibPreview');
    await p.waitForSelector('#ibExample img');
    assert.match(await p.innerText('#ibExample'), /Nẹp và thanh la · AI nhận diện/);
    assert.deepEqual(errors, []);
  }
);
