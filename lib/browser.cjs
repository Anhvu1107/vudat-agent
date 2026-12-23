'use strict';
const { browserGroup, fail } = require('./store.cjs');
const { isProfileHome, personalDestination } = require('./profile.cjs');
const { requireEmptyMedia, verifyMedia, checkAuthor, readProfileIdentity } = require('./guard.cjs');
const { checkGroup } = require('./group-once.cjs');
const { groupError } = require('./post-recovery.cjs');
const delay = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const normalize = (s) =>
  s
    .normalize('NFC')
    .replace(/[\u200b\ufeff]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
const restriction =
  /tạm thời bị chặn|bạn đã bị chặn|bạn đang bị hạn chế|chúng tôi giới hạn|không thể đăng bài|hoạt động bất thường|xác minh (?:danh tính|tài khoản)|temporarily blocked|we limit how often|confirm your identity|account (?:has been )?restricted|you can.t post|try again later|tài khoản của bạn đã bị khóa/i;
function checkTarget(page, g, demoURL) {
  if (page.isClosed()) fail('Tab đã đóng.');
  const dest = page.url();
  if (demoURL) {
    if (dest !== demoURL) fail('Đã rời môi trường thử.');
    return;
  }
  if (g.kind === 'profile') {
    if (!isProfileHome(dest, g)) fail('Trang đang mở không khớp với trang cá nhân đã lưu.');
    return;
  }
  if (browserGroup(dest).id !== g.id)
    throw groupError('Đường dẫn đã chuyển sang nhóm khác. Hãy lưu đường dẫn cuối cùng của nhóm.');
}
async function checkPage(page, g, demoURL) {
  checkTarget(page, g, demoURL);
  const unsafe = await page.evaluate((regex) => {
    const el = document.querySelector(
      'input[type=password],iframe[src*="captcha"],[id*="captcha_response"]'
    );
    if (el && el.getClientRects().length) return true;
    return [
      ...document.querySelectorAll('[role=alert],[role=alertdialog],[role=dialog],h1,h2,[role=status]'),
    ].some((e) => e.getClientRects().length && new RegExp(regex, 'i').test(e.innerText));
  }, restriction.source);
  if (unsafe) fail('Facebook có thông báo hạn chế hoặc cần xác minh. Hãy kiểm tra trực tiếp.');
}
async function waitFor(probe, message, stop, ms = 10000) {
  const start = Date.now();
  while (Date.now() - start < ms) {
    stop();
    const result = await probe();
    if (result) return result;
    await delay(220);
  }
  throw groupError(message, true);
}
async function onlyVisible(locator) {
  const all = await locator.all(),
    visible = [];
  for (const l of all) if (await l.isVisible()) visible.push(l);
  return visible.length === 1 ? visible[0] : null;
}
async function entry(page) {
  const open =
    /^(?:bạn viết gì đi|hãy viết gì đó|viết gì đó|bạn đang nghĩ gì|tạo bài viết|write something|what.s on your mind|create (?:a )?post)(?:[.?!…,\s].*)?$/i;
  const main = page.locator('body');
  const exact = main.getByRole('button', { name: open }).filter({ visible: true });
  if ((await exact.count()) === 1) return exact.first();
  const span = main.getByText(open).filter({ visible: true });
  if ((await span.count()) === 1) return span.first();
  return null;
}
async function attach(dialog, files, stop) {
  await requireEmptyMedia(dialog);
  if (!files.length) return [];
  const inputs = dialog.locator('input[type=file]');
  async function choose() {
    for (const input of await inputs.all()) {
      if (
        /image|\.jpg|\.png/i.test((await input.getAttribute('accept')) || '') &&
        (files.length === 1 || (await input.evaluate((e) => e.multiple)))
      )
        return input;
    }
  }
  let field = await choose();
  if (!field) {
    const button = await onlyVisible(
      dialog.getByRole('button', {
        name: /^(?:ảnh\/video|photo\/video|thêm ảnh\/video|add photos\/videos|ảnh hoặc video)$/i,
      })
    );
    if (!button) throw groupError('Không tìm thấy nút tải ảnh. Đã dừng trước khi gửi.', true);
    stop();
    await button.click({ timeout: 3500 });
    field = await waitFor(choose, 'Không xác định được ô chọn ảnh trong bài.', stop, 5000);
  }
  stop();
  await requireEmptyMedia(dialog);
  await field.setInputFiles(files, { timeout: 8000 });
  return waitFor(
    async () => {
      await checkUploadError(dialog);
      return verifyMedia(dialog, files);
    },
    'Chưa xác minh được ảnh tải lên. Đã dừng trước khi gửi.',
    stop,
    24000
  );
}
async function verify(dialog, box, post, count) {
  if (!(await dialog.isVisible()) || !(await box.isVisible())) fail('Hộp soạn thảo đã thay đổi.');
  if (normalize(await box.innerText({ timeout: 2000 })) !== normalize(post.text))
    fail('Nội dung trong khung soạn không khớp, đã dừng.');
  await verifyMedia(dialog, post.files, count);
  await checkUploadError(dialog);
}
async function checkUploadError(dialog) {
  const error = await dialog
    .getByText(
      /tải lên không thành công|không tải được|không thể tải file của bạn lên|không hỗ trợ định dạng của file|lỗi tải|failed to upload|couldn.t upload|upload failed/i
    )
    .first()
    .isVisible();
  if (error) throw groupError('Không tải được ảnh, đã dừng.', true);
}
async function profileAudience(dialog) {
  const items = await dialog.evaluate(root => [...root.querySelectorAll(
    'button,[role="button"],[role="combobox"],[aria-haspopup]'
  )].filter(e => e.getClientRects().length && !e.closest('[contenteditable=true]'))
    .map(e => [e.innerText || '', e.getAttribute('aria-label') || '']));
  const audiences = new Set();
  for (const pair of items) {
    for (const value of pair) {
      const match = normalize(value).match(/(?:^|[:·,] |đang chia sẻ với |sharing with )(Công khai|Bạn bè|Chỉ mình tôi|Public|Friends|Only me)\.?$/i);
      if (match) audiences.add(match[1]);
    }
  }
  if (audiences.size !== 1) fail('Chưa xác định được đối tượng xem của bài cá nhân.');
  return [...audiences][0];
}
// Some timeline layouts insert the new photo post without a success toast.
// Require matching visible copy, a photo link and our own byline in the same card.
async function timelinePhoto(page, post) {
  if (post.files.length !== 1 || post.text.length < 75) return '';
  return page.evaluate(({ text, profile }) => {
    const visible = e => e.getClientRects().length && !e.closest('[role=dialog],[role=textbox]');
    const clean = s => s.normalize('NFC').replace(/[\u200b\ufeff]/g, '').replace(/\s+/g, ' ').trim();
    const links = [...document.querySelectorAll('a[href*="/photo"]')].filter(visible);
    for (const a of links) {
      const url = new URL(a.href);
      const id = url.searchParams.get('fbid');
      if (!/^\d+$/.test(id) || url.origin !== location.origin || !/^\/photo(?:\.php|\/)?$/.test(url.pathname)) continue;
      if (![...a.querySelectorAll('img')].some(i => visible(i) && i.complete && i.naturalWidth >= 120)) continue;
      for (let el = a.parentElement; el && el !== document.body; el = el.parentElement) {
        if (el.matches('[role=feed],[role=main],main') || el.querySelectorAll('a[href*="/photo"]').length > 1) break;
        const body = clean(el.innerText || '');
        if (body.length > text.length + 1500) break;
        if (!body.includes(text.slice(0, 90))) continue;
        const own = [...el.querySelectorAll('a[href]')].some(link => {
          if (!visible(link)) return false;
          const u = new URL(link.href);
          return u.origin === location.origin && (u.pathname === '/profile.php' ?
            u.searchParams.get('id') === profile : u.pathname.replace(/^\/|\/$/g, '').toLowerCase() === profile);
        });
        if (own) return 'https://www.facebook.com/photo/?fbid=' + id;
      }
    }
    return '';
  }, { text: normalize(post.text), profile: post.profile });
}
async function verifiedOwner(page, expected) {
  const profile = personalDestination(expected);
  await page.goto(profile.url, { waitUntil: 'domcontentloaded', timeout: 35000 });
  await checkPage(page, profile);
  const edit = /^(chỉnh sửa trang cá nhân|edit profile)$/i;
  await page.getByRole('button', { name: edit }).or(page.getByText(edit))
    .or(page.getByRole('link', { name: edit })).filter({ visible: true }).first()
    .waitFor({ state: 'visible', timeout: 25000 });
  await checkPage(page, profile);
  return readProfileIdentity(page, expected);
}
async function operate({
  page,
  g,
  post,
  mode,
  demoURL,
  stop,
  event,
  mark,
  vision,
  timeout = 11000,
  useOpenTab = false,
  requireAudience = false,
  expectedAudience = null,
  verifyGroup = false,
  verifyReceipt = null,
}) {
  const personal = g.kind === 'profile';
  let owner;
  if (verifyGroup) {
    if (personal || mode !== 'post' || useOpenTab || demoURL) fail('Cần đúng một nhóm thật đã chọn.');
    event('Đang kiểm tra người đăng trên trang cá nhân');
    owner = await verifiedOwner(page, post.profile);
    stop();
  }
  if (personal && (personalDestination(post.profile).id !== g.id || !isProfileHome(g.url, g)))
    fail('Chỉ được đăng lên trang cá nhân trùng với người đăng đã lưu.');
  event(personal ? 'Đang mở trang cá nhân' : useOpenTab ? 'Đang kiểm tra nhóm đã chọn' : 'Đang mở nhóm');
  if (useOpenTab) {
    if (mode !== 'draft' || demoURL) fail('Tab có sẵn chỉ được dùng để điền nháp.');
  } else await page.goto(demoURL || g.url, { waitUntil: 'domcontentloaded', timeout: 35000 });
  await checkPage(page, g, demoURL);
  if (vision) {
    event('Đang đọc màn hình trên máy');
    await vision.scan(page);
    stop();
  }
  let checkedPixels = false;
  const start = await waitFor(
    async () => {
      const direct = await entry(page);
      if (direct) return direct;
      if (vision && !checkedPixels) {
        checkedPixels = true;
        event('Đang tìm nút tạo bài bằng hình ảnh');
        return vision.locate(page, stop);
      }
    },
    'Không thấy ô “Bạn viết gì đi…”. Hãy kiểm tra đăng nhập, quyền đăng và ngôn ngữ.',
    stop,
    timeout
  );
  await checkPage(page, g, demoURL);
  if (await page.getByRole('dialog').locator('[contenteditable=true]:visible').count())
    throw groupError('Có khung soạn mở sẵn. Bạn kiểm tra bản nháp cũ trước nhé.');
  if (requireAudience && await timelinePhoto(page, post))
    fail('Trang cá nhân đã có bài với nội dung này. Không đăng lại.');
  if (verifyGroup) {
    await checkGroup(page, g);
    event('Đã khớp nhóm và tư cách thành viên · ' + g.name);
  }
  if (
    await start.evaluate(
      (e) => !!e.closest('[role=article],[role=dialog],[role=feed] [data-ad-preview]')
    )
  )
    throw groupError('Không xác định được ô tạo bài của nhóm.');
  stop();
  await start.click({ timeout: 5000 });
  const editor = '[role=textbox][contenteditable=true],[contenteditable=true][data-lexical-editor=true]';
  const action = personal ? /^(đăng|post)$/i :
    /^(đăng|post|gửi để xét duyệt|submit for approval)$/i;
  const composer = page
    .getByRole('dialog')
    .filter({ has: page.locator(editor) })
    .filter({
      has: page.getByRole('button', { name: action }),
    });
  const dialog = await waitFor(
    () => onlyVisible(composer),
    'Không nhận ra cửa sổ tạo bài viết, đã dừng.',
    stop,
    timeout
  );
  const box = await onlyVisible(dialog.locator(editor));
  if (!box || normalize(await box.innerText()))
    throw groupError('Khung soạn không trống hoặc có nhiều ô nhập. Giữ nguyên bản nháp cũ.');
  if (mode === 'post' || personal) await checkAuthor(dialog, post.profile, personal, owner);
  const audience = requireAudience ? await profileAudience(dialog) : '';
  if (audience) event('Đối tượng xem trên Facebook · ' + audience);
  if (expectedAudience && audience !== expectedAudience)
    fail('Đối tượng xem khác với lúc duyệt. Đã dừng, không đổi quyền riêng tư.');
  await requireEmptyMedia(dialog);
  event('Đang điền nội dung');
  await checkPage(page, g, demoURL);
  stop();
  await box.click({ timeout: 3000 });
  if (!(await box.evaluate((el) => el.contains(document.activeElement))))
    fail('Con trỏ không ở ô soạn bài.');
  await page.keyboard.insertText(post.text);
  await waitFor(
    async () => normalize(await box.innerText({ timeout: 1000 })) === normalize(post.text),
    'Chưa điền được đúng nội dung bài.',
    stop,
    3200
  );
  if (post.files.length) event('Đang kiểm tra ' + post.files.length + ' ảnh');
  const count = await attach(dialog, post.files, stop);
  await verify(dialog, box, post, count);
  await checkPage(page, g, demoURL);
  stop();
  if (mode === 'draft') event('Đang kiểm tra bản nháp và trạng thái nút Đăng');
  const submit = await waitFor(
    async () => {
      if (mode === 'draft') await checkUploadError(dialog);
      if (await dialog.locator('[role=progressbar]:visible,[aria-busy=true]:visible').count())
        return false;
      const b = await onlyVisible(
        dialog.getByRole('button', { name: action })
      );
      return b && (await b.isEnabled()) ? b : null;
    },
    'Chưa thể xác nhận nút Đăng hoặc ảnh vẫn đang tải.',
    stop,
    timeout
  );
  if (mode === 'draft') {
    await checkPage(page, g, demoURL);
    if (personal) await checkAuthor(dialog, post.profile, true);
    await verify(dialog, box, post, count);
    stop();
    return ['draft', 'Đã kiểm tra nội dung và nút Đăng trên Facebook. Chưa bấm Đăng.'];
  }
  await delay(mode === 'demo' ? 200 : 700);
  if (vision) {
    event('Đang kiểm tra cảnh báo trên màn hình');
    await vision.scan(page);
    stop();
  }
  await checkPage(page, g, demoURL);
  await verify(dialog, box, post, count);
  if (await dialog.locator('[role=progressbar]:visible,[aria-busy=true]:visible').count())
    fail('Ảnh vẫn đang tải. Đã dừng.');
  const alerts = page.locator('[role=alert]:visible, [role=status]:visible, [role=alertdialog]:visible' +
    (verifyGroup ? ', [role=dialog]:visible:not(:has([contenteditable=true]))' : ''));
  const prev = new Set((await alerts.allInnerTexts()).map(normalize));
  if (mode === 'post') await checkAuthor(dialog, post.profile, personal, owner);
  if (verifyGroup) await checkGroup(page, g);
  if (audience && await profileAudience(dialog) !== audience) fail('Đối tượng xem đã thay đổi.');
  checkTarget(page, g, demoURL);
  stop();
  mark();
  await submit.click({ timeout: 4500 });
  event(mode === 'demo' ? 'Đang kiểm tra mô phỏng' : 'Đang chờ Facebook xác nhận');
  const audienceNote = audience ? ' Đối tượng xem · ' + audience : '';
  const missing = 'Chưa có thông báo xác nhận rõ ràng. Cần kiểm tra nơi đăng.';
  return waitFor(
    async () => {
      await checkPage(page, g, demoURL);
      const current = (await alerts.allInnerTexts())
        .map(normalize)
        .filter((t) => t && !prev.has(t))
        .join(' ');
      if (
        /chờ (?:phê |xét )?duyệt|gửi (?:cho|đến) quản trị viên|đã (?:được )?gửi .{0,80}(?:phê duyệt|xét duyệt|quản trị viên)|quản trị viên .{0,50}cần phê duyệt|pending approval|submitted for approval|pending admin/i.test(
          current
        )
      )
        return ['pending', 'Facebook báo bài đang chờ quản trị viên duyệt.'];
      if (await dialog.isVisible()) return false;
      if (requireAudience) {
        const link = await timelinePhoto(page, post);
        if (link) return ['posted', 'Đã thấy bài và ảnh trên trang cá nhân.' + audienceNote + '\n' + link];
      }
      if (
        /đã đăng bài viết|bài viết (?:của bạn )?(?:vừa |đã )?(?:được đăng|đã đăng)|your post (?:was |has been |is )?(?:published|posted|live)|post (?:was )?(?:published|posted|shared)/i.test(
          current
        )
      )
        return ['posted', 'Facebook đã xác nhận đăng bài.' + audienceNote];
      return false;
    },
    missing,
    stop,
    verifyGroup ? Math.max(20000, timeout) : timeout
  ).catch(async error => {
    if (error.message !== missing || !verifyGroup || !verifyReceipt) throw error;
    stop();
    await checkPage(page, g, demoURL);
    if (await dialog.isVisible()) throw error;
    event('Đang đối chiếu bài trên nhóm, trang thành viên và liên kết trực tiếp');
    const link = await verifyReceipt();
    if (!link) throw error;
    return ['posted', 'Đã xác minh bài trên nhóm và liên kết trực tiếp. ' + link];
  });
}
module.exports = { operate, checkTarget, checkPage, verifiedOwner };
