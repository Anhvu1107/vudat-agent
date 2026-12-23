'use strict';
const fs = require('node:fs'),
  path = require('node:path'),
  crypto = require('node:crypto');
const { products } = require('../ui/catalog.js');
const { personalDestination } = require('./profile.cjs');
const fail = (message) => {
  throw new Error(message);
};
function group(raw) {
  if (typeof raw !== 'string') fail('Cần một đường dẫn Facebook.');
  const m = raw
    .trim()
    .match(
      /^(?:https:\/\/)?(?:(?:www|m|web)\.)?facebook\.com\/groups\/([a-z0-9._-]{1,120})\/?(?:[?#].*)?$/i
    );
  if (
    !m ||
    /^(?:feed|joins?|discover|create|notifications|your_groups|groups|admin|search|suggested|category|browse|\.+)$/i.test(
      m[1]
    )
  )
    fail('Cần link trang chính của nhóm, ví dụ https://www.facebook.com/groups/tennhom/ .');
  const id = m[1].toLowerCase();
  return { id, url: 'https://www.facebook.com/groups/' + id + '/' };
}
// Facebook can redirect the desktop site between www and web after login.
function browserGroup(url) {
  if (!/^https:\/\/(?:www|web)\.facebook\.com\/groups\//.test(url))
    fail('Không ở trang nhóm. Hãy tự đăng nhập hoặc kiểm tra cảnh báo Facebook.');
  return group(url);
}
function parseGroups(lines) {
  if (typeof lines !== 'string' || !lines.trim()) fail('Dán ít nhất một đường dẫn nhóm.');
  const items = [];
  for (const [n, l] of lines.split(/\r?\n/).entries()) {
    if (!l.trim()) continue;
    const a = l.split('|').map((s) => s.trim());
    if (a.length > 2) fail('Dòng ' + (n + 1) + ' chỉ cần tên nhóm và một đường dẫn.');
    let g;
    try {
      g = group(a.at(-1));
    } catch (err) {
      fail('Dòng ' + (n + 1) + '. ' + err.message);
    }
    g.name = ((a.length === 2 && a[0]) || g.id).slice(0, 90);
    if (!items.some((i) => i.id === g.id)) items.push(g);
  }
  return items;
}
const hash = (value) => crypto.createHash('sha256').update(value).digest('hex');
function prepare(input, groups) {
  const product =
    products.find((p) => p.id === input.product) ||
    (!input.usePhoto &&
      input.extra?.length === 1 &&
      [
        { id: 'sheet', title: 'Tấm panel' },
        { id: 'door', title: 'Cửa kho lạnh' },
        { id: 'general', title: 'Vật tư kho lạnh' },
      ].find((p) => p.id === input.product));
  if (!product) fail('Chọn lại sản phẩm.');
  const text = String(input.text || '')
    .replace(/\r\n/g, '\n')
    .trim();
  if (!text || text.length > 5000) fail('Nội dung cần từ 1 đến 5.000 ký tự.');
  if (
    (product.id === 'door304' && text.includes('430')) ||
    (product.id === 'door430' && text.includes('304'))
  )
    fail('Mác inox trong bài khác ảnh đã chọn. Kiểm tra lại cửa 304 và 430.');
  const files = [];
  if (input.usePhoto) {
    const file = product.photo + '.webp';
    files.push({
      name: file,
      mimeType: 'image/webp',
      buffer: fs.readFileSync(path.join(__dirname, '../ui/img', file)),
    });
  }
  files.push(...validatePhotos(input.extra));
  const ids = [...new Set(input.ids || [])];
  const targets = ids.map((id) => {
    const g = groups.find((g) => g.id === id);
    if (g?.kind === 'profile') {
      const own = personalDestination(g.url);
      if (own.id !== id || own.url !== g.url) fail('Sai đường dẫn trang cá nhân.');
      return own;
    }
    if (!g || group(g.url).id !== id) fail('Nhóm chưa có trong danh sách.');
    return g;
  });
  const key = hash(text.toLowerCase().replace(/\s+/g, ' '));
  return { text, product, files, targets, key };
}
function validatePhotos(extra) {
  if (!Array.isArray(extra) || extra.length > 4) fail('Chỉ thêm tối đa 4 ảnh.');
  return extra.map((url, i) => {
    const match = typeof url === 'string' && /^data:image\/(jpeg|png|webp);base64,/.exec(url);
    if (!match || url.length > 8500000) fail('Ảnh JPEG, PNG hoặc WebP tối đa 6 MB mỗi ảnh.');
    const buf = Buffer.from(url.slice(match[0].length), 'base64');
    const type = match[1];
    if (
      buf.length > 6291456 ||
      !(type === 'jpeg'
        ? buf.readUInt16BE(0) === 0xffd8
        : type === 'png'
          ? buf.toString('hex', 0, 8) === '89504e470d0a1a0a'
          : buf.toString('ascii', 8, 12) === 'WEBP')
    )
      fail('Ảnh không hợp lệ.');
    return { name: 'vudat-' + (i + 1) + '.' + type, mimeType: 'image/' + type, buffer: buf };
  });
}
function logo() {
  const images = path.join(__dirname, '../ui/img');
  return {
    svg: fs.readFileSync(path.join(images, 'vudat.svg'), 'utf8'),
    known: products.map((p) => hash(fs.readFileSync(path.join(images, p.photo + '.webp')))),
  };
}
function exportPhotos(root, urls) {
  const list = validatePhotos(urls);
  if (!list.length) fail('Chưa có ảnh mới để lưu.');
  const output = path.join(
    root,
    'VuDat-Photos',
    new Date().toISOString().replace(/[:.]/g, '-') + '-' + crypto.randomUUID().slice(0, 5)
  );
  fs.mkdirSync(output, { recursive: true });
  for (const f of list) fs.writeFileSync(path.join(output, f.name), f.buffer, { flag: 'wx' });
  return output;
}
function removeGroup(db,id) {
  if (db.delivery?.groups.some(g=>g.id===id)) fail('Nhóm này đang có lượt đăng dở.');
  if (db.jobs?.some(j=>['working','queued'].includes(j.status) && j.ids.includes(id)))
    fail('Nhóm này đang có lịch. Hủy lịch trước khi bỏ nhóm.');
  if (db.inbox?.ids.includes(id)) {
    if (db.inbox.enabled) fail('Tắt tự đăng từ thư mục trước khi bỏ nhóm này.');
    db.inbox.ids=db.inbox.ids.filter(x=>x!==id);
  }
  db.groups=db.groups.filter(g=>g.id!==id);
  if (db.groupFavorites) db.groupFavorites.ids=db.groupFavorites.ids.filter(x=>x!==id);
}
function openStore(folder) {
  fs.mkdirSync(folder, { recursive: true });
  const file = path.join(folder, 'data.json');
  const db = fs.existsSync(file)
    ? JSON.parse(fs.readFileSync(file, 'utf8'))
    : { groups: [], history: [], draft: null };
  function save() {
    const tmp = file + '.tmp';
    fs.writeFileSync(tmp, JSON.stringify(db, null, 2), { encoding: 'utf8', flush: true });
    fs.renameSync(tmp, file);
  }
  function history(g, post, status, note, mode) {
    const row = {
      id: crypto.randomUUID(),
      date: new Date().toISOString(),
      group: g.name,
      groupId: g.id,
      product: post.product.title,
      key: post.key,
      status,
      note,
      mode,
    };
    if (post.batchId) row.batchId = post.batchId;
    if (post.folderFile && /^[a-f0-9]{64}$/.test(post.photoKey)) row.photoKey = post.photoKey;
    if (post.folderFile && post.product.id) row.photoTopic = post.product.id;
    if (post.folderFile) Object.assign(row, { filename: post.folderFile, caption: post.text });
    db.history.unshift(row);
    save();
    return (status, note) => {
      Object.assign(row, { status, note });
      save();
    };
  }
  function check(post) {
    for (const g of post.targets) {
      const old = db.history.find(
        (r) =>
          r.mode === 'post' &&
          r.groupId === g.id &&
          ['sending', 'uncertain', 'posted', 'pending'].includes(r.status) &&
          (r.key === post.key || ['uncertain', 'sending'].includes(r.status))
      );
      if (old)
        fail(
          'Nhóm “' +
            g.name +
            '” có lượt gửi trùng hoặc chưa rõ kết quả. Kiểm tra Lịch sử trước khi chạy.'
        );
    }
  }
  return { db, save, history, check };
}
module.exports = {
  group,
  browserGroup,
  parseGroups,
  removeGroup,
  prepare,
  openStore,
  fail,
  hash,
  logo,
  exportPhotos,
  validatePhotos,
};
