'use strict';
const { browserGroup, group, fail, hash, prepare } = require('./store.cjs');
const { files, folder } = require('./inbox.cjs');
const { personalDestination } = require('./profile.cjs');
const { decide } = require('./vision.cjs');
const { groupError } = require('./post-recovery.cjs');

const clean = s => String(s || '').normalize('NFC').replace(/[\u200b\ufeff]/g, '')
  .replace(/\s+/g, ' ').trim();

// Look up matching shortcuts on the signed-in home page. Never pick a
// destination from a feed post, a comment, a suggestion or a search result.
async function shortcuts(page, query) {
  const term = clean(query).toLowerCase();
  if (term.length < 3) fail('Nhập một phần tên nhóm để tìm lối tắt.');
  await page.goto('https://www.facebook.com/', { waitUntil: 'domcontentloaded', timeout: 35000 });
  await page.locator('a[href*="/groups/"]').filter({ hasText: term }).first()
    .waitFor({ state: 'visible', timeout: 12000 }).catch(() => {});
  if (!/^https:\/\/(?:www|web)\.facebook\.com\/(?:[?#]|$)/.test(page.url()))
    fail('Không thấy bảng tin Facebook. Kiểm tra đăng nhập.');
  const links = await page.locator('a[href*="/groups/"]').evaluateAll((links, term) =>
    links.filter(a => a.getClientRects().length && !a.closest('[role=feed],[role=article],[role=dialog]') &&
      a.innerText?.toLowerCase().includes(term)).map(a => [a.href, a.innerText]), term);
  const found = new Map();
  for (const [url, name] of links) {
    try {
      const g = browserGroup(url);
      found.set(g.id, { ...g, name: clean(name).slice(0, 110) });
    } catch {}
  }
  return [...found.values()];
}

async function groupInfo(page, target) {
  const title = clean((await page.title()).replace(/^\(\d+\+?\)\s*/, '').replace(/\s*\| Facebook$/i, ''));
  const facts = await page.evaluate(() => {
    const visible = e => e.getClientRects().length && !e.closest('[role=feed],[role=article],[role=dialog]');
    const buttons = [...document.querySelectorAll('button,[role=button]')].filter(visible);
    const joined = buttons.some(e => [e.getAttribute('aria-label'), e.innerText].some(
      s => /^(đã tham gia|joined)(?:$|[, .])/i.test(s?.trim())));
    const intro = [...document.querySelectorAll('[role=complementary],aside,[role=main] [dir=auto]')]
      .filter(e => visible(e) && !e.querySelector('[role=feed],[role=article]'))
      .map(e => e.innerText?.trim() || '').filter(s => s.length < 1400 &&
        /không (?:được |cho phép )?(?:đăng|rao bán|quảng cáo)|cấm (?:đăng|bán|quảng cáo)|no (?:ads|advertising|selling)|nội quy nhóm/i.test(s));
    return { joined, intro: [...new Set(intro)].join(' ') };
  });
  if (browserGroup(page.url()).id !== target.id) fail('Facebook đã chuyển sang nhóm khác.');
  return { ...target, name: title, joined: facts.joined, restricted: decide(facts.intro) !== 'continue' };
}
async function checkGroup(page, target) {
  const info = await groupInfo(page, target);
  if (!target.name || clean(target.name).toLowerCase() !== info.name.toLowerCase())
    throw groupError('Tên nhóm trên Facebook không khớp với nhóm đã chọn.');
  if (!info.joined) throw groupError('Chưa xác nhận được tài khoản đã tham gia nhóm.');
  if (info.restricted) throw groupError('Thấy dấu hiệu nhóm hạn chế đăng bán, đã dừng.');
}

// Rebuild only the image. The saved, published caption is immutable here.
async function fromProfile({ db, options, dir, render }) {
  const target = { ...group(options.url), name: clean(options.name) };
  const source = db.history.find(r => r.id === options.source);
  if (!source || source.mode !== 'post' || source.status !== 'posted' ||
      source.groupId !== personalDestination(db.profile).id || db.profile !== options.profile ||
      !target.name || !source.caption || !source.filename || hash(source.caption) !== options.text)
    fail('Không khớp bài gốc đã đăng trên trang cá nhân.');
  if (!db.inbox?.used?.includes(options.photo)) fail('Ảnh chưa được dùng trong lịch sử thư mục.');
  let file;
  for (const f of files(folder(dir), Date.now(), new Set())) {
    if (f.key === options.photo && f.name === source.filename) {
      file = f;
      break;
    }
  }
  if (!file) fail('Ảnh gốc không còn trong thư mục hoặc đã thay đổi.');
  const pic = await render(file, 'auto');
  if (pic.skip) fail(pic.skip);
  const post = { mode: 'post', confirm: true, product: pic.topic, ids: [target.id],
    text: source.caption, usePhoto: false, extra: [pic.url], folderFile: file.name };
  const ready = prepare(post, [target]);
  if (ready.product.title !== source.product || ready.key !== source.key ||
      hash(ready.files[0].buffer) !== options.rendered)
    fail('Sản phẩm, chữ hoặc ảnh có logo khác bài đã đăng. Chưa gửi.');
  return { post, target };
}

// A pending or unconfirmed submission still occupies one destination.
function planGroups({ db, planner, post, target, schedule, save }) {
  const list = [{ target, at: schedule.at }];
  if (schedule.next) {
    const { url, name, at } = schedule.next;
    const other = { ...browserGroup(url), name: clean(name) };
    if (!other.name || other.id === target.id || !Number.isSafeInteger(at) ||
        Math.floor(at / 60000) <= Math.floor(schedule.at / 60000))
      fail('Nhóm thứ hai phải khác nhóm đầu và có giờ đăng riêng sau đó.');
    list.push({ target: other, at });
  }
  const key = prepare(post, [target]).key;
  const used = new Set(db.history.filter(r => r.mode === 'post' && r.key === key &&
    !r.groupId.startsWith('profile:') && ['posted','pending','uncertain','sending'].includes(r.status))
    .map(r => r.groupId));
  if (list.some(item => used.has(item.target.id))) fail('Bài đã được gửi vào nhóm này.');
  if (schedule.limit != null && (!Number.isInteger(schedule.limit) || schedule.limit < 1 ||
      used.size + list.length > schedule.limit)) fail('Vượt số nhóm tối đa cho bài này.');
  for (const item of list) {
    const old = db.groups.find(g => g.id === item.target.id);
    if (old && (old.name !== item.target.name || old.url !== item.target.url))
      fail('Tên hoặc đường dẫn không còn khớp danh sách nhóm đã lưu.');
  }
  const original = db.groups.slice();
  const jobs = [];
  try {
    for (const { target: g, at } of list) {
      if (!db.groups.some(old => old.id === g.id)) db.groups.push(g);
      jobs.push(planner.schedule({ ...post, ids: [g.id], at, awake: true }, g));
    }
    return jobs;
  } catch (error) {
    for (const job of jobs) planner.cancel(job.id);
    db.groups = original;
    save();
    throw error;
  }
}
module.exports = { shortcuts, groupInfo, checkGroup, fromProfile, planGroups };
