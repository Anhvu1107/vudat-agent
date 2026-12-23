'use strict';
const { fail, hash } = require('./store.cjs');

// Only inspect content visible to the signed-in user. No composer, retry or
// message-sending action belongs to this module.
function evidence({ caption, profile, id, direct }) {
  const clean = s => (s || '').normalize('NFC').replace(/[\u200b\ufeff]/g, '').replace(/\s+/g, ' ').trim();
  const visible = e => e.getClientRects().length && !e.closest('[role=textbox]') &&
    (direct || !e.closest('[role=dialog]'));
  const expected = clean(caption);
  const first = expected.slice(0, 42);
  const matching = [...document.querySelectorAll('[dir=auto],[data-ad-preview=message],[role=article]')]
    .filter(e => visible(e) && clean(e.innerText).includes(first));
  const leaf = matching.find(e => !matching.some(x => x !== e && e.contains(x)));
  const status = document.querySelectorAll('h1,h2,[role=heading],[role=tab][aria-selected=true]');
  const states = [...status].filter(visible).map(e => clean(e.innerText))
    .filter(s => /^(?:bài viết của bạn|nội dung của bạn|đang chờ|chờ (?:phê |xét )?duyệt|đã đăng|đã bị từ chối|your content|your posts|pending|published|declined)/i.test(s) && s.length < 75);
  const shortcuts = [];
  for (const a of document.querySelectorAll('a[href*="/groups/"]')) {
    if (!visible(a) || a.closest('[role=article],[role=feed]')) continue;
    const u = new URL(a.href);
    if (u.origin !== location.origin || !u.pathname.startsWith('/groups/' + id + '/')) continue;
    const tail = u.pathname.slice(('/groups/' + id + '/').length).replace(/\/$/, '');
    if (/^(my_[a-z_]+|your_[a-z_]+|pending_posts|member_content|mycontent)$/.test(tail))
      shortcuts.push(tail);
  }
  const result = { states, shortcuts: [...new Set(shortcuts)], found: !!leaf,
    exact: false, owner: false, photo: false, recent: false, pending: false, permalink: '',
    paragraphs: 0, more: false, photoPost: '', publishedControls: false, moderated: false };
  if (!leaf) return result;
  for (let el = leaf; el && el !== document.body; el = el.parentElement) {
    if (el.matches('[role=feed],[role=main],main') || el.querySelectorAll('[data-ad-preview=message]').length > 1) break;
    const text = clean(el.innerText);
    if (text.length > expected.length + 1450) break;
    result.declined ||= /đã (?:bị )?từ chối|post (?:was )?declined/i.test(text);
    result.moderated ||= result.declined || /bài viết (?:này |của bạn )?(?:đang )?chờ|chỉ mình bạn thấy|pending (?:review|approval)|only you can see/i.test(text);
    const buttons = [...el.querySelectorAll('[role=button],button')].filter(visible)
      .flatMap(e => [clean(e.innerText), clean(e.getAttribute('aria-label'))]);
    result.publishedControls ||= buttons.some(t => /^(thích|like|gỡ thích|unlike)$/i.test(t)) &&
      buttons.some(t => /^(bình luận|comment|viết bình luận)$/i.test(t));
    const norm = s => s.replace(/[\s\u200c\u200d\u2060\u00ad]/g, '');
    result.exact ||= norm(text).includes(norm(expected));
    const parts = caption.split(/\n+/).filter(Boolean);
    result.paragraphs = Math.max(result.paragraphs, parts.filter(p => norm(text).includes(norm(p))).length);
    result.more ||= [...el.querySelectorAll('[role=button],button')].some(e =>
      visible(e) && /^(Xem thêm|See more)$/i.test(clean(e.innerText)));
    result.pending ||= /đang chờ (?:phê |xét )?duyệt|pending approval|chờ quản trị viên phê duyệt/i.test(text);
    result.recent ||= /(?:vừa xong|vừa đăng|just now|\b\d{1,2} (phút|giây|mins?|seconds?)\b)/i.test(text);
    result.photo ||= [...el.querySelectorAll('img')].some(i => visible(i) && i.complete &&
      i.naturalWidth > 120 && i.getBoundingClientRect().width >= 120);
    for (const a of el.querySelectorAll('a[href]')) {
      if (!visible(a)) continue;
      const u = new URL(a.href);
      if (u.origin !== location.origin) continue;
      result.owner ||= (u.pathname === '/profile.php' && u.searchParams.get('id') === profile) ||
        u.pathname.replace(/\/$/, '') === '/' + profile ||
        u.pathname.replace(/\/$/, '') === '/groups/' + id + '/user/' + profile ||
        /^\/groups\/\d+\/user\/\d+\/?$/.test(u.pathname) && u.pathname.split('/')[4] === profile;
      const match = u.pathname.match(/^\/groups\/([a-z0-9._-]+)\/(?:posts|permalink)\/(\d+|pfbid[a-z0-9]+)\/?$/i);
      if (match && (match[1] === id || /^\d+$/.test(match[1])))
        result.permalink = 'https://www.facebook.com' + u.pathname;
      if (/^\/photo(?:\.php|\/)?$/.test(u.pathname)) {
        const post = u.searchParams.get('set')?.match(/^gm\.(\d+)$/);
        if (post) result.photoPost = post[1];
      }
    }
    if (el.matches('[role=article]') || result.owner && result.photo && result.permalink) break;
  }
  return result;
}
async function inspectPost(page, db, rowId, target, { checkPending = false } = {}) {
  const row = db.history.find(r => r.id === rowId && r.mode === 'post' && r.groupId === target.id);
  if (!row?.caption || row.caption.length < 42 || hash(row.caption.toLowerCase().replace(/\s+/g, ' ')) !== row.key ||
      !db.profile || (row.batchId && db.delivery?.id === row.batchId && db.delivery?.profile !== db.profile))
    fail('Không khớp bài nhóm cần kiểm tra.');
  const args = { caption: row.caption, profile: db.profile, id: target.id };
  const results = [];
  async function inspect(label) {
    const url = new URL(page.url());
    if (!['https://www.facebook.com','https://web.facebook.com'].includes(url.origin) ||
        !url.pathname.startsWith('/groups/' + target.id + '/')) return;
    if (label === 'my_pending_content' && url.pathname.replace(/\/$/, '') !==
        '/groups/' + target.id + '/my_pending_content') return;
    await page.getByText(row.caption.split('\n')[0], { exact: false }).first()
      .waitFor({ state: 'visible', timeout: 4200 }).catch(() => {});
    await page.waitForTimeout(1200);
    const expected = { ...args, direct: label === 'post' };
    let facts = await page.evaluate(evidence, expected);
    if (facts.found && facts.owner && facts.more && !facts.exact) {
      const message = page.locator('[data-ad-preview=message],[data-ad-comet-preview=message]')
        .filter({ hasText: row.caption.split('\n')[0], visible: true });
      const more = message.getByRole('button', { name: /^(Xem thêm|See more)$/i }).filter({ visible: true });
      if (await more.count() === 1 && !await more.evaluate(e => !!e.closest('a,[role=link]'))) {
        await more.click({ timeout: 2200 }).catch(() => {});
        await page.waitForTimeout(400);
        facts = await page.evaluate(evidence, expected);
      }
    }
    results.push({ label, ...facts });
    return facts;
  }
  const home = await inspect('group');
  if (!home) return results;
  const mine = home.shortcuts.filter(p => /^(my_|your_)/.test(p)).slice(0, 2);
  if (checkPending && !mine.includes('my_pending_content')) mine.push('my_pending_content');
  if (/^\d+$/.test(db.profile)) mine.push('user/' + db.profile);
  for (const tail of mine) {
    await page.goto(target.url + tail + '/', { waitUntil: 'domcontentloaded', timeout: 24000 });
    await page.waitForTimeout(1600);
    const result = await inspect(tail.startsWith('user/') ? 'member' : tail);
    if (!result && !page.url().startsWith(target.url)) break;
  }
  const postId = results.find(r => r.found && r.photo && r.owner && r.photoPost)?.photoPost;
  if (postId) {
    const link = target.url + 'posts/' + postId + '/';
    await page.goto(link, { waitUntil: 'domcontentloaded', timeout: 24000 });
    await page.waitForTimeout(1500);
    const post = await inspect('post');
    if (post?.found && post.owner && new URL(page.url()).pathname === new URL(link).pathname)
      post.permalink = link;
  }
  return results;
}
function confirmedLink(results, target) {
  const direct = results.find(r => r.label === 'post');
  if (!direct || !/^\d+$/.test(direct.photoPost) ||
      direct.permalink !== target.url + 'posts/' + direct.photoPost + '/' ||
      results.some(r => r.found && (r.pending || r.moderated))) return '';
  const verified = label => results.some(r => r.label === label && r.owner && r.exact &&
    r.recent && r.photo && r.found && r.photoPost === direct.photoPost);
  return ['group', 'member', 'post'].every(verified) ? direct.permalink : '';
}
function resolveReceipt(store, target, rowId, results) {
  const { db } = store;
  const link = confirmedLink(results, target);
  const row = db.history.find(r => r.id === rowId && r.groupId === target.id);
  const jobs = db.jobs.filter(j => j.status === 'stopped' && j.mode === 'post' && j.ids.length === 1 &&
    j.ids[0] === target.id && j.key === row?.key && Date.parse(row.date) >= j.at &&
    Date.parse(row.date) - j.at < 180000);
  if (!link || !row?.batchId || row.status !== 'uncertain' || row.mode !== 'post' ||
      db.delivery?.id !== row.batchId || db.delivery.profile !== db.profile ||
      db.delivery.groups.length !== 1 || db.delivery.groups[0].id !== target.id || jobs.length !== 1)
    fail('Chưa đủ bằng chứng để cập nhật lượt đăng. Không gửi lại.');
  const note = 'Đã xác minh bài trên bảng tin nhóm và liên kết trực tiếp. ' + link;
  Object.assign(row, { status: 'posted', note });
  Object.assign(jobs[0], { status: 'done', note });
  if (!db.remotePaused && !db.inbox?.enabled && !db.jobs.some(j => ['queued','working'].includes(j.status)))
    db.paused = false;
  store.save();
  return note;
}
module.exports = { inspectPost, evidence, confirmedLink, resolveReceipt };
