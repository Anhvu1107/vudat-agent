'use strict';
// Keep all screenshot bytes and OCR results in memory. Page text can stop the agent,
// never authorize a post, change a destination or supply a new command.
const fs = require('node:fs'),
  path = require('node:path');
const { createWorker, OEM, PSM } = require('tesseract.js');
const { fail } = require('./store.cjs');
function fold(s) {
  return s
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}
function decide(text) {
  const t = fold(text);
  if (
    /\b(tai khoan (?:cua ban )?(?:da bi khoa|bi han che)|tam thoi bi chan|xac minh danh tinh|han che hoat dong|chung toi gioi han|ban khong the dang|khong the dang bai|ban khong duoc phep dang|xac nhan ban la con nguoi|temporarily blocked|account (is |has been )?(locked|restricted)|confirm your identity|we limit how often|you can t post|verify you are human|you cannot post|captcha)\b/.test(
      t
    )
  )
    return 'blocked';
  if (
    /\b(khong (?:cho phep |duoc )?(?:dang )?(?:quang cao|ban hang)|cam (?:rao vat|quang cao|ban hang)|no (?:ads|advertising|promotions|selling))\b/.test(
      t
    )
  )
    return 'rules';
  return 'continue';
}
function createVision() {
  let workerPromise,
    closing = false;
  async function boot() {
    const langPath = fs.mkdtempSync(path.join(require('node:os').tmpdir(), 'vd-ocr-'));
    const languages = ['vie', 'eng'];
    let w;
    try {
      for (const code of languages) {
        const loc = path.dirname(require.resolve('@tesseract.js-data/' + code));
        fs.copyFileSync(
          path.join(loc, '4.0.0_best_int', code + '.traineddata.gz'),
          path.join(langPath, code + '.traineddata.gz')
        );
      }
      w = await createWorker(languages, OEM.LSTM_ONLY, {
        langPath,
        cacheMethod: 'none',
        gzip: true,
        errorHandler: () => {},
      });
    } finally {
      for (const code of languages)
        fs.rmSync(path.join(langPath, code + '.traineddata.gz'), { force: true });
      fs.rmdirSync(langPath);
    }
    await w.setParameters({ tessedit_pageseg_mode: PSM.SPARSE_TEXT, user_defined_dpi: '120' });
    return w;
  }
  async function read(img, line = false) {
    if (closing) fail('Trợ lý đã dừng.');
    let timer;
    try {
      const job = async () => {
        const worker = await (workerPromise ??= boot());
        const { data } = await worker.recognize(img, {
          tessedit_pageseg_mode: line ? PSM.SINGLE_LINE : PSM.SPARSE_TEXT,
        });
        return { text: data.text, confidence: data.confidence };
      };
      return await Promise.race([
        job(),
        new Promise((_, reject) => {
          timer = setTimeout(() => reject(new Error('timeout')), 18000);
        }),
      ]);
    } catch {
      fail('Không đọc được màn hình trên máy. Đã dừng để bạn kiểm tra.');
    } finally {
      clearTimeout(timer);
    }
  }
  async function scan(page) {
    const size = await page.evaluate(() => ({
      width: Math.min(innerWidth, 1680),
      height: Math.min(innerHeight, 1100),
    }));
    const shot = await page.screenshot({
      type: 'png',
      clip: { x: 0, y: 0, ...size },
      scale: 'css',
      timeout: 5500,
    });
    const result = await read(shot);
    const action = decide(result.text);
    if (action === 'blocked')
      fail('Đọc màn hình thấy cảnh báo tài khoản hoặc giới hạn đăng bài. Đã dừng.');
    if (action === 'rules') throw require('./post-recovery.cjs').groupError('Màn hình có dấu hiệu nhóm cấm đăng bán. Hãy kiểm tra nội quy.');
    return action;
  }
  async function locate(page, stop) {
    // Look only at non-link controls outside posts, comments, dialogs and navigation.
    const all = page.locator(
      'main button,main [role=button],[role=main] button,[role=main] [role=button]'
    );
    const candidates = await all.evaluateAll((nodes) =>
      nodes
        .map((e, i) => {
          const r = e.getBoundingClientRect();
          if (
            r.width < 155 ||
            r.width > 890 ||
            r.height < 24 ||
            r.height > 96 ||
            r.top < 0 ||
            r.bottom > innerHeight ||
            e.closest('a,nav,article,[role=dialog],[role=article],[role=navigation],[role=feed]') ||
            !e.contains(document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2))
          )
            return -1;
          return i;
        })
        .filter((i) => i >= 0)
        .slice(0, 8)
    );
    const found = [];
    for (const n of candidates) {
      stop();
      const el = all.nth(n);
      const data = await read(await el.screenshot({ timeout: 2200, scale: 'css' }), true);
      if (
        data.confidence >= 55 &&
        /^(ban viet gi di|viet gi do|hay viet gi do|tao bai viet|write something|create a post|what s on your mind)$/.test(
          fold(data.text)
        )
      ) {
        found.push(await el.elementHandle({ timeout: 1400 }));
      }
    }
    return found.length === 1 ? found[0] : null;
  }
  async function close() {
    closing = true;
    if (workerPromise) await workerPromise.then((w) => w.terminate()).catch(() => {});
  }
  return { scan, locate, read, close };
}
module.exports = { createVision, decide };
