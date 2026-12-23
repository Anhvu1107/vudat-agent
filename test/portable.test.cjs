'use strict';
const test = require('node:test'),
  assert = require('node:assert/strict');
const os = require('node:os'),
  path = require('node:path'),
  fs = require('node:fs');
const { launch } = require('../app.cjs');
const slots = require('../ui/slots.js');
const { openStore, parseGroups } = require('../lib/store.cjs');
const { createPlanner } = require('../lib/planner.cjs');
const { createTransfer } = require('../lib/transfer.cjs');
function folder() {
  return fs.mkdtempSync(path.join(os.tmpdir(), 'vd-portable-'));
}
test('Khung giờ VN, chuyển ngày, hết tuần và tránh giờ đã có bài', () => {
  const spec = slots.validate({ days: [1, 3], times: ['13:15', '08:00', '13:15'] });
  assert.deepEqual(spec.times, ['08:00', '13:15']);
  assert.equal(slots.parse('2026-12-21T08:00'), Date.UTC(2026, 11, 21, 1, 0));
  const at = Date.UTC(2026, 11, 21, 1, 0);
  assert.deepEqual(
    slots
      .next(spec, [{ mode: 'post', status: 'queued', at }], Date.UTC(2026, 11, 20, 15), 4)
      .map(slots.local),
    ['2026-12-21T13:15', '2026-12-23T08:00', '2026-12-23T13:15', '2026-12-28T08:00']
  );
  assert.throws(() => slots.validate({ days: [], times: ['08:00'] }));
  assert.throws(() => slots.validate({ days: [1], times: ['25:61'] }));
});
function rig(time) {
  const dir = folder(),
    store = openStore(dir),
    sent = [];
  const planner = createPlanner({
    store,
    folder: dir,
    now: () => time.ms,
    run: async (data) => {
      sent.push(data);
      return { outcome: { kind: 'ok', text: 'ok' } };
    },
  });
  const transfer = createTransfer({ store, planner, folder: dir, downloads: dir });
  return { dir, store, planner, transfer, sent };
}
test('Chuyển lịch giữa hai máy, kiểm tra mật khẩu, xác thực dữ liệu, khóa trùng và bỏ qua bài quá giờ', async () => {
  const time = { ms: Date.UTC(2026, 11, 21, 0) };
  const a = rig(time),
    b = rig(time),
    pass = 'Test only 1234';
  a.store.db.calendar = { days: [1, 3, 5], times: ['08:00', '16:00'] };
  a.store.db.groups = parseGroups('Nhóm thử | https://www.facebook.com/groups/demo123');
  a.store.db.inbox = {
    enabled: true,
    path: a.dir,
    ids: ['demo123'],
    contact: '0363 003 507',
    topic: 'auto',
    awake: false,
    used: ['a'.repeat(64)],
  };
  const calendar = a.store.db.calendar;
  const draft = {
    text: 'Cửa kho lạnh inox 304',
    tone: 'trade',
    contact: '123',
    product: 'door304',
    usePhoto: false,
  };
  const extra = [
    'data:image/webp;base64,' +
      fs.readFileSync(path.join(__dirname, '../ui/img/cua-kho-lanh-vu-dat.webp')).toString('base64'),
  ];
  const data = { ...draft, extra, ids: ['demo123'], mode: 'post', confirm: true, useSlot: true };
  const at = slots.next(calendar, [], time.ms)[0];
  a.planner.schedule({ ...data, at });
  const at2 = slots.next(calendar, a.planner.jobs, time.ms)[0];
  a.planner.schedule({ ...data, at: at2, text: 'Bài thứ hai' });
  assert.throws(() => a.planner.schedule({ ...data, at: at2, text: 'Bài bị trùng giờ' }));
  const file = a.transfer.output({ pass, draft, images: extra });
  assert.equal(a.store.db.paused, true);
  const bytes = fs.readFileSync(file);
  assert.ok(!bytes.includes(Buffer.from('demo123')));
  const b64 = bytes.toString('base64');
  assert.throws(() => b.transfer.restore({ pass: 'Saimatkhau', b64 }));
  bytes[bytes.length - 5] ^= 15;
  assert.throws(() => b.transfer.restore({ pass, b64: bytes.toString('base64') }));
  assert.equal(b.store.db.groups.length, 0);
  const r = b.transfer.restore({ pass, b64 });
  assert.equal(r.count, 2);
  assert.equal(b.store.db.paused, true);
  assert.throws(() => b.transfer.restore({ pass, b64 }));
  assert.deepEqual(b.store.db.calendar, calendar);
  assert.equal(b.store.db.inbox.path, undefined);
  assert.equal(b.store.db.inbox.enabled, false);
  assert.deepEqual(b.store.db.inbox.ids, ['demo123']);
  assert.deepEqual(b.store.db.inbox.used, ['a'.repeat(64)]);
  assert.deepEqual(b.planner.load(b.planner.jobs[0]).extra, extra);
  time.ms = at + 1000;
  await a.planner.tick();
  await b.planner.tick();
  assert.equal(a.sent.length + b.sent.length, 0);
  b.planner.setPaused(false);
  assert.equal(b.planner.jobs.filter((j) => j.status === 'missed').length, 1);
  time.ms = at2 + 500;
  await a.planner.tick();
  await b.planner.tick();
  assert.equal(a.sent.length, 0);
  assert.equal(b.sent.length, 1);
  assert.equal(b.sent[0].text, 'Bài thứ hai');
});
test(
  'Giao diện lưu giờ, xếp bài, chuyển máy và khôi phục bản đã duyệt',
  { timeout: 55000 },
  async (t) => {
    const a = await launch({ test: true, tray: true, dataDir: folder() });
    t.after(() => a.ctx.close());
    const b = await launch({ test: true, tray: true, dataDir: folder() });
    t.after(() => b.ctx.close());
    const errors = [];
    for (const p of [a.panel, b.panel]) {
      p.on('pageerror', (e) => errors.push(e.message));
      p.setDefaultTimeout(10000);
      await p.waitForSelector('.product');
    }
    const p = a.panel,
      q = b.panel;
    await p.evaluate(() => window.desktop('profile', 'demo.author'));
    await p.click('[data-page=plans]');
    for (const day of [1, 2, 3, 4, 5]) await p.click('[data-day="' + day + '"]');
    await p.fill('#dailyTimes', '08:00, 13:30, 18:00');
    await p.click('#storeTimes');
    await p.waitForFunction(() =>
      document.querySelector('#nextAvailable').textContent.includes('tiếp theo')
    );
    await p.click('[data-page=compose]');
    await p.click('#addHere');
    await p.fill('#links', 'Nhóm mô phỏng | facebook.com/groups/mophongvd');
    await p.click('#saveGroup');
    await p.click('#schedule');
    assert.ok(await p.isChecked('#autoTime'));
    assert.equal(await p.inputValue('#at'), slots.local(slots.next(a.store.db.calendar, [])[0]));
    await p.click('#consent');
    await p.click('#send');
    await p.waitForSelector('#jobs .queued');
    await p.click('#moveData');
    await p.fill('#moveKey', 'test-move-key');
    await p.click('#exportData');
      await p.click('#approveAction');
    await p.waitForFunction(() => document.querySelector('#moveInfo').textContent.endsWith('.vudat'));
    const file = (await p.innerText('#moveInfo')).split('sang máy mới. ').at(-1);
    await q.click('[data-page=plans]');
    await q.click('#moveData');
    await q.fill('#moveKey', 'test-move-key');
    await q.setInputFiles('#moveFile', file);
    await q.click('#importData');
      await q.click('#approveAction');
    await q.waitForSelector('#jobs .queued', { state: 'attached' });
    await q.click('#moveModal [data-close]');
    assert.ok(b.store.db.paused);
    assert.ok(a.store.db.paused);
    await q.click('#jobs .note button:first-child');
    await q.waitForSelector('#jobPhotos img');
    assert.equal((await q.innerText('#jobText')).trim(), (await p.inputValue('#body')).trim());
    assert.deepEqual(errors, []);
  }
);
test(
  'Chuyển từ cửa sổ sang tiến trình nền. Lượt mô phỏng chỉ chạy một lần',
  { timeout: 45000 },
  async (t) => {
    const dataDir = folder(),
      messages = [];
    const a = await launch({ dataDir, test: true, tray: true, report: (m) => messages.push(m) });
    const p = a.panel;
    p.setDefaultTimeout(8000);
    await p.waitForSelector('.product');
    await p.click('[data-page=plans]');
    await p.click('#testPlan');
    await p.waitForSelector('#jobs .queued');
    const closed = a.ctx.waitForEvent('close', { timeout: 8000 });
    await p.click('#trayMode');
    await p.click('#approveAction');
    await closed;
    assert.ok(messages.includes('BACKGROUND'));
    const b = await launch({
      dataDir,
      test: true,
      tray: true,
      background: true,
      handoff: true,
      report: (m) => messages.push(m),
    });
    t.after(() => b.ctx.close());
    await b.panel.waitForFunction(() => !!document.querySelector('#jobs .done'), null, {
      timeout: 25500,
    });
    assert.equal(b.store.db.history.length, 1);
    assert.equal(b.store.db.history[0].status, 'demo');
    assert.ok(messages.includes('DONE'));
  }
);
