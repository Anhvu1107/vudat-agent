'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const { launch } = require('../app.cjs');
const { hash, prepare } = require('../lib/store.cjs');
const { fromProfile, checkGroup, planGroups, groupInfo } = require('../lib/group-once.cjs');
const { selectGroups } = require('../lib/joined-groups.cjs');
const { createPlanner } = require('../lib/planner.cjs');
const { confirmedLink, resolveReceipt } = require('../lib/group-receipt.cjs');

test('Giới hạn tổng có tính bài chờ duyệt, tách riêng mỗi nhóm và không đổi nội dung', () => {
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'vd-group-cap-'));
  const url = id => 'https://www.facebook.com/groups/' + id + '/';
  const target = { id: 'third', name: 'Hội kho lạnh', url: url('third') };
  const post = { text: 'Nội dung cửa kho', ids: ['third'], product: 'panel', extra: [],
    usePhoto: false, confirm: true, mode: 'post' };
  const key = prepare(post, [target]).key;
  const db = { profile: 'vd.owner', groups: [], history: [
    {mode:'post', key, groupId:'profile:vd.owner', status:'posted'},
    {mode:'post', key, groupId:'first', status:'pending', group:target.name},
    {mode:'post', key, groupId:'second', status:'posted'},
  ] };
  const matches = selectGroups([[url('first'),target.name],[target.url,target.name],
    [url('other'),'Tuyển dụng thợ kho lạnh'], [url('second'),'Hội kho lạnh Sài Gòn'],
    ['https://example.com/groups/a/','Kho lạnh']], db.history);
  assert.deepEqual(matches.map(g => g.prior), ['pending', '', 'posted']);
  assert.ok(matches[1].sameTitle);
  const store = { db, save() {}, check() {} };
  const planner = createPlanner({ store, folder, run: () => assert.fail('Không tới giờ') });
  const at = Date.now() + 60000;
  const next = { name: 'Hội mua bán', url: url('fourth'), at: at + 60000 };
  const plan = schedule => planGroups({ db, planner, post, target, schedule, save: store.save });
  assert.throws(() => plan({ at, next, limit: 3 }), /Vượt/);
  assert.throws(() => plan({ at, next: { ...next, url:url('first') }, limit:4 }), /đã được gửi/);
  assert.equal(db.jobs.length, 0);
  const jobs = plan({ at, next, limit: 4 });
  assert.deepEqual(jobs.map(j => j.ids), [['third'],['fourth']]);
  for (const j of jobs) {
    assert.equal(planner.load(j).text, post.text);
    planner.cancel(j.id);
  }
});

test('Xác minh bài đã gửi cần cùng bài trên nhóm, trang thành viên và liên kết trực tiếp', () => {
  const target = { id: 'market', url: 'https://www.facebook.com/groups/market/' };
  const link = target.url + 'posts/12345/';
  const facts = ['group','member','post'].map(label => ({ label, photoPost: '12345',
    permalink: label === 'post' ? link : '', found: true, owner: true, exact: true, photo: true, recent: true }));
  assert.equal(confirmedLink(facts, target), link);
  for (const change of [{ owner: false }, { pending: true }, { photoPost: '111' },
    { exact: false }, { photo: false }, { recent: false }]) {
    assert.equal(confirmedLink([{ ...facts[0], ...change }, ...facts.slice(1)], target), '');
  }
  const at = Date.now();
  const row = { id: '1', groupId: target.id, status: 'uncertain', batchId: 'b', key: 'k',
    mode: 'post', date: new Date(at + 8000).toISOString() };
  const job = { status: 'stopped', mode: 'post', ids: [target.id], key: 'k', at };
  const db = { profile: 'vd', history: [row], jobs: [job], paused: true,
    delivery: { id: 'b', profile: 'vd', groups: [target] } };
  let saved = 0;
  const store = { db, save: () => saved++ };
  assert.throws(() => resolveReceipt(store, target, row.id, facts.slice(1)), /Chưa đủ/);
  assert.equal(saved, 0);
  resolveReceipt(store, target, row.id, facts);
  assert.equal(row.status, 'posted');
  assert.equal(job.status, 'done');
  assert.equal(saved, 1);
  assert.throws(() => resolveReceipt(store, target, row.id, facts), /Chưa đủ/);
});

