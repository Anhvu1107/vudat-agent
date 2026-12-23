'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const os = require('node:os'),
  fs = require('node:fs'),
  path = require('node:path');
const { launch } = require('../app.cjs');

test(
  'Chrome ngoại tuyến • quy trình soạn, kiểm tra, duyệt, gửi và dừng',
  { timeout: 90000 },
  async (t) => {
    const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'vd-test-'));
    const { ctx, panel: p, store } = await launch({ test: true, dataDir });
    t.after(async () => {
      await ctx.close();
    });
    const errors = [];
    p.on('pageerror', (e) => errors.push(e.message));
    p.setDefaultTimeout(9000);
    const click = (s) => p.locator(s).click();
    const fill = (s, val) => p.locator(s).fill(val);
    const wait = async (n) => {
      await p.waitForFunction(
        (n) =>
          document.querySelectorAll('.entry').length === n && document.querySelector('#stop').hidden,
        n,
        { timeout: 26000 }
      );
    };
    const approve = async () => {
      await click('#review');
      assert.ok(await p.locator('#send').isDisabled());
      await click('#consent');
      await click('#send');
    };
    // Intercept every group document in memory. All other HTTP requests are blocked by launch(test).
    const hits = [];
    await ctx.route('https://www.facebook.com/groups/**', async (route) => {
      const id = route.request().url().split('/').at(-2);
      hits.push(id);
      const html =
        '<!doctype html><meta charset="utf-8"><body>' +
        (id === 'c' ? '<h1>Tài khoản của bạn đã bị khóa</h1>' : '') +
        '<button onclick="document.querySelector(\'article\').hidden=false">Viết gì đó...</button>' +
        '<article role="dialog" hidden><a href="/demo.author">Test</a><div role="textbox" contenteditable="true">' +
        (id === 'e' ? 'Nháp cũ' : '') +
        '</div>' +
        '<input type="file" accept="image/*" multiple><span></span><button id="post">Đăng</button></article><div role="status"></div>' +
        '<script>document.querySelector("input").onchange=e=>{for (const f of e.target.files){let img=new Image();img.width=96;img.height=96;img.src=URL.createObjectURL(f);document.querySelector("span").append(img)}};' +
        'document.querySelector("#post").onclick=()=>{document.querySelector("article").hidden=true;document.querySelector("[role=status]").innerText=' +
        JSON.stringify(
          id === 'b'
            ? 'Đang chờ phê duyệt'
            : id === 'd'
              ? 'Vui lòng kiểm tra sau'
              : 'Bài viết của bạn đã được đăng'
        ) +
        '}</script>';
      await route.fulfill({ contentType: 'text/html; charset=utf-8', body: html });
    });
    await p.waitForSelector('.product');
    await p.evaluate(() => window.desktop('profile', 'demo.author'));
    assert.equal(await p.locator('.product').count(), 5);
    await fill('#command', 'Viết bài bản lề cửa kho lạnh');
    await click('#write');
    const hinge = await p.inputValue('#body');
    assert.match(hinge, /bản lề cửa kho lạnh/i);
    assert.doesNotMatch(hinge, /tay khóa|gioăng/i);
    await click('#nextCopy');
    const other = await p.inputValue('#body');
    assert.notEqual(other, hinge);
    assert.match(other, /bản lề cửa kho lạnh/i);
    await fill('#body', other + ' Ghi chú riêng');
    await click('#nextCopy');
    await p.locator('dialog[open] button').filter({hasText:'Hủy'}).first().click();
    assert.equal(await p.inputValue('#body'), other + ' Ghi chú riêng');
    await fill('#body', other);
    await fill('#command', 'soạn ngắn về cửa inox 430');
    await click('#write');
    assert.match(await p.inputValue('#body'), /inox 430/);
    await click('#demo');
    await wait(1);
    assert.deepEqual(hits, []);
    assert.equal(store.db.history[0].status, 'demo');
    await click('#addHere');
    await fill('#links', 'A | https://facebook.com/groups/a\nB | https://facebook.com/groups/b');
    await click('#saveGroup');
    assert.equal(store.db.groups.length, 2);
    await p.setInputFiles('#files', path.join(__dirname, '../ui/img/cua-inox-430-vu-dat.webp'));
    await p.waitForSelector('#extras img');
    await approve();
    await wait(3);
    assert.deepEqual(hits, ['a', 'b']);
    assert.deepEqual(
      store.db.history.map((r) => r.status),
      ['pending', 'posted', 'demo']
    );
    await approve();
    await p.waitForFunction(() => document.querySelector('#stop').hidden);
    assert.match(await p.locator('#toast').innerText(), /trùng/);
    assert.deepEqual(hits, ['a', 'b']);
    await p.reload();
    await p.waitForSelector('.product');
    assert.match(await p.inputValue('#body'), /inox 430/);
    assert.equal(await p.locator('#picks input:checked').count(), 0);
    await click('#addHere');
    await fill('#links', 'facebook.com/groups/c\nfacebook.com/groups/d');
    await click('#saveGroup');
    await approve();
    await wait(4);
    assert.deepEqual(hits, ['a', 'b', 'c']);
    assert.equal(store.db.history[0].status, 'stopped');
    await p.locator('#picks input').nth(2).uncheck();
    await click('#draft');
    await wait(5);
    assert.equal(store.db.history[0].status, 'draft');
    const draft = ctx.pages().find((pg) => pg.url().endsWith('/groups/d/'));
    assert.ok(await draft.locator('#post').isVisible());
    assert.equal(await draft.locator('img').count(), 1);
    await draft.close();
    await approve();
    await wait(6);
    assert.equal(store.db.history[0].status, 'uncertain');
    await click('[data-page=history]');
    await click('#logs .note button');
    await p.selectOption('#resolution', 'posted');
    await click('#resolve');
    assert.equal(store.db.history[0].status, 'posted');
    await click('[data-page=compose]');
    await p.locator('#picks input').nth(3).uncheck();
    await click('#addHere');
    await fill('#links', 'facebook.com/groups/e');
    await click('#saveGroup');
    await approve();
    await wait(7);
    assert.equal(store.db.history[0].status, 'stopped');
    assert.match(store.db.history[0].note, /không trống/);
    assert.deepEqual(errors, []);
  }
);
