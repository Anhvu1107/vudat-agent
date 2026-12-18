'use strict';
const test = require('node:test'),
  assert = require('node:assert/strict');
const os = require('node:os'),
  path = require('node:path'),
  fs = require('node:fs');
const { openStore, parseGroups, prepare, hash } = require('../lib/store.cjs');
const { createPlanner } = require('../lib/planner.cjs');
const { launch } = require('../app.cjs');
const { createVision } = require('../lib/vision.cjs');
function rig() {
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'vd-plan-')),
    store = openStore(folder);
  store.db.groups = parseGroups('Thử | facebook.com/groups/test1');
  const input = {
    mode: 'post',
    product: 'panel',
    text: 'Bài đã duyệt',
    extra: [],
    ids: ['test1'],
    usePhoto: true,
    confirm: true,
    at: 15000,
  };
  const calls = [];
  let clock = 1000;
  const opts = {
    folder,
    store,
    now: () => clock,
    run: async (d) => {
      calls.push(d);
      return { outcome: { kind: 'ok', text: 'ok' } };
    },
  };
  return { input, opts, calls, advance: (ms) => (clock += ms), p: createPlanner(opts) };
}
test('Lịch chỉ gửi đúng nội dung đã duyệt, đúng giờ, một lần', async () => {
  const { p, calls, input, advance } = rig();
  assert.throws(() => p.schedule({ ...input, confirm: false }));
  const j = p.schedule(input);
  assert.throws(() => p.schedule(input));
  input.text = 'Bản sửa không được gửi';
  input.ids = [];
  await p.tick();
  assert.equal(calls.length, 0);
  advance(14000);
  await Promise.all([p.tick(), p.tick()]);
  assert.equal(j.status, 'done');
  assert.equal(calls.length, 1);
  assert.equal(calls[0].text, 'Bài đã duyệt');
  assert.deepEqual(calls[0].ids, ['test1']);
});
test('Hủy lịch, bỏ qua khi trễ, không chạy sau khi mở lại quá giờ', async () => {
  const { p, calls, input, advance, opts } = rig();
  const a = p.schedule(input);
  p.cancel(a.id);
  const b = p.schedule(input);
  advance(145000);
  await p.tick();
  assert.equal(a.status, 'cancelled');
  assert.equal(b.status, 'missed');
  assert.equal(calls.length, 0);
  const j = p.schedule({ ...input, at: 151000 });
  advance(5100);
  const restarted = createPlanner({ ...opts, store: openStore(opts.folder) });
  assert.equal(restarted.jobs.find((x) => x.id === j.id).status, 'missed');
  await restarted.tick();
  assert.equal(calls.length, 0);
});
test('Không chạy dữ liệu bị sửa và tạm dừng các lượt sau nếu có sự cố', async () => {
  const { p, calls, input, advance, opts } = rig();
  const j = p.schedule(input),
    next = p.schedule({ ...input, text: 'Bài tiếp', at: 80000 });
  fs.appendFileSync(path.join(opts.folder, 'Lich', j.id + '.json'), ' ');
  advance(15000);
  await p.tick();
  assert.equal(j.status, 'stopped');
  assert.equal(next.status, 'queued');
  assert.equal(opts.store.db.paused, true);
  assert.equal(calls.length, 0);
});
test(
  'Nhìn chữ tiếng Việt trên màn hình, nhận ra nút vẽ bằng canvas và cảnh báo',
  { timeout: 50000 },
  async (t) => {
    const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'vd-eye-'));
    const { ctx } = await launch({ dataDir, test: true });
    const v = createVision();
    t.after(async () => {
      await v.close();
      await ctx.close();
    });
    const page = await ctx.newPage();
    await page.setContent(
      '<h2>Bạn tạm thời bị chặn</h2><main><button style="width:320px;height:56px"><canvas width="240" height="44"></canvas></button></main>'
    );
    await page.evaluate(() => {
      const c = document.querySelector('canvas').getContext('2d');
      c.font = '24px Arial';
      c.fillText('Viết gì đó...', 24, 32);
    });
    await assert.rejects(v.scan(page), /cảnh báo/);
    assert.ok(await v.locate(page, () => {}));
  }
);
test(
  'Gắn logo sau khi thả ảnh, lưu, khôi phục và lên lịch với đúng ảnh',
  { timeout: 50000 },
  async (t) => {
    const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'vd-img-'));
    const { ctx, panel: p, planner, store } = await launch({ dataDir, test: true });
    t.after(() => ctx.close());
    p.setDefaultTimeout(9000);
    await p.waitForSelector('.product');
    const files = await p.evaluate(async () => {
      const dt = new DataTransfer(),
        result = [];
      for (const c of ['#102030', '#eeeeee']) {
        const canvas = document.createElement('canvas');
        canvas.width = 500;
        canvas.height = 300;
        const ctx = canvas.getContext('2d');
        ctx.fillStyle = c;
        ctx.fillRect(0, 0, 500, 300);
        const f = new File([await new Promise((r) => canvas.toBlob(r))], c + '.png', {
          type: 'image/png',
        });
        dt.items.add(f);
        const out = await branding.render(await branding.importFile(f), {
          enabled: true,
          place: 'smart',
          size: 40,
          opacity: 70,
        });
        result.push({ light: out.light, position: out.position });
      }
      document
        .querySelector('#drop')
        .dispatchEvent(new DragEvent('drop', { bubbles: true, cancelable: true, dataTransfer: dt }));
      return result;
    });
    assert.equal(files[0].light, true);
    assert.equal(files[1].light, false);
    await p.waitForSelector('#extras .extra:nth-child(2)');
    await p.waitForFunction(() => !document.querySelector('#drop').inert);
    assert.equal(await p.isChecked('#photo'), false);
    const original = await p.locator('#visuals img').first().getAttribute('src');
    await p.selectOption('#place', 'center');
    await p.waitForFunction(() => !document.querySelector('#drop').inert);
    const centered = await p.locator('#visuals img').first().getAttribute('src');
    assert.notEqual(hash(original), hash(centered));
    await p.click('#export');
    await p.waitForSelector('#toast:not([hidden])');
    const dir = path.join(dataDir, 'VuDat-Photos'),
      dest = path.join(dir, fs.readdirSync(dir)[0], 'vudat-1.jpeg');
    const file = fs.readFileSync(dest);
    assert.ok(file.includes(Buffer.from('VuDatAgentLogoV1')));
    await p.reload();
    await p.waitForSelector('#extras .extra:nth-child(2)');
    await p.waitForSelector('.product');
    assert.equal(hash(await p.locator('#visuals img').first().getAttribute('src')), hash(centered));
    await p.setInputFiles('#files', dest);
    await p.waitForSelector('#extras .extra:nth-child(3)');
    assert.equal(hash(await p.locator('#visuals img').last().getAttribute('src')), hash(centered));
    await p.click('#addHere');
    await p.fill('#links', 'facebook.com/groups/test1');
    await p.click('#saveGroup');
    await p.evaluate(() => window.desktop('profile', 'demo.author'));
    await p.click('#schedule');
    await p.click('#consent');
    await p.click('#send');
    await p.waitForSelector('#jobs .queued');
    const job = planner.jobs[0],
      post = prepare(planner.load(job), store.db.groups);
    assert.equal(post.files.length, 3);
    assert.equal(hash(post.files[0].buffer), hash(file));
    await p.getByRole('button', { name: 'Hủy lịch', exact: true }).click();
    await p.waitForSelector('#jobs .cancelled');
  }
);
