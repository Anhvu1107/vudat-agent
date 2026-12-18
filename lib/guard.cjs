'use strict';
const { fail } = require('./store.cjs');

// Compare stable profile identifiers. A display name can belong to multiple people.
function profileKey(input) {
  const value = String(input || '').trim();
  if (!value) return '';
  let id = value;
  if (/^(?:https?:|www\.|facebook\.com\/|\/)/i.test(value)) {
    let url;
    try {
      url = new URL(
        value.replace(/^(www\.|facebook\.com\/)/, 'https://$1'),
        'https://www.facebook.com/'
      );
    } catch {
      return '';
    }
    if (
      !['www.facebook.com', 'm.facebook.com', 'facebook.com'].includes(url.hostname) ||
      url.protocol !== 'https:'
    )
      return '';
    const slug = url.pathname.replace(/^\/|\/$/g, '');
    id =
      slug === 'profile.php'
        ? url.searchParams.get('id')
        : slug.match(/^(?:groups\/[^/]+\/user|people\/[^/]+)\/(\d+)$/)?.[1] || slug;
  }
  if (
    !id ||
    !/^[\w.]{3,100}$/.test(id) ||
    /^(?:groups|profile\.php|me|settings|login|home|photos|watch|reel|marketplace|events|stories|pages|friends|help|notifications|feed|\.+)$/i.test(
      id
    )
  )
    return '';
  return id.toLowerCase();
}
function requireProfile(input) {
  const key = profileKey(input);
  if (!key) fail('Vào Lịch đăng, lưu đường dẫn trang cá nhân hoặc ID Facebook để đối chiếu người đăng.');
  return key;
}
async function checkAuthor(dialog, expected) {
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
module.exports = { profileKey, requireProfile, checkAuthor, requireEmptyMedia, verifyMedia };
