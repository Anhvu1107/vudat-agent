'use strict';
const { fail } = require('./store.cjs');

const { profileKey, requireProfile, isProfileHome, personalDestination } = require('./profile.cjs');

// Facebook can omit the author's link in the personal composer. Require the
// exact profile URL, owner controls, heading and the same photo in both headers.
async function readProfileIdentity(page, expected) {
  if (!isProfileHome(page.url(), personalDestination(expected)))
    fail('Trang cá nhân không còn khớp người đăng.');
  const identity = await page.evaluate(() => {
    const visible = e => e.getClientRects().length && getComputedStyle(e).visibility !== 'hidden';
    const clean = s => (s || '').normalize('NFC').replace(/[\u200b\ufeff]/g, '').trim();
    const outside = selector => [...document.querySelectorAll(selector)]
      .filter(e => visible(e) && !e.closest('[role=dialog],[role=article],[role=feed]'));
    const edit = outside('button,[role=button],a[href]').filter(e =>
      [e.innerText, e.getAttribute('aria-label')].some(s =>
        /^(chỉnh sửa trang cá nhân|edit profile)$/i.test(clean(s))));
    if (edit.length !== 1) return 'quyền chỉnh sửa trang cá nhân';
    const editY = edit[0].getBoundingClientRect().top;
    const prominent = e => {
      const b = e.getBoundingClientRect(), style = getComputedStyle(e);
      return b.height >= 21 && b.height <= 100 && b.width > 20 &&
        Math.abs(b.top - editY) <= 160 && parseFloat(style.fontSize) >= 23 &&
        parseInt(style.fontWeight, 10) >= 600 &&
        /^[^\r\n]{2,110}$/.test(clean(e.innerText));
    };
    const headers = outside('h1,h2,[role=heading],span').filter(prominent);
    const heading = new Map(headers.map(e => [clean(e.innerText), e]));
    if (heading.size !== 1) return 'tiêu đề trang cá nhân (' + heading.size + ')';
    const [name] = heading.keys();
    const title = heading.get(name).getBoundingClientRect();
    const avatars = outside('img,svg image').filter(e => {
      const rect = e.getBoundingClientRect();
      return rect.width >= 80 && Math.abs(rect.width - rect.height) <= 3 &&
        Math.abs(rect.top - title.top) <= 235 && Math.abs(rect.left - title.left) <= 470;
    });
    return { name, avatars: avatars.map(e => e.currentSrc || e.src || e.href?.baseVal || e.getAttribute('href')) };
  });
  if (typeof identity === 'string') fail('Không xác minh được ' + identity + '. Đã dừng trước khi gửi.');
  if (!isProfileHome(page.url(), personalDestination(expected))) fail('Đã rời trang cá nhân.');
  return { ...identity, profile: requireProfile(expected) };
}
async function matchHeader(dialog, identity) {
  const reason = await dialog.evaluate((root, { name, avatars }) => {
    const visible = e => e.getClientRects().length && getComputedStyle(e).visibility !== 'hidden';
    const clean = s => (s || '').normalize('NFC').replace(/[\u200b\ufeff]/g, '').trim();
    const editor = root.querySelector('[contenteditable=true]');
    const before = e => editor && visible(e) && !e.contains(editor) &&
      !!(e.compareDocumentPosition(editor) & Node.DOCUMENT_POSITION_FOLLOWING);
    const names = [...root.querySelectorAll('span,div,strong,b')].filter(e =>
      before(e) && !e.closest('[role=button]') && clean(e.innerText) === name);
    if (!names.length) return 'tên ở đầu khung soạn';
    const photo = e => {
      try {
        const u = new URL(typeof e === 'string' ? e : e.currentSrc || e.src || e.href?.baseVal || e.getAttribute('href'));
        if (u.protocol !== 'https:' || !/(^|\.)fbcdn\.net$/i.test(u.hostname)) return '';
        const file = u.pathname.split('/').pop();
        return /^\d+_\d+_\d+.*\.(jpe?g|png|webp)$/i.test(file) ? file : '';
      } catch { return ''; }
    };
    const icons = [...root.querySelectorAll('img,svg image')].filter(before)
      .filter(e => e.getBoundingClientRect().width >= 28).map(photo).filter(Boolean);
    if (icons.length !== 1) return 'ảnh đại diện trong khung soạn';
    const unique = new Set(avatars.map(photo).filter(Boolean));
    if (unique.size !== 1 || !unique.has(icons[0])) return 'ảnh đại diện của chủ trang';
    return '';
  }, identity);
  if (reason) fail('Không xác minh được ' + reason + '. Đã dừng trước khi gửi.');
}
async function checkAuthor(dialog, expected, personal = false, owner = null) {
  const links = await dialog.evaluate((root) => {
    const editor = root.querySelector('[contenteditable="true"]');
    return [...root.querySelectorAll('a[href]')]
      .filter(
        (a) =>
          a.getClientRects().length &&
          editor &&
          a.compareDocumentPosition(editor) & Node.DOCUMENT_POSITION_FOLLOWING &&
          !a.closest('[role="textbox"]')
      )
      .map((a) => a.href);
  });
  const ids = new Set(links.map(profileKey).filter(Boolean));
  if (!links.length) {
    if (personal) return matchHeader(dialog, await readProfileIdentity(dialog.page(), expected));
    if (owner && owner.profile === requireProfile(expected)) return matchHeader(dialog, owner);
  }
  if (ids.size !== 1)
    fail('Không xác định được duy nhất một tài khoản trong tiêu đề bài. Đã dừng trước khi đăng.');
  if (!ids.has(requireProfile(expected)))
    fail('Tài khoản trong khung soạn khác nick đã lưu. Hãy kiểm tra người đăng.');
}
async function inspectMedia(dialog) {
  return dialog.evaluate((root) => {
    const visible = (e) => e.getClientRects().length > 0 && getComputedStyle(e).visibility !== 'hidden';
    const files = [...root.querySelectorAll('input[type=file]')].flatMap((i) =>
      Array.from(i.files || [], (f) => [f.name, f.size])
    );
    const media = [
      ...root.querySelectorAll('img,video,canvas,svg image,[style*="background-image"]'),
    ].filter((el) => {
      if (!visible(el)) return false;
      if (
        el.closest('a[href], [role="heading"]') &&
        /(?:avatar|profile picture|ảnh đại diện)/i.test(
          el.getAttribute('alt') || el.closest('a')?.getAttribute('aria-label') || ''
        )
      )
        return false;
      const box = el.getBoundingClientRect();
      return (
        el.tagName === 'VIDEO' || el.src?.startsWith('blob:') || (box.width >= 48 && box.height >= 44)
      );
    });
    const remove = [...root.querySelectorAll('button,[role="button"]')].some(
      (el) =>
        visible(el) &&
        /^(?:remove (?:photo|image|video|attachment)|(?:xóa|gỡ) (?:ảnh|video|tệp đính kèm))/i.test(
          el.getAttribute('aria-label') || el.innerText
        )
    );
    return {
      files,
      remove,
      media: media.map((el) => ({
        src: el.currentSrc || el.src || el.getAttribute('href') || el.style.backgroundImage || '',
        ready: el.tagName === 'IMG' && el.complete && el.naturalWidth > 0,
      })),
    };
  });
}
async function requireEmptyMedia(dialog) {
  const data = await inspectMedia(dialog);
  if (data.media.length || data.files.length || data.remove)
    fail('Khung soạn đã có ảnh, tệp cũ hoặc hình chưa rõ nguồn. Đã dừng để tránh đăng kèm.');
}
async function verifyMedia(dialog, files, confirmed) {
  const data = await inspectMedia(dialog);
  if (!files.length) {
    if (data.files.length || data.media.length || data.remove) fail('Có tệp ngoài dự kiến. Đã dừng.');
    return [];
  }
  if (
    data.files.length &&
    JSON.stringify(data.files) !== JSON.stringify(files.map((f) => [f.name, f.buffer.length]))
  )
    fail('Tệp trong bản nháp đã thay đổi.');
  if (data.media.length > files.length) fail('Có ảnh thừa trong bài. Không thể xác minh ảnh.');
  if (data.media.length !== files.length || data.media.some((i) => !i.ready || !i.src)) {
    if (confirmed) fail('Thiếu ảnh trong bản nháp.');
    return false;
  }
  const sources = data.media.map((i) => i.src);
  if (confirmed && JSON.stringify(sources) !== JSON.stringify(confirmed))
    fail('Ảnh đã thay đổi trong lúc chờ. Kiểm tra lại bản nháp.');
  return sources;
}
module.exports = { profileKey, requireProfile, checkAuthor, readProfileIdentity, requireEmptyMedia, verifyMedia };
