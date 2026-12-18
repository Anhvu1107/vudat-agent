'use strict';
const fs = require('node:fs'),
  path = require('node:path'),
  crypto = require('node:crypto');
const { hash, fail, prepare } = require('./store.cjs');
const { deliveryProgress } = require('./progress.js');
const { requireProfile } = require('./guard.cjs');

// Keep a single immutable copy of a scheduled post. The send journal is the
// source of truth for each group, including a crash between click and response.
function createDelivery(store, folder) {
  const { db } = store;
  const file = (id) => {
    if (!/^[a-f0-9-]{36}$/.test(id)) fail('Mã lượt đăng không hợp lệ.');
    return path.join(folder, 'delivery-' + id + '.json');
  };
  function status() {
    const batch = db.delivery;
    if (!batch) return null;
    const { targets, waiting, blocked } = deliveryProgress(batch.groups, db.history, batch.id);
    return { id: batch.id, name: batch.name, targets, waiting, blocked, profile: batch.profile };
  }
  function discard(id) {
    if (!db.delivery || db.delivery.id !== id) fail('Lượt đăng đã thay đổi.');
    const before = db.delivery;
    delete db.delivery;
    try {
      store.save();
    } catch (e) {
      db.delivery = before;
      throw e;
    }
    try {
      fs.unlinkSync(file(id));
    } catch {}
  }
  function begin(data, post) {
    if (db.delivery) fail('Còn lượt dở. Vào Lịch đăng để kiểm tra.');
    const id = crypto.randomUUID();
    const { product, text, extra, usePhoto, folderFile, ids, variants } = data;
    const bytes = JSON.stringify({
      data: { product, text, extra, usePhoto, folderFile, ids, variants },
      images: post.files.map((f) => hash(f.buffer)),
    });
    fs.writeFileSync(file(id), bytes, { flag: 'wx', flush: true });
    db.delivery = {
      id,
      profile: requireProfile(db.profile),
      checksum: hash(bytes),
      groups: post.targets.map(({ name, id }) => ({ id, name })),
      name: folderFile || post.product.title,
    };
    try {
      store.save();
    } catch (e) {
      delete db.delivery;
      throw e;
    }
    return id;
  }
  function resume(id) {
    const d = status();
    if (!d || d.id !== id || d.blocked || !d.waiting.length)
      fail('Kiểm tra lịch sử trước khi tiếp tục.');
    if (requireProfile(db.profile) !== d.profile) fail('Cần khôi phục đúng nick của lượt dở.');
    const bytes = fs.readFileSync(file(id), 'utf8');
    if (hash(bytes) !== db.delivery.checksum) fail('Dữ liệu lượt dở đã thay đổi.');
    const { data, images } = JSON.parse(bytes);
    const post = prepare(data, db.groups);
    if (JSON.stringify(images) !== JSON.stringify(post.files.map((f) => hash(f.buffer))))
      fail('Ảnh của lượt dở đã thay đổi.');
    return { ...data, ids: d.waiting.map((g) => g.id), mode: 'post', confirm: true };
  }
  function finish() {
    const d = status();
    if (!d) return;
    if (d.targets.every((t) => ['posted', 'pending'].includes(t.status))) return discard(d.id);
    db.paused = true;
    store.save();
  }
  if (db.delivery) finish();
  return { status, begin, resume, discard, finish };
}
module.exports = { createDelivery };
