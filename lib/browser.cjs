'use strict';
const { group, fail } = require('./store.cjs');
const { requireEmptyMedia, verifyMedia, checkAuthor } = require('./guard.cjs');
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
  if (!dest.startsWith('https://www.facebook.com/groups/'))
    fail('Không ở trang nhóm. Hãy tự đăng nhập hoặc kiểm tra cảnh báo Facebook.');
  if (group(dest).id !== g.id)
    fail('Đường dẫn đã chuyển sang nhóm khác. Hãy lưu đường dẫn cuối cùng của nhóm.');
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
  fail(message);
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
    if (!button) fail('Không tìm thấy nút tải ảnh. Đã dừng trước khi gửi.');
    stop();
    await button.click({ timeout: 3500 });
    field = await waitFor(choose, 'Không xác định được ô chọn ảnh trong bài.', stop, 5000);
  }
  stop();
  await requireEmptyMedia(dialog);
  await field.setInputFiles(files, { timeout: 8000 });
  return waitFor(
    () => verifyMedia(dialog, files),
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
  const error = await dialog
    .getByText(
      /tải lên không thành công|không tải được|lỗi tải|failed to upload|couldn.t upload|upload failed/i
    )
    .first()
    .isVisible();
  if (error) fail('Không tải được ảnh, đã dừng.');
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
}) {
  event(useOpenTab ? 'Đang kiểm tra nhóm đã chọn' : 'Đang mở nhóm');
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
    fail('Có khung soạn mở sẵn. Bạn kiểm tra bản nháp cũ trước nhé.');
  if (
    await start.evaluate(
      (e) => !!e.closest('[role=article],[role=dialog],[role=feed] [data-ad-preview]')
    )
  )
    fail('Không xác định được ô tạo bài của nhóm.');
  stop();
  await start.click({ timeout: 5000 });
  const editor = '[role=textbox][contenteditable=true],[contenteditable=true][data-lexical-editor=true]';
  const composer = page
    .getByRole('dialog')
    .filter({ has: page.locator(editor) })
    .filter({
      has: page.getByRole('button', { name: /^(đăng|post|gửi để xét duyệt|submit for approval)$/i }),
    });
  const dialog = await waitFor(
    () => onlyVisible(composer),
    'Không nhận ra cửa sổ tạo bài viết, đã dừng.',
    stop,
    timeout
  );
  const box = await onlyVisible(dialog.locator(editor));
  if (!box || normalize(await box.innerText()))
    fail('Khung soạn không trống hoặc có nhiều ô nhập. Giữ nguyên bản nháp cũ.');
  if (mode === 'post') await checkAuthor(dialog, post.profile);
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
  if (mode === 'draft') return ['draft', 'Đã điền vào ô soạn trên Facebook. Chưa bấm Đăng.'];
  const submit = await waitFor(
    async () => {
      if (await dialog.locator('[role=progressbar]:visible,[aria-busy=true]:visible').count())
        return false;
      const b = await onlyVisible(
        dialog.getByRole('button', { name: /^(đăng|post|gửi để xét duyệt|submit for approval)$/i })
      );
      return b && (await b.isEnabled()) ? b : null;
    },
    'Chưa thể xác nhận nút Đăng hoặc ảnh vẫn đang tải.',
    stop,
    timeout
  );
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
  const alerts = page.locator('[role=alert]:visible, [role=status]:visible, [role=alertdialog]:visible');
  const prev = new Set((await alerts.allInnerTexts()).map(normalize));
  if (mode === 'post') await checkAuthor(dialog, post.profile);
  checkTarget(page, g, demoURL);
  stop();
  mark();
  await submit.click({ timeout: 4500 });
  event(mode === 'demo' ? 'Đang kiểm tra mô phỏng' : 'Đang chờ Facebook xác nhận');
  return waitFor(
    async () => {
      await checkPage(page, g, demoURL);
      const current = (await alerts.allInnerTexts())
        .map(normalize)
        .filter((t) => t && !prev.has(t))
        .join(' ');
      if (
        /chờ (?:phê |xét )?duyệt|đang chờ phê duyệt|gửi (?:cho|đến) quản trị viên|pending approval|submitted for approval|pending admin/i.test(
          current
        )
      )
        return ['pending', 'Facebook báo bài đang chờ quản trị viên duyệt.'];
      if (
        !(await dialog.isVisible()) &&
        /đã đăng bài viết|bài viết (?:của bạn )?(?:vừa |đã )?(?:được đăng|đã đăng)|your post (?:was |has been |is )?(?:published|posted|live)|post (?:was )?(?:published|posted|shared)/i.test(
          current
        )
      )
        return ['posted', 'Facebook đã xác nhận đăng bài.'];
      return false;
    },
    'Chưa có thông báo xác nhận rõ ràng. Kiểm tra nhóm trước khi thử lại.',
    stop,
    timeout
  );
}
module.exports = { operate, checkTarget, checkPage };
