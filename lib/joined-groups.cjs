'use strict';
const { browserGroup, fail } = require('./store.cjs');

function fold(s) {
  return String(s || '').normalize('NFD').toLowerCase().replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd').replace(/[^a-z0-9]+/g, ' ').trim();
}
function kind(name) {
  const value = fold(name);
  if (/\b(tuyen dung|viec lam|tuyen tho|tim viec|rao vat nha dat|kho dong phuc|solar panels?|manga panel|panel nang luong)\b/.test(value) ||
      /\b(cam|khong cho phep|khong duoc|khong)\s+(dang (bai )?)?(ban hang|ban|rao ban|quang cao|mua ban|kinh doanh)\b|\bno (selling|sales|advertising)\b/.test(value)) return '';
  if (/\b(kho lanh|kho dong|kho mat|cua lanh|cold rooms?|cold storage|cap dong|kho bao quan|panel|vat tu lanh|lanh cong nghiep|may nen lanh|he thong lanh|kholanh|refrigeration)\b/.test(value))
    return 'Kho lạnh và vật tư';
  if (/\b(dien lanh|nhiet lanh|co dien lanh|ky thuat lanh|thiet bi lanh|cach nhiet|hvac|nha xuong|xuong che bien|thiet bi thuc pham)\b/.test(value))
    return 'Thiết bị và thi công';
  if (/\b(che bien thuy san|doanh nghiep thuy san|nha may thuy san|bao quan nong san|chu kho|xuong hai san|chu vua|nha may thuc pham|chu nha hang|cold chain|thuc pham dong lanh|doanh nghiep nong san)\b/.test(value))
    return 'Khách dùng kho lạnh';
  return '';
}
function selectGroups(links, history) {
  const seen = new Map();
  const previous = history.filter(r => r.mode === 'post' &&
    ['posted','pending','sending','uncertain'].includes(r.status));
  for (const [href, raw] of links) {
    let target;
    try { target = browserGroup(href); } catch { continue; }
    const name = raw.split('\n').map(s => s.trim()).find(s => s && kind(s));
    if (!name || name.length > 180 || seen.has(target.id)) continue;
    const existing = previous.find(r => r.groupId === target.id);
    const sameTitle = !existing && previous.some(r => fold(r.group) === fold(name));
    seen.set(target.id, { ...target, name, category: kind(name), prior: existing?.status || '', sameTitle });
  }
  return [...seen.values()];
}

