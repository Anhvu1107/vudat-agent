'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const { launch } = require('../app.cjs');
const { createFolderDraft } = require('../lib/folder-draft.cjs');
const url = 'https://www.facebook.com/groups/previewonly/';

test('Lịch nháp từ chối link ngoài nhóm, hẹn trùng và cho phép hủy trước giờ', async (t) => {
  let ran = false;
  const timer = createFolderDraft({
    db: { groups: [] }, dir: os.tmpdir(), report: () => {}, stopped: () => false,
    render: () => { ran = true; }, fill: () => { ran = true; },
  });
  t.after(() => timer.cancel());
  const at = Date.now() + 500;
  assert.throws(() => timer.schedule({ url: url + 'posts/1', at }));
  assert.throws(() => timer.schedule({ url, at: 1 }));
  timer.schedule({ url, at });
  assert.throws(() => timer.schedule({ url, at }));
  timer.cancel();
  await new Promise((done) => setTimeout(done, 750));
  assert.equal(timer.state().status, 'cancelled');
  assert.equal(ran, false);
});

test('Hẹn nháp một lần • đọc ảnh khi đến giờ, chèn logo, mở một nhóm, dừng trước Đăng',
  { timeout: 60000 }, async (t) => {
    const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'VD-folder-preview-'));
    const saved = {
      groups: [], history: [], jobs: [{ id: 'old', at: 1, ids: ['other'], mode: 'post', status: 'queued' }],
      inbox: { enabled: true, nextAt: 1, used: [], contact: '0363 003 507' },
    };
    fs.writeFileSync(path.join(dataDir, 'data.json'), JSON.stringify(saved));
    const events = [];
    const { ctx, panel, store, planner, inbox } = await launch({
      test: true, dataDir, folderDraft: {}, report: (s) => events.push(JSON.parse(s)),
    });
    t.after(() => ctx.close());
    assert.equal(planner, null);
    assert.equal(inbox, null);
    const visits = [];
    await ctx.route('https://www.facebook.com/groups/**', async (r) => {
      visits.push({ url: r.request().url(), time: Date.now() });
      await r.fulfill({ contentType: 'text/html; charset=utf-8', body:
        '<button onclick="document.querySelector(\'section\').hidden=false">Bạn viết gì đi...</button>' +
        '<section role="dialog" hidden><h2>Tạo bài viết</h2><div contenteditable="true" role="textbox"></div>' +
        '<input type="file" accept="image/*"><button disabled id="post" onclick="window.sent=true">Đăng</button></section>' +
        '<script>window.sent=false;document.querySelector("input").onchange=e=>{const i=new Image(120,120);' +
        'i.src=URL.createObjectURL(e.target.files[0]);document.querySelector("section").append(i);' +
        'setTimeout(()=>{document.querySelector("#post").disabled=false},850)}</script>' });
    });
    const errors = [];
    panel.on('pageerror', e => errors.push(e.message));
    await panel.waitForSelector('#setup:not([hidden])');
    const call = (m, d) => panel.evaluate(([m, d]) => window.desktop(m, d), [m, d]);
    for (const method of ['run', 'schedule', 'inboxSet', 'login'])
      assert.ok((await call(method, { mode: 'post', confirm: true })).error);
    const folder = (await call('draftState')).value.path;
    const png = await panel.evaluate(() => {
      const c = document.createElement('canvas');
      c.width = 600; c.height = 420;
      const g = c.getContext('2d');
      g.fillStyle = '#225077';
      g.fillRect(0, 0, 600, 420);
      return c.toDataURL().split(',')[1];
    });
    const at = Date.now() + 6400;
    assert.equal((await call('draftAt', { url, at })).value.status, 'waiting');
    const source = path.join(folder, 'Cua-304.png');
    fs.writeFileSync(source, Buffer.from(png, 'base64'));
    await panel.waitForTimeout(900);
    assert.deepEqual(visits, []);
    assert.equal(store.db.history.length, 0);
    await panel.waitForFunction(() => ['draft','stopped'].includes(document.body.dataset.status), null, { timeout: 40000 });
    const finished = events.at(-1);
    assert.equal(finished.status, 'draft', finished.step);
    assert.equal(finished.filename, 'Cua-304.png');
    assert.ok(finished.startedAt >= at);
    assert.equal(visits.length, 1);
    assert.equal(visits[0].url, url);
    assert.ok(visits[0].time >= at);
    const fb = ctx.pages().find((p) => p.url() === url);
    assert.match(await fb.innerText('[role=textbox]'), /inox 304/);
    assert.equal(await fb.evaluate(() => window.sent), false);
    assert.equal(await fb.isVisible('#post'), true);
    assert.equal(await fb.isEnabled('#post'), true);
    const upload = await fb.locator('input').evaluate(async (el) =>
      new TextDecoder().decode(await el.files[0].slice(0, 32).arrayBuffer()));
    assert.match(upload, /VuDatAgentLogoV1/);
    assert.equal(fs.readFileSync(source).toString('base64'), png);
    assert.deepEqual(store.db.groups, saved.groups);
    assert.deepEqual(store.db.inbox, saved.inbox);
    assert.deepEqual(store.db.jobs, saved.jobs);
    assert.deepEqual(store.db.history.map((r) => r.status), ['draft']);
    assert.ok((await call('draftAt', { url, at: Date.now() + 9000 })).error);
    assert.deepEqual(errors, []);
  });
