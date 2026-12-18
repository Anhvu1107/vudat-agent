'use strict';
const test = require('node:test'),
  assert = require('node:assert/strict');
const fs = require('node:fs'),
  os = require('node:os'),
  path = require('node:path');
const { launch } = require('../app.cjs');
const { parseGroups, openStore } = require('../lib/store.cjs');
test(
  'Lịch nhiều nhóm chạy nền, phát hiện đổi nick, mở lại bảng điều khiển và tiếp tục đúng đích',
  { timeout: 60000 },
  async (t) => {
    const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'VD-5-retry-'));
    const store = openStore(dataDir);
    store.db.groups = parseGroups(
      'A | facebook.com/groups/a\nB | facebook.com/groups/b\nC | facebook.com/groups/c'
    );
    store.save();
    const app = await launch({ dataDir, test: true, tray: true });
    const clicks = [];
    async function mock(ctx, wrong = false) {
      await ctx.route('https://www.facebook.com/groups/**', (r) => {
        const id = r.request().url().split('/').at(-2);
        const author = wrong && id === 'b' ? 'other.author' : 'demo.author';
        const html =
          '<meta charset="utf-8"><button onclick="document.querySelector(\'article\').hidden=false">Write something...</button>' +
          '<article role=dialog hidden><a href="/' +
          author +
          '">Author</a><div role=textbox contenteditable=true></div><input type=file accept="image/*"><button id=send>Post</button></article><div role=status></div>' +
          '<script>document.querySelector("input").onchange=e=>{const i=new Image(90,90);i.src=URL.createObjectURL(e.target.files[0]);document.querySelector("article").append(i)};' +
          'document.querySelector("#send").onclick=()=>{console.log("simulated-' +
          id +
          '");document.querySelector("article").hidden=true;document.querySelector("[role=status]").textContent="Your post was published"}</script>';
        return r.fulfill({ contentType: 'text/html; charset=utf-8', body: html });
      });
      ctx.on('console', (m) => {
        if (m.text().startsWith('simulated-')) clicks.push(m.text());
      });
    }
    t.after(() => app.ctx.close());
    await app.panel.click('[data-page=plans]');
    await app.panel.fill('#profileKey', 'https://www.facebook.com/demo.author');
    await app.panel.click('#saveProfile');
    await app.panel.waitForFunction(() => state.profile === 'demo.author');
    app.planner.schedule({
      ids: ['a', 'b', 'c'],
      product: 'door304',
      at: Date.now() + 5500,
      confirm: true,
      mode: 'post',
      usePhoto: true,
      extra: [],
      text: 'Cửa inox 304',
    });
    await app.ctx.close();
    const worker = await launch({ dataDir, test: true, tray: true, background: true, handoff: true });
    t.after(() => worker.ctx.close());
    await mock(worker.ctx, true);
    await worker.panel.waitForFunction(
      () => state.paused && state.delivery?.waiting.length === 2,
      null,
      { timeout: 28000 }
    );
    assert.deepEqual(clicks, ['simulated-a']);
    await worker.ctx.close();
    const reopen = await launch({ dataDir, test: true, tray: true });
    t.after(() => reopen.ctx.close());
    await mock(reopen.ctx);
    const p = reopen.panel;
    p.on('dialog', (d) => d.accept());
    await p.click('[data-page=plans]');
    await p.click('#retry');
    await p.waitForFunction(() => state.delivery === null && !state.running, null, { timeout: 23000 });
    assert.deepEqual(clicks, ['simulated-a', 'simulated-b', 'simulated-c']);
    assert.ok(reopen.store.db.paused);
  }
);
