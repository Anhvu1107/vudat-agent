'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs'),
  os = require('node:os'),
  path = require('node:path');
const { launch } = require('../app.cjs');
const { browserGroup } = require('../lib/store.cjs');
test('Tab nhóm chỉ nhận đúng trang chính trên hai tên miền Facebook cho máy tính', () => {
  assert.deepEqual(
    browserGroup('https://web.facebook.com/groups/example.vn/?ref=bookmarks'),
    browserGroup('https://www.facebook.com/groups/example.vn/')
  );
  for (const url of [
    'http://web.facebook.com/groups/example/',
    'https://web.facebook.com.fake.test/groups/example/',
    'https://web.facebook.com/groups/feed/',
    'https://web.facebook.com/groups/example/posts/123/',
    'https://m.facebook.com/groups/example/',
  ]) assert.throws(() => browserGroup(url));
});
test(
  'Phiên riêng • chọn đúng tab, điền ảnh và chữ, giữ nguyên nút Đăng',
  { timeout: 60000 },
  async (t) => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'VD-preview-'));
    const saved = { groups: [], history: [], jobs: [{ id: 'untouched', status: 'queued', at: 1 }] };
    fs.writeFileSync(path.join(dir, 'data.json'), JSON.stringify(saved));
    const {
      panel: p,
      ctx,
      store,
      planner,
    } = await launch({ dataDir: dir, test: true, draftOnly: true });
    t.after(async () => ctx.close());
    assert.equal(planner, null);
    p.setDefaultTimeout(12000);
    const requests = [];
    // No connections to the real site. All other HTTP(S) routes are blocked in launch(test).
    await ctx.route(/^https:\/\/(?:www|web)\.facebook\.com\/groups\//, async (route) => {
      requests.push(route.request().url());
      const body =
        '<!doctype html><meta charset="utf-8"><title>Nhóm thử nghiệm | Facebook</title>' +
        '<button onclick="document.querySelector(\'section\').hidden=false">Bạn viết gì đi...</button>' +
        '<section role="dialog" hidden><h2>Tạo bài viết</h2><div role="textbox" contenteditable="true"></div>' +
        '<input type="file" accept="image/*" multiple><button id="post" onclick="window.sent=true">Đăng</button></section>' +
        '<script>window.sent=false; document.querySelector("input").onchange=e=>{const img=new Image(120,120);img.src=URL.createObjectURL(e.target.files[0]);document.querySelector("section").append(img)}</script>';
      await route.fulfill({ contentType: 'text/html; charset=utf-8', body });
    });
    await p.waitForSelector('#tabPicker:not([hidden])');
    assert.ok(await p.locator('#draft').isDisabled());
    for (const id of ['review', 'schedule', 'testPlan']) assert.ok(await p.locator('#' + id).isHidden());
    const a = await ctx.newPage();
    await a.goto('https://www.facebook.com/groups/alpha/');
    await p.click('#reloadTabs');
    await p.waitForSelector('#draft:enabled');
    assert.match(await p.innerText('#targetURL'), /alpha/);
    const old = await p.inputValue('#tabTarget');
    await a.goto('https://www.facebook.com/groups/beta/');
    const stale = await p.evaluate(
      (key) => window.desktop('run', { mode: 'draft', tabToken: key, ids: ['alpha'] }),
      old
    );
    assert.match(stale.error, /đổi hoặc đóng/);
    const b = await ctx.newPage();
    await b.goto('https://web.facebook.com/groups/second/');
    await p.click('#reloadTabs');
    await p.waitForFunction(() => document.querySelector('#tabTarget').options.length === 3);
    assert.ok(await p.locator('#draft').isDisabled());
    await p.selectOption('#tabTarget', { index: 2 });
    const expected = await p.inputValue('#body');
    await p.click('#draft');
    await p.waitForFunction(() => document.querySelector('#logs .draft') !== null, null, {
      timeout: 25000,
    });
    assert.equal(
      await b
        .locator('[role=textbox]')
        .innerText()
        .then((t) => t.replace(/\s+/g, ' ').trim()),
      expected.replace(/\s+/g, ' ').trim()
    );
    assert.equal(await b.locator('img').count(), 1);
    const upload = await b.locator('input[type=file]').evaluate(async (el) => {
      const file = el.files[0];
      const bytes = new Uint8Array(await file.slice(0, 3).arrayBuffer());
      return { name: file.name, type: file.type, header: [...bytes] };
    });
    assert.match(upload.name, /\.jpg$/);
    assert.equal(upload.type, 'image/jpeg');
    assert.deepEqual(upload.header, [255, 216, 255]);
    assert.equal(await b.evaluate(() => window.sent), false);
    assert.ok(await b.isVisible('#post'));
    assert.equal(await a.isVisible('#post'), false);
    assert.equal(requests.length, 3);
    assert.equal(store.db.history[0].status, 'draft');
    assert.equal(store.db.groups.length, 0);
    assert.deepEqual(store.db.jobs, saved.jobs);
    for (const action of ['run', 'schedule']) {
      const refused = await p.evaluate(
        (action) => window.desktop(action, { mode: 'post', confirm: true }),
        action
      );
      assert.ok(refused.error);
    }
  }
);
