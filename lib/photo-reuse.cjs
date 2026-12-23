'use strict';

// The journal is newest first. Older versions recorded only the source name.
// A reservation in inbox.used alone is not proof that a post was sent.
function indexPhotos(history) {
  const byKey = new Map(), byName = new Map();
  history.forEach((row, index) => {
    if (row.mode !== 'post' || !row.filename || row.status === 'cleared') return;
    const map = row.photoKey ? byKey : byName;
    const id = row.photoKey || row.filename;
    if (!map.has(id)) map.set(id, []);
    map.get(id).push({ row, index });
  });
  return file => {
    const entries = [...(byKey.get(file.key) || []), ...(byName.get(file.name) || [])];
    if (entries.some(({row}) => ['sending','uncertain'].includes(row.status))) return;
    const sent = entries.filter(({row}) => ['posted','pending'].includes(row.status));
    if (!sent.length || sent.some(({row}) => !row.caption)) return;
    const latest = sent.reduce((min, e) => Math.min(min, e.index), history.length);
    return {
      lastUse: history.length - latest,
      captions: sent.sort((a,b) => b.index - a.index).map(e => e.row.caption),
    };
  };
}

// Every eligible fresh photo outranks every old one. Within the archive,
// follow the product rotation first, then pick the least recently sent photo.
function photoRank(productRank, previous, plan, historyLength) {
  if (!previous) return productRank;
  const categories = plan.productOrder?.length || 1;
  return categories + productRank * (historyLength + 1) + previous.lastUse;
}

const policy = plan => plan?.reusePhotos
  ? '♻️ Ưu tiên ảnh mới. Hết ảnh mới, xoay ảnh cũ và viết bài mới.'
  : 'Chỉ dùng ảnh mới. Hết ảnh thì bỏ qua.';

module.exports = { indexPhotos, photoRank, policy };
