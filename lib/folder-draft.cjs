'use strict';
const { group, fail } = require('./store.cjs');
const { composeFolder, folder, preferences } = require('./inbox.cjs');
const { phone } = require('../ui/catalog.js');
const { personalDestination } = require('./profile.cjs');

// This one-time timer lives only in the preview window. It never reserves a
// delivery, marks an image as sent, or resumes the recurring posting schedule.
function createFolderDraft({ db, dir, render, fill, report, stopped, now = Date.now }) {
  let job = { status: 'idle', path: dir, profile: db.profile || '' };
  let timer;
  const busy = () => ['waiting', 'working'].includes(job.status);
  function update(change) {
    job = { ...job, ...change };
    report(job);
  }
  function schedule({ url, at, personal = false }) {
    if (job.status !== 'idle') fail('Mỗi phiên chỉ hẹn một lần. Mở lại để thử lượt khác.');
    const target = personal === true ? personalDestination(db.profile) : group(url);
    target.name ||= db.groups.find((g) => g.id === target.id)?.name || target.id;
    if (!Number.isSafeInteger(at) || at <= now()) fail('Chọn một thời điểm trong tương lai.');
    folder(dir);
    update({ status: 'waiting', at, target, step: 'Chờ đến giờ chọn ảnh' });
    timer = setInterval(tick, 500);
    return job;
  }
  function cancel() {
    clearInterval(timer);
    if (busy()) update({ status: 'cancelled', step: 'Đã hủy lượt nháp. Chưa bấm Đăng.' });
    return job;
  }
  async function tick() {
    if (job.status !== 'waiting' || now() < job.at) return;
    clearInterval(timer);
    const { at, target } = job;
    const stopRequested = () => stopped() || job.status !== 'working';
    update({ status: 'working', startedAt: now(), step: 'Đang chọn ảnh, gắn logo và viết nội dung' });
    try {
      if (now() - at > 120000) fail('Đã qua giờ thử quá 2 phút. Không chạy bù.');
      const groups = [target];
      const opts = preferences({
        ...db.inbox,
        ids: [target.id],
        topic: 'auto',
        contact: db.inbox?.contact || db.draft?.contact || phone,
      }, groups);
      const selection = await composeFolder({
        opts: { ...opts, path: dir }, db: { ...db, groups, jobs: db.jobs || [] },
        render, now, stopRequested, mode: 'draft',
      });
      if (stopRequested()) return;
      if (selection.empty) fail(selection.empty);
      if (now() - at > 120000) fail('Xử lý ảnh quá 2 phút. Đã bỏ qua lượt nháp.');
      const { post, filename, topic, position, reason, skipped } = selection;
      if (post.mode !== 'draft' || post.ids.length !== 1 || post.ids[0] !== target.id ||
          post.usePhoto || post.extra.length !== 1 || !position || position === 'off')
        fail('Không xác nhận được đúng một nơi đăng và một ảnh có logo.');
      update({
        filename, topic, position, reason, skipped, text: post.text, photo: post.extra[0],
        step: 'Đã chuẩn bị xong bài. Đang mở Facebook.',
      });
      const result = await fill({ ...post, folderFile: filename }, target);
      if (stopRequested()) return;
      if (result.attempted || result.outcome.kind !== 'ok') fail(result.outcome.text);
      update({ status: 'draft', finishedAt: now(), step: result.outcome.text });
    } catch (e) {
      if (!stopRequested()) update({ status: 'stopped', step: e.message.slice(0, 350) });
    }
  }
  return { schedule, cancel, state: () => job, busy };
}
module.exports = { createFolderDraft };
