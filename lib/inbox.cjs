'use strict';
const fs = require('node:fs'),
  path = require('node:path');
const { fail, hash, prepare } = require('./store.cjs');
const { phone } = require('../ui/catalog.js');
const slots = require('../ui/slots.js');
const { labels } = require('./recognize.cjs');
const { writingOptions, matchProduct, composeTexts, verifyGroupPosts } = require('./copy.cjs');
const types = {
  '.jpeg': 'image/jpeg',
  '.jpg': 'image/jpeg',
  '.webp': 'image/webp',
  '.png': 'image/png',
};
const max = 24 * 1024 * 1024;
function folder(value) {
  if (typeof value !== 'string' || !/^[a-z]:[\\/]/i.test(value) || /[\0"<>|?*]/.test(value))
    fail('Chọn một thư mục riêng trên máy Windows.');
  const dir = path.resolve(value);
  if (dir === path.parse(dir).root) fail('Chọn thư mục riêng cho ảnh được phép đăng.');
  const st = fs.lstatSync(dir, { throwIfNoEntry: false });
  if (!st?.isDirectory() || st.isSymbolicLink())
    fail('Không tìm thấy thư mục ảnh trên máy. Hãy chọn lại.');
  return dir;
}
function preferences(data, groups) {
  if (!Array.isArray(data?.ids) || data.ids.some((id) => !groups.some((g) => g.id === id)))
    fail('Kiểm tra lại danh sách nhóm.');
  const ids = [...new Set(data.ids)];
  if (!Object.hasOwn(labels, data.topic)) fail('Chọn sản phẩm cho thư mục.');
  const contact = String(data.contact ?? '').trim();
  if (!/^\+?[\d .-]{9,22}$/.test(contact) || contact.replace(/\D/g, '').length < 9)
    fail('Nhập số Zalo để khách liên hệ.');
  return { ...writingOptions(data, ids), topic: data.topic, ids, contact, awake: data.awake === true };
}
function portable(input, groups) {
  if (!input) return null;
  const used = input.used || [];
  if (!Array.isArray(used) || used.some((key) => typeof key !== 'string' || !/^[a-f0-9]{64}$/.test(key)))
    fail('Dấu nhận dạng ảnh không hợp lệ.');
  return { ...preferences(input, groups), used: [...new Set(used)], enabled: false };
}
function* files(dir, now, used) {
  const paths = [];
  for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
    const name = ent.name,
      type = types[path.extname(name).toLowerCase()];
    if (!type || !ent.isFile() || name.startsWith('.') || name.startsWith('~')) continue;
    const full = path.join(dir, name);
    const st = fs.lstatSync(full, { throwIfNoEntry: false });
    if (
      !st?.isFile() ||
      st.size === 0 ||
      st.size > max ||
      now - Math.max(st.birthtimeMs, st.mtimeMs) < 5000
    )
      continue;
    paths.push({ name, full, type, st });
  }
  paths.sort(
    (a, b) =>
      a.st.birthtimeMs - b.st.birthtimeMs ||
      a.st.mtimeMs - b.st.mtimeMs ||
      a.name.localeCompare(b.name, 'vi', { numeric: true })
  );
  for (const { name, full, type, st } of paths) {
    const before = fs.lstatSync(full, { throwIfNoEntry: false });
    if (
      !before?.isFile() ||
      st.ino !== before.ino ||
      before.size !== st.size ||
      before.mtimeMs !== st.mtimeMs
    )
      continue;
    const buffer = fs.readFileSync(full);
    const after = fs.lstatSync(full, { throwIfNoEntry: false });
    if (
      !after?.isFile() ||
      after.size !== buffer.length ||
      after.mtimeMs !== before.mtimeMs ||
      after.ino !== st.ino
    )
      continue;
    const key = hash(buffer);
    if (!used.has(key)) {
      used.add(key);
      yield { key, name, buffer, type };
    }
  }
}
function createInbox({
  store,
  defaultPath,
  render,
  run,
  busy,
  notify,
  now = Date.now,
  handoff = false,
  stopRequested = () => false,
  resetStop = () => {},
}) {
  const { db } = store;
  let active = false;
  const settings = () => ({
    path: defaultPath,
    enabled: false,
    ids: [],
    topic: 'auto',
    contact: phone,
    awake: false,
    used: [],
    ...db.inbox,
  });
  const view = () => {
    const { used, inFlight, ...opts } = settings();
    return { ...opts, count: used.length, labels };
  };
  const next = () => slots.next(db.calendar, [], now())[0];
  function disable(note) {
    if (!db.inbox) return;
    Object.assign(db.inbox, { enabled: false, nextAt: null, last: note });
    store.save();
  }
  function resume() {
    if (db.inbox?.enabled) {
      db.inbox.nextAt = next();
      store.save();
    }
  }
  if (db.inbox?.inFlight) {
    delete db.inbox.inFlight;
    db.paused = true;
    disable(
      'Bị đóng giữa lượt. Hãy kiểm tra lịch sử và nhóm trước khi bật lại. Ảnh đó sẽ không gửi lại.'
    );
  } else if (
    db.inbox?.enabled &&
    !db.paused &&
    (!db.inbox.nextAt || (db.inbox.nextAt <= now() && (!handoff || now() - db.inbox.nextAt > 120000)))
  ) {
    db.inbox.last = 'Đã bỏ qua giờ cũ khi mở lại ứng dụng.';
    resume();
  }
  function configure(input) {
    if (input?.enabled === false) {
      disable('Bạn đã tắt tự đăng.');
      return;
    }
    if (input?.enabled !== true || input.confirm !== true)
      fail('Bạn cần xác nhận trước khi bật tự đăng.');
    if (db.paused) fail('Lịch đang tạm dừng. Kiểm tra và bật lại lịch trước.');
    const opts = preferences(input, db.groups);
    if (!opts.ids.length) fail('Chọn ít nhất một nhóm tự đăng.');
    if (
      !db.calendar ||
      JSON.stringify(slots.validate(input.calendar)) !== JSON.stringify(slots.validate(db.calendar))
    )
      fail('Kiểm tra và lưu lại khung giờ trước khi bật.');
    const dir = folder(input.path);
    const before = db.inbox;
    db.inbox = {
      ...opts,
      path: dir,
      enabled: true,
      nextAt: next(),
      used: settings().used,
      last: 'Sẵn sàng nhận ảnh mới.',
    };
    try {
      store.save();
    } catch (e) {
      db.inbox = before;
      throw e;
    }
  }
  async function compose(opts) {
    const dir = folder(opts.path);
    let reason = '',
      skipped = 0;
    for (const file of files(dir, now(), new Set(settings().used))) {
      if (stopRequested()) fail('Đã dừng theo yêu cầu.');
      const custom = matchProduct(opts, file);
      const pic = await render(file, custom ? 'general' : opts.topic);
      if (custom && !pic.skip) {
        pic.topic = 'general';
        pic.reason = 'Mẫu sản phẩm riêng';
      }
      if (pic.skip) {
        reason = file.name + ' • ' + pic.skip;
        skipped++;
        continue;
      }
      const { text, variants } = await composeTexts(opts, file, pic.topic, db, custom);
      const post = {
        mode: 'post',
        product: pic.topic,
        ids: opts.ids,
        text,
        variants,
        usePhoto: false,
        extra: [pic.url],
      };
      prepare(post, db.groups);
      return {
        post,
        filename: file.name,
        key: file.key,
        reason: pic.reason,
        position: pic.position,
        topic: custom?.title || labels[pic.topic],
        skipped,
        warning: reason,
      };
    }
    return {
      empty: reason
        ? 'Đã bỏ qua ' + skipped + ' ảnh. Kiểm tra ' + reason
        : 'Chưa có ảnh mới đủ điều kiện. Ảnh vừa chép cần chờ 5 giây.',
    };
  }
  async function preview(input) {
    if (active || busy()) fail('Đang xử lý một lượt khác.');
    active = true;
    resetStop();
    try {
      const result = await compose({ ...preferences(input, db.groups), path: input.path });
      if (result.empty) return result;
      const { post, ...info } = result;
      return { ...info, text: post.text, variants: post.variants, url: post.extra[0] };
    } finally {
      active = false;
    }
  }
  async function tick() {
    const opts = db.inbox;
    if (active || busy() || db.paused || !opts?.enabled || !opts.nextAt || opts.nextAt > now()) return;
    const at = opts.nextAt;
    const job = { name: 'Ảnh từ thư mục', status: 'working', mode: 'post', at };
    active = true;
    resetStop();
    try {
      // Reserve the entire minute before reading files or opening a tab.
      opts.nextAt = next();
      store.save();
      notify('start', job);
      const reserved = db.jobs.some(
        (j) => j.mode === 'post' && j.status !== 'cancelled' && slots.local(j.at) === slots.local(at)
      );
      if (reserved || now() - at > 120000) {
        job.note = reserved ? 'Đã ưu tiên bài hẹn riêng trong phút này.' : 'Đã qua giờ, không đăng bù.';
      } else {
        const draft = await compose(opts);
        if (stopRequested()) fail('Đã dừng theo yêu cầu.');
        if (draft.empty) job.note = draft.empty;
        else if (now() - at > 120000) job.note = 'Xử lý ảnh quá 2 phút, bỏ qua giờ này.';
        else {
          const { post, key, filename } = draft;
          if (!post.ids.length) fail('Chưa chọn nhóm.');
          verifyGroupPosts(post, store);
          opts.inFlight = key;
          opts.used.push(key);
          store.save();
          const { outcome, attempted } = await run({ ...post, folderFile: filename, confirm: true });
          delete opts.inFlight;
          if (outcome.kind !== 'ok' && attempted === false && !db.delivery) opts.used.pop();
          if (outcome.kind !== 'ok') fail(filename + ' • ' + outcome.text);
          job.note =
            filename +
            ' • ' +
            draft.topic +
            ' • ' +
            outcome.text +
            (draft.skipped ? ' Đã bỏ qua ' + draft.skipped + ' ảnh. ' + draft.warning : '');
        }
      }
      job.status = 'done';
      opts.last = job.note;
      store.save();
    } catch (e) {
      job.status = 'stopped';
      job.note = String(e.message).slice(0, 300);
      delete opts.inFlight;
      db.paused = true;
      disable(job.note + ' Đã tạm dừng lịch. Kiểm tra lại trước khi bật.');
    } finally {
      active = false;
      notify('finish', job);
    }
  }
  return {
    view,
    configure,
    disable,
    resume,
    preview,
    tick,
    get active() {
      return active;
    },
  };
}
module.exports = { createInbox, folder, portable, preferences, files };
