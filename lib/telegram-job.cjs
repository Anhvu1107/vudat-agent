'use strict';
const { fail, prepare, hash, logo } = require('./store.cjs');
const { forGroup } = require('./copy.cjs');
const { requireProfile, personalDestination } = require('./profile.cjs');

const snapshot = targets => targets.map(({ id, name, url }) => ({ id, name, url }));
function checkMobile(data, groups, profile) {
  const lock = data.mobile;
  const post = prepare(data, groups);
  if (!lock || lock.profile !== requireProfile(profile) ||
      JSON.stringify(snapshot(post.targets)) !== JSON.stringify(lock.targets) ||
      !post.targets.length || post.targets.length !== data.ids.length ||
      post.targets.some(g => g.kind === 'profile' && g.id !== personalDestination(profile).id))
    fail('Tài khoản hoặc nơi đăng đã thay đổi. Hãy chọn lại.');
  if (!/^[a-f0-9]{64}$/.test(lock.photo) || data.usePhoto || post.files.length !== 1 ||
      typeof data.folderFile !== 'string' || !data.folderFile || /[\\/\0]/.test(data.folderFile))
    fail('Ảnh hẹn trên Telegram chưa hợp lệ.');
  const image = post.files[0].buffer;
  if (image.toString('ascii', 6, 22) !== 'VuDatAgentLogoV1' && !logo().known.includes(hash(image)))
    fail('Chưa xác nhận được logo trên ảnh. Kiểm tra lại ảnh.');
  if (!data.variants || data.variants[data.ids[0]] !== data.text ||
      Object.keys(data.variants).length !== data.ids.length)
    fail('Thiếu nội dung của nơi đăng.');
  const keys = Object.create(null);
  for (const g of post.targets) {
    if (!Object.hasOwn(data.variants, g.id) || typeof data.variants[g.id] !== 'string')
      fail('Thiếu nội dung của một nơi đăng.');
    const variant = forGroup(post, data.variants, g);
    prepare({ ...data, ids: [g.id], text: variant.text }, groups);
    keys[g.id] = variant.key;
  }
  return { photoKey: lock.photo, keys };
}
const reserved = db => (db.jobs || []).filter(j =>
  j.mode === 'post' && j.photoKey && ['queued','working'].includes(j.status)).map(j => j.photoKey);
module.exports = { checkMobile, snapshot, reserved };