test('Dùng lại đúng ảnh và chữ từ trang cá nhân trong một nhóm, chờ duyệt và chặn trùng', async t => {
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'vd-group-once-'));
  const { ctx, store, panel, inbox } = await launch({ test: true, dataDir });
  t.after(() => ctx.close());
  const dir = inbox.view().path;
  const name = 'Cua.png';
  const bytes = Buffer.from(await panel.evaluate(() => {
    const canvas = document.createElement('canvas');
    canvas.width = 640; canvas.height = 420;
    canvas.getContext('2d').fillRect(0,0,640,420);
    return canvas.toDataURL().split(',')[1];
  }), 'base64');
  fs.writeFileSync(path.join(dir, name), bytes);
  const caption = 'Cửa kho lạnh\n\nLiên hệ xưởng';
  const options = { url: 'https://www.facebook.com/groups/market/', name: 'Chợ thử',
    profile: '12345', source: 'row1', photo: hash(bytes), text: hash(caption) };
  const { db } = store;
  db.profile = options.profile;
  db.history = [{ id: options.source, status: 'posted', mode: 'post', groupId: 'profile:12345',
    date: new Date().toISOString(), group: 'Trang cá nhân của tôi',
    filename: name, product: 'Cửa kho lạnh', key: hash(caption.toLowerCase().replace(/\s+/g, ' ')), caption }];
  const page = await ctx.newPage();
  const avatar = 'https://test.fbcdn.net/p/123_456_789_n.jpg';
  const contentType = 'text/html; charset=utf-8';
  const serve = async (ctx, groupUrl = options.url) => {
  await ctx.route('https://www.facebook.com/profile.php?id=12345', r => r.fulfill({ contentType, body:
    '<img width="160" height="160" src="' + avatar + '"><h1>Chủ trang</h1><button>Chỉnh sửa trang cá nhân</button>' }));
  await ctx.route(groupUrl, r => r.fulfill({ contentType, body:
    '<title>(20+) Chợ thử | Facebook</title><button>Đã tham gia</button>' +
    '<button onclick="document.querySelector(\'section\').hidden=false">Viết gì đó...</button>' +
    '<section role="dialog" hidden><img width="40" height="40" src="' + avatar + '"><span>Chủ trang</span>' +
    '<div role="textbox" contenteditable="true"></div><input type="file" accept="image/*">' +
    '<button id="post">Đăng</button></section><div role="status"></div>' +
    '<script>window.clicks=0;document.querySelector("input").onchange=e=>{const i=new Image(120,120);' +
    'i.src=URL.createObjectURL(e.target.files[0]);document.querySelector("section").append(i)};' +
    'document.querySelector("#post").onclick=()=>{window.clicks++;document.querySelector("section").hidden=true;' +
    'document.querySelector("[role=status]").innerText="Bài viết đang chờ phê duyệt"}</script>' }));
  };
  await serve(ctx);
  await page.goto(options.url);
  assert.equal((await groupInfo(page, {id:'market'})).name, 'Chợ thử');
  await assert.rejects(checkGroup(page, {id:'market', name:'Khác'}), /Tên nhóm/);
  await panel.waitForTimeout(5100);
  const sample = await inbox.preview(inbox.view());
  db.inbox = { ...inbox.view(), used: [options.photo], enabled: false };
  options.rendered = hash(Buffer.from(sample.url.split(',')[1], 'base64'));
  const request = { db, options, dir, render: async () => ({ url: sample.url, topic: 'door' }) };
  await assert.rejects(fromProfile({ ...request, options: { ...options, text: 'bad' } }), /bài gốc/);
  await assert.rejects(fromProfile({ ...request, options: { ...options, rendered: 'bad' } }), /khác bài/);
  const { target, post } = await fromProfile(request);
  const ready = { ...prepare(post, [target]), profile: db.profile };
  assert.equal(ready.text, caption);
  assert.deepEqual(ready.targets, [target]);
  store.save();
  await ctx.close();
  const review = () => launch({ test: true, dataDir, groupOnce: options });
  const cancelled = await review();
  t.after(() => cancelled.ctx.close());
  assert.equal(cancelled.ctx.pages().length, 1);
  assert.equal(await cancelled.panel.isDisabled('#reviewGroup .primary'), true);
  await cancelled.panel.click('#reviewGroup .secondary');
  await cancelled.panel.waitForSelector('#toast:not([hidden])');
  assert.equal(cancelled.store.db.history.length, 1);
  assert.equal(cancelled.ctx.pages().length, 1);
  await cancelled.ctx.close();
  const accepted = await review();
  t.after(() => accepted.ctx.close());
  await serve(accepted.ctx);
  assert.equal(accepted.ctx.pages().length, 1);
  await accepted.panel.click('#reviewGroup input');
  await accepted.panel.click('#reviewGroup .primary');
  await accepted.panel.waitForFunction(() => state.outcome && !state.running);
  const row = accepted.store.db.history[0];
  assert.equal(row.status, 'pending', row.note);
  assert.equal(row.caption, caption);
  assert.equal(await accepted.ctx.pages().at(-1).evaluate(() => window.clicks), 1);
  assert.throws(() => accepted.store.check(ready), /trùng/);
  assert.deepEqual(accepted.store.db.inbox.used, [options.photo]);
  await accepted.ctx.close();

  const next = { ...options, url: 'https://www.facebook.com/groups/market2/' };
  const dated = { test: true, dataDir, groupOnce: next };
  await assert.rejects(launch({ ...dated, scheduleGroup: { at: Date.now() + 5000, confirm: false } }),
    /xác nhận lịch/);
  const at = Date.now() + 5000;
  const scheduled = await launch({ ...dated, scheduleGroup: { at, confirm: true } });
  t.after(() => scheduled.ctx.close());
  await serve(scheduled.ctx, next.url);
  assert.equal(await scheduled.panel.locator('#reviewGroup').count(), 0);
  assert.equal(scheduled.ctx.pages().length, 1);
  assert.equal(scheduled.store.db.jobs[0].status, 'queued');
  assert.equal(scheduled.store.db.jobs[0].at, at);
  await scheduled.panel.waitForFunction(() => state.jobs[0]?.status === 'done' || state.jobs[0]?.status === 'stopped');
  const done = scheduled.store.db;
  assert.equal(done.jobs[0].status, 'done', done.jobs[0].note);
  assert.equal(done.history[0].groupId, 'market2');
  assert.equal(done.history[0].status, 'pending');
  assert.equal(done.history[0].caption, caption);
  assert.ok(Date.parse(done.history[0].date) >= at);
  assert.equal(await scheduled.ctx.pages().at(-1).evaluate(() => window.clicks), 1);
  assert.equal(done.history.filter(item => item.groupId === 'market').length, 1);
  assert.equal(done.delivery, undefined);
});
