'use strict';
const fs = require('node:fs'),
  path = require('node:path'),
  crypto = require('node:crypto'),
  zlib = require('node:zlib');
const { group, prepare, validatePhotos, hash, fail } = require('./store.cjs');
const slots = require('../ui/slots.js');
const { products } = require('../ui/catalog.js');
const { portable } = require('./inbox.cjs');
const { personalDestination } = require('./profile.cjs');
const { checkMobile } = require('./telegram-job.cjs');
const magic = Buffer.from('VDMOVE01'),
  limit = 90 * 1024 * 1024,
  maxRaw = limit * 2;
function key(pass, salt) {
  if (typeof pass !== 'string' || pass.length < 8 || pass.length > 256)
    fail('Chọn mật khẩu riêng cho tệp, từ 8 đến 256 ký tự.');
  return crypto.scryptSync(pass, salt, 32, { N: 32768, r: 8, p: 1, maxmem: 67108864 });
}
function seal(data, pass) {
  const salt = crypto.randomBytes(16),
    iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', key(pass, salt), iv);
  const raw = Buffer.from(JSON.stringify(data));
  if (raw.length > maxRaw) fail('Gói quá lớn. Hãy chuyển sau khi bớt bài chờ hoặc giảm ảnh.');
  const encrypted = Buffer.concat([cipher.update(zlib.gzipSync(raw, { level: 3 })), cipher.final()]);
  const bytes = Buffer.concat([magic, salt, iv, cipher.getAuthTag(), encrypted]);
  if (bytes.length > limit) fail('Gói vượt 90 MB. Giảm ảnh trong hàng chờ trước khi chuyển.');
  return bytes;
}
function decode(bytes, pass) {
  if (bytes.length > limit || bytes.length < 53 || !magic.equals(bytes.subarray(0, 8)))
    fail('Tệp chuyển máy không hợp lệ.');
  try {
    const decipher = crypto.createDecipheriv(
      'aes-256-gcm',
      key(pass, bytes.subarray(8, 24)),
      bytes.subarray(24, 36)
    );
    decipher.setAuthTag(bytes.subarray(36, 52));
    const gzip = Buffer.concat([decipher.update(bytes.subarray(52)), decipher.final()]);
    return JSON.parse(zlib.gunzipSync(gzip, { maxOutputLength: maxRaw }).toString('utf8'));
  } catch {
    fail('Sai mật khẩu hoặc tệp đã bị thay đổi. Không nhập dữ liệu.');
  }
}
function cleanDraft(d) {
  if (!d) return null;
  if (!products.some((p) => p.id === d.product) || !['owner', 'trade', 'short'].includes(d.tone))
    fail('Bản nháp không hợp lệ.');
  return {
    product: d.product,
    tone: d.tone,
    text: String(d.text || '').slice(0, 5000),
    contact: String(d.contact || '').slice(0, 80),
    usePhoto: !!d.usePhoto,
  };
}
function cleanHistory(rows) {
  return rows.map((r) => {
    if (
      !Number.isFinite(Date.parse(r.date)) ||
      !['demo', 'draft', 'post'].includes(r.mode) ||
      !['demo', 'draft', 'posted', 'pending', 'sending', 'uncertain', 'stopped', 'cleared'].includes(
        r.status
      )
    )
      fail('Lịch sử không hợp lệ.');
    const out = {};
    for (const k of ['id', 'date', 'group', 'groupId', 'product', 'key', 'status', 'note', 'mode'])
      out[k] = String(r[k] ?? '').slice(0, 500);
    if (r.filename && r.caption)
      Object.assign(out, {
        filename: path.basename(String(r.filename)).slice(0, 260),
        caption: String(r.caption).slice(0, 5000),
      });
    if (out.filename && /^[a-f0-9]{64}$/.test(r.photoKey)) out.photoKey = r.photoKey;
    if (out.filename && typeof r.photoTopic === 'string' &&
        Object.hasOwn(require('../ui/sales.js').catalog,r.photoTopic)) out.photoTopic=r.photoTopic;
    return out;
  });
}
const fingerprints = (p) => p.files.map((f) => hash(f.buffer));
function createTransfer({ store, planner, folder, downloads }) {
  const { db } = store;
  function output({ pass, draft, images }, daily = '') {
    validatePhotos(images);
    const requests = [];
    let size = 0;
    for (const j of db.jobs.filter((j) => j.status === 'queued' && j.mode === 'post')) {
      const data = planner.load(j);
      size += data.extra.reduce((n, i) => n + i.length, 0);
      if (size > maxRaw) fail('Ảnh của các lịch chờ quá lớn để chuyển trong một tệp.');
      requests.push({ data, images: fingerprints(prepare(data, db.groups)) });
    }
    // Only these business records leave the profile. Never export browser files.
    const bytes = seal(
      {
        format: 1,
        groups: db.groups,
        calendar: db.calendar || null,
        history: cleanHistory(db.history),
        draft: cleanDraft(draft),
        images,
        requests,
        inbox: portable(db.inbox, db.groups),
      },
      pass
    );
    if (daily) {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(daily)) fail('Ngày sao lưu không hợp lệ.');
      const root = path.join(downloads, 'VuDat-Backups');
      fs.mkdirSync(root, { recursive: true });
      const file = path.join(root, 'VuDat-' + daily + '-' + crypto.randomUUID().slice(0, 8) + '.vudat');
      fs.writeFileSync(file, bytes, { flag: 'wx', flush: true });
      return file;
    }
    fs.mkdirSync(downloads, { recursive: true });
    const dest = path.join(
      downloads,
      'VuDat-' + new Date().toISOString().slice(0, 10) + '-' + crypto.randomUUID().slice(0, 8) + '.vudat'
    );
    fs.writeFileSync(dest, bytes, { flag: 'wx', flush: true });
    try {
      planner.setPaused(true);
    } catch (e) {
      fs.unlinkSync(dest);
      throw e;
    }
    return dest;
  }
  function restore({ pass, b64 }) {
    if (typeof b64 !== 'string' || b64.length > (limit * 4) / 3 + 4)
      fail('Chọn tệp .vudat dung lượng tối đa 90 MB.');
    const pkg = decode(Buffer.from(b64, 'base64'), pass);
    if (
      pkg.format !== 1 ||
      !Array.isArray(pkg.requests) ||
      !Array.isArray(pkg.history) ||
      !Array.isArray(pkg.groups)
    )
      fail('Sai định dạng tệp.');
    if (db.jobs.some((j) => ['queued', 'working'].includes(j.status)))
      fail('Máy này đang có lịch chờ. Hãy xử lý lịch trên máy này trước khi nhập.');
    const groups = [...db.groups];
    for (const g of pkg.groups) {
      if (g.kind === 'profile') {
        if (!db.profile) fail('Lưu tài khoản Facebook trên máy này trước khi nhập lịch trang cá nhân.');
        const own = personalDestination(db.profile);
        if (own.id !== g.id || own.url !== g.url) fail('Tài khoản khác với lịch trang cá nhân trong tệp.');
        if (!groups.some((t) => t.id === own.id)) groups.push(own);
        continue;
      }
      const clean = group(g.url);
      if (g.id !== clean.id) fail('Đường dẫn nhóm trong tệp không khớp.');
      if (!groups.some((t) => t.id === clean.id))
        groups.push({ ...clean, name: String(g.name || clean.id).slice(0, 90) });
    }
    const calendar = pkg.calendar ? slots.validate(pkg.calendar) : null;
    const inbox = portable(pkg.inbox, groups) || portable(db.inbox, groups);
    if (inbox) {
      inbox.used = [...new Set([...inbox.used, ...(db.inbox?.used || [])])];
      inbox.last = 'Đã chuyển máy. Chọn lại thư mục ảnh rồi bật tự đăng khi sẵn sàng.';
    }
    const draft = cleanDraft(pkg.draft);
    validatePhotos(pkg.images);
    const history = cleanHistory(pkg.history).filter((row) => !db.history.some((r) => r.id === row.id));
    const pending = [];
    for (const item of pkg.requests) {
      const d = item.data;
      if (
        d.mode !== 'post' ||
        d.confirm !== true ||
        !Number.isSafeInteger(d.at) ||
        !Array.isArray(d.ids) ||
        !d.ids.length
      )
        fail('Lịch chờ không hợp lệ.');
      const post = prepare(d, groups);
      if (JSON.stringify(fingerprints(post)) !== JSON.stringify(item.images))
        fail('Ảnh sản phẩm đã thay đổi. Không nhập lịch.');
      const data = {
        product: post.product.id,
        mode: 'post',
        text: post.text,
        ids: post.targets.map((g) => g.id),
        usePhoto: !!d.usePhoto,
        extra: d.extra,
        at: d.at,
        confirm: true,
      };
      let metadata;
      if (d.mobile) {
        Object.assign(data, { mobile: d.mobile, variants: d.variants, folderFile: d.folderFile });
        metadata = checkMobile(data, groups, db.profile);
      }
      const bytes = JSON.stringify({ data, images: item.images });
      const job = {
        id: crypto.randomUUID(),
        mode: 'post',
        at: d.at,
        status: 'queued',
        name: post.product.title,
        awake: false,
        ids: data.ids,
        groups: post.targets.map((g) => g.name),
        total: post.files.length,
        note: 'Đã chuyển từ máy khác.',
        checksum: hash(bytes),
        key: post.key,
        ...metadata,
      };
      pending.push({ job, bytes });
    }
    const before = { ...db },
      written = [];
    try {
      for (const item of pending) {
        const f = path.join(folder, 'Lich', item.job.id + '.json');
        fs.writeFileSync(f, item.bytes, { flag: 'wx', flush: true });
        written.push(f);
      }
      // Preserve the planner's reference to the jobs array.
      db.jobs.unshift(...pending.map((i) => i.job));
      Object.assign(db, {
        groups,
        history: [...history, ...db.history],
        calendar,
        draft,
        paused: true,
        remotePaused: false,
        inbox,
      });
      store.save();
    } catch (e) {
      Object.assign(db, before);
      const ids = new Set(pending.map((x) => x.job.id));
      for (let i = db.jobs.length - 1; i >= 0; i--) if (ids.has(db.jobs[i].id)) db.jobs.splice(i, 1);
      for (const f of written)
        try {
          fs.unlinkSync(f);
        } catch {}
      throw e;
    }
    return { images: pkg.images, count: pending.length };
  }
  const backup = (pass, day) => output({ pass, draft: db.draft, images: [] }, day);
  return { output, restore, backup };
}
module.exports = { createTransfer };
