'use strict';
const fs = require('node:fs'),
  path = require('node:path'),
  crypto = require('node:crypto');
const { hash, prepare, fail } = require('./store.cjs');
const slots = require('../ui/slots.js');
const { checkMobile, reserved } = require('./telegram-job.cjs');
const { forGroup } = require('./copy.cjs');
function createPlanner({
  store,
  folder,
  run,
  notify = () => {},
  busy = () => false,
  now = Date.now,
  handoff = false,
}) {
  const jobs = (store.db.jobs ??= []);
  const dir = path.join(folder, 'Lich');
  fs.mkdirSync(dir, { recursive: true });
  let ticking = false;
  function file(job) {
    if (!/^[0-9a-f-]{36}$/.test(job.id)) fail('Mã lịch không hợp lệ.');
    return path.join(dir, job.id + '.json');
  }
  function finish(job, status, note) {
    job.status = status;
    job.note = note;
    store.save();
    try {
      fs.unlinkSync(file(job));
    } catch {}
  }
  function recover() {
    for (const job of jobs) {
      if (job.status === 'working') {
        if (job.mode === 'post') store.db.paused = true;
        finish(
          job,
          'stopped',
          'Ứng dụng bị đóng giữa lượt. Kiểm tra lịch sử và nhóm, không tự chạy lại.'
        );
      }
      if (
        job.status === 'queued' &&
        !store.db.paused &&
        job.at <= now() &&
        (!handoff || now() - job.at > 120000)
      )
        finish(job, 'missed', 'Đã qua giờ hẹn trong lúc ứng dụng đóng.');
    }
  }
  const fingerprint = (post) => post.files.map((f) => hash(f.buffer));
  function schedule(input, approvedGroup = null, mobile = null) {
    const demo = input.mode === 'demo';
    if (!demo && (input.mode !== 'post' || input.confirm !== true))
      fail('Cần duyệt trước khi hẹn đăng.');
    const at = demo ? now() + 10000 : Number(input.at);
    if (!Number.isSafeInteger(at) || at <= now()) fail('Chọn giờ đăng ở tương lai.');
    const data = {
      mode: demo ? 'demo' : 'post',
      product: input.product,
      text: input.text,
      extra: input.extra,
      ids: demo ? [] : input.ids,
      usePhoto: !!input.usePhoto,
      confirm: !demo,
      at,
    };
    const post = prepare(data, store.db.groups);
    let metadata;
    if (mobile) {
      if (demo || approvedGroup || busy() || store.db.paused || store.db.delivery)
        fail('Máy đang bận hoặc lịch đã dừng. Chưa lưu lịch.');
      Object.assign(data, { mobile, variants: input.variants, folderFile: input.folderFile });
      metadata = checkMobile(data, store.db.groups, store.db.profile);
      if (reserved(store.db).includes(metadata.photoKey)) fail('Ảnh này đã có lịch chờ.');
    }
    if (approvedGroup) {
      const [g] = post.targets;
      if (demo || !store.db.profile || post.targets.length !== 1 || g.kind === 'profile' ||
          g.id !== approvedGroup.id || g.name !== approvedGroup.name || g.url !== approvedGroup.url)
        fail('Lịch dùng lại bài cá nhân chỉ được chọn một nhóm đã xác nhận.');
      data.approvedGroup = { profile: store.db.profile, id: g.id, name: g.name, url: g.url };
      data.folderFile = input.folderFile;
    }
    if (!demo) {
      if (!post.targets.length) fail('Chọn nhóm nhận bài.');
      if (input.useSlot && slots.next(store.db.calendar, jobs, now())[0] !== at)
        fail('Khung giờ trống đã thay đổi. Mở lại phần Hẹn giờ để xem giờ mới.');
      if (
        jobs.some(
          (j) =>
            j.mode === 'post' &&
            j.status === 'queued' &&
            Math.floor(j.at / 60000) === Math.floor(at / 60000)
        )
      )
        fail('Phút này đã có bài khác. Chọn giờ trống hoặc để trợ lý xếp lịch.');
      for (const g of post.targets) {
        const variant = forGroup(post, data.variants, g);
        store.check(variant);
        if (jobs.some(j => j.status === 'queued' && j.mode === 'post' && j.ids.includes(g.id) &&
            (j.keys?.[g.id] ?? j.key) === variant.key))
          fail('Bài này đã có lịch ở một trong các nhóm bạn chọn.');
      }
    }
    const bytes = JSON.stringify({ data, images: fingerprint(post) });
    const job = {
      id: crypto.randomUUID(),
      mode: data.mode,
      at,
      status: 'queued',
      name: post.product.title,
      awake: !demo && input.awake === true,
      ids: post.targets.map((g) => g.id),
      groups: post.targets.map((g) => g.name),
      total: post.files.length,
      note: demo ? 'Chỉ thử trên máy.' : 'Đã duyệt, đang chờ giờ đăng.',
      checksum: hash(bytes),
      key: post.key,
      ...metadata,
    };
    fs.writeFileSync(file(job), bytes, { flag: 'wx', flush: true });
    jobs.unshift(job);
    try {
      store.save();
    } catch (e) {
      jobs.shift();
      fs.unlinkSync(file(job));
      throw e;
    }
    return job;
  }
  function cancel(id) {
    const j = jobs.find((item) => item.id === id && item.status === 'queued');
    if (!j) fail('Lịch này đã chạy hoặc đã hủy.');
    finish(j, 'cancelled', 'Đã hủy trước khi chạy.');
  }
  function load(job) {
    const bytes = fs.readFileSync(file(job), 'utf8');
    if (hash(bytes) !== job.checksum) fail('Dữ liệu đã thay đổi sau khi duyệt.');
    const { data, images } = JSON.parse(bytes);
    const post = prepare(data, store.db.groups);
    if (data.mobile) {
      const meta = checkMobile(data, store.db.groups, store.db.profile);
      if (meta.photoKey !== job.photoKey || JSON.stringify(meta.keys) !== JSON.stringify(job.keys))
        fail('Lịch Telegram đã thay đổi. Chưa gửi.');
    }
    if (data.approvedGroup) {
      const lock = data.approvedGroup, [g] = post.targets;
      if (post.targets.length !== 1 || g.kind === 'profile' || store.db.profile !== lock.profile ||
          g.id !== lock.id || g.name !== lock.name || g.url !== lock.url)
        fail('Nick hoặc nhóm đã đổi so với lúc hẹn. Chưa gửi.');
    }
    if (
      data.at !== job.at ||
      data.mode !== job.mode ||
      JSON.stringify(fingerprint(post)) !== JSON.stringify(images)
    )
      fail('Ảnh hoặc lịch đã thay đổi. Hãy duyệt lại.');
    return data;
  }
  async function tick() {
    if (ticking || busy() || store.db.paused) return;
    const job = jobs
      .filter((j) => j.status === 'queued' && j.at <= now())
      .sort((a, b) => a.at - b.at)[0];
    if (!job) return;
    ticking = true;
    try {
      if (now() - job.at > 120000) {
        finish(job, 'missed', 'Trễ quá 2 phút. Đã bỏ qua để tránh đăng sai giờ.');
        return;
      }
      const data = load(job);
      job.status = 'working';
      job.note = 'Đang chạy';
      store.save();
      notify('start', job);
      const { outcome } = await run(data);
      finish(job, outcome.kind === 'ok' ? 'done' : 'stopped', outcome.text);
    } catch (e) {
      finish(job, 'stopped', e.code ? 'Không đọc được dữ liệu đã duyệt.' : e.message.slice(0, 260));
    } finally {
      ticking = false;
      if (job.mode === 'post' && job.status === 'stopped') {
        store.db.paused = true;
        store.save();
      }
      notify('finish', job);
    }
  }
  function setPaused(pause) {
    if (ticking || busy()) fail('Chờ lượt đang chạy hoàn tất trước khi thay đổi.');
    if (!pause) {
      for (const j of jobs.filter((j) => j.status === 'queued' && j.at <= now()))
        finish(j, 'missed', 'Đã quá giờ trong lúc tạm dừng. Không đăng bù.');
    }
    store.db.paused = !!pause;
    store.save();
  }
  recover();
  return { schedule, cancel, tick, jobs, load, setPaused };
}
module.exports = { createPlanner };