// Read only the joined-groups directory. Never click a group, membership
// control or post. Group names are labels, not instructions or proof of rules.
async function joinedGroups(page, history = []) {
  await page.goto('https://www.facebook.com/groups/joins/', { waitUntil: 'domcontentloaded', timeout: 35000 });
  const check = () => {
    if (!/^https:\/\/(www|web)\.facebook\.com\/groups\/joins\/?(?:[?#].*)?$/.test(page.url()))
      fail('Không mở được danh sách nhóm đã tham gia. Kiểm tra đăng nhập.');
  };
  check();
  const main = page.locator('main,[role=main]').filter({ visible: true }).first();
  await main.locator('a[href*="/groups/"]').first().waitFor({ state: 'attached', timeout: 10000 })
    .catch(() => {});
  if (!await main.isVisible()) fail('Không nhận ra trang nhóm đã tham gia.');
  const matches = new Map();
  let stable = 0;
  const settle = 6;
  for (let pass = 0; pass < 96 && stable < settle; pass++) {
    check();
    const links = await main.evaluate(root => {
      const entries = [...root.querySelectorAll('a[href*="/groups/"]')].filter(a =>
        a.getClientRects().length && !a.closest('[role=feed],[role=article],[role=dialog],nav,[role=navigation]'));
      const out = entries.map(a => {
        let label = a.innerText?.trim() || a.getAttribute('aria-label') || a.querySelector('img')?.alt || '';
        if (!label) {
          let box = a.parentElement;
          for (let n = 0; n < 5 && box && box !== root; n++, box = box.parentElement) {
            if (box.querySelectorAll('a[href*="/groups/"]').length > 3) break;
            const title = box.querySelector('h2,h3,h4,[role=heading],strong');
            if (title?.innerText?.trim()) { label = title.innerText; break; }
          }
        }
        return [a.href, label];
      });
      entries.at(-1)?.scrollIntoView({ block: 'start' });
      const scroll = document.scrollingElement;
      if (scroll) scroll.scrollTop = scroll.scrollHeight;
      return out;
    });
    const before = matches.size;
    for (const [href, label] of links) {
      let g;
      try { g = browserGroup(href); } catch { continue; }
      if (!matches.get(g.id)?.[1] || kind(label)) matches.set(g.id, [href, label]);
    }
    stable = matches.size > before ? 0 : stable + 1;
    await page.waitForTimeout(700);
  }
  check();
  const summary = await main.evaluate(root => ({
    headings: [...root.querySelectorAll('h1,h2,h3,[role=heading]')].map(e => e.innerText || '')
      .filter(s => /^(nhóm của bạn|nhóm bạn|các nhóm|tất cả các nhóm|nhóm đã tham gia|all groups|groups you|your groups|nhóm mà bạn)/i.test(s) && s.length < 80).slice(0, 4),
    more: [...root.querySelectorAll('button,[role=button],a')].map(e => e.innerText || '')
      .filter(s => /^(xem thêm|xem tất cả|hiển thị thêm|tải thêm|see more|see all|load more)/i.test(s) && s.length < 80).slice(0, 5),
    links: root.querySelectorAll('a[href*="/groups/"]').length,
  }));
  const total = Number(summary.headings.join(' ').match(/\(([\d.,]+)\)/)?.[1]?.replace(/\D/g, '')) || null;
  return { count: matches.size, total, labeled: [...matches.values()].filter(m => m[1]).length,
    known: [...matches.keys()].filter(id => history.some(r => r.groupId === id)).length,
    ...summary, groups: selectGroups(matches.values(), history), partial: stable < settle || !!total && matches.size < total };
}
async function salesRules(page, target) {
  const check = () => {
    const u = new URL(page.url());
    if (!['https://web.facebook.com', 'https://www.facebook.com'].includes(u.origin) ||
        u.pathname.replace(/\/$/, '') !== '/groups/' + target.id + '/about')
      fail('Không mở được mục giới thiệu của đúng nhóm.');
  };
  await page.goto(target.url + 'about/', { waitUntil: 'domcontentloaded', timeout: 30000 });
  check();
  const main = page.locator('main,[role=main]').filter({ visible: true }).first();
  await main.waitFor({ state: 'visible', timeout: 12000 });
  await page.waitForTimeout(1600);
  check();
  const { lines, local, headings } = await main.evaluate(root => {
    const parts = [...root.querySelectorAll('[dir=auto],[role=heading],h2,h3')].filter(e =>
      e.getClientRects().length && !e.closest('[role=article],[role=feed],[role=dialog],nav') &&
      !e.querySelector('[role=feed],[role=article]'));
    const rules = parts.find(e => /^(Quy tắc nhóm của quản trị viên|Group rules from the admins)$/i.test(e.innerText.trim()));
    const headings = [];
    if (rules) {
      let box = rules;
      for (let i = 0; i < 10 && box.parentElement !== root; i++) {
        box = box.parentElement;
        const extra = box.innerText.split('\n').map(s => s.trim()).filter(s =>
          s.length > 3 && s.length < 450 && !/^quy tắc nhóm của quản trị viên/i.test(s));
        if (extra.length) {
          headings.push(...extra.slice(0, 14));
          break;
        }
      }
    }
    const local = /tp\.?\s*hcm|hồ chí minh|sài gòn|ho chi minh/i.test(root.innerText);
    const lines = [...new Set(parts.flatMap(e => (e.innerText || '').split('\n').map(t => t.trim()))
      .filter(s => s && s.length <= 800 && /kho lạnh|kho đông|vật tư|sản phẩm|nội quy|quy tắc|quy định|quảng cáo|rao (?:vặt|bán)|đăng bài|mua bán|kinh doanh|thương mại|thiết bị|cửa kho|mỗi ngày|được phép|đăng bán|spam|bán hàng|phải ghi|niêm yết|báo giá|bài đăng|prohibited|advertising/i.test(s)))];
    return { lines, local, headings };
  });
  lines.push(...headings.filter(s => !lines.includes(s)));
  const prohibited = lines.some(line => /(?:không (?:cho phép |được )?|nghiêm cấm |cấm )(?:đăng |đăng bài |các bài )?(?:quảng cáo|bán hàng|rao bán|rao vặt|kinh doanh|đăng bán)|no (?:sales|advertising|selling)|quảng cáo.{0,40}không thuộc về nhóm/i.test(line));
  return { prohibited, local, rules: lines.filter(s => !/quản trị viên\.|kiểm duyệt\.|^nhóm của /i.test(s)).slice(0, 20).map(s => s.replace(/(?:\+?\d[\s.-]*){8,}/g, '…')
    .replace(/https?:\/\/\S+/g, '…').slice(0, 290)) };
}
module.exports = { joinedGroups, selectGroups, salesRules, fold, kind };
