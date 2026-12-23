'use strict';
const fs = require('node:fs'),
  path = require('node:path');
const { fail, hash, prepare, logo } = require('./store.cjs');
const { personalDestination } = require('./profile.cjs');
const { phone } = require('../ui/catalog.js');
const { catalog, specific } = require('../ui/sales.js');
const slots = require('../ui/slots.js');
const { labels, knownProduct } = require('./recognize.cjs');
const { readScenes, sceneOf, correctScene } = require('./photo-scenes.cjs');
const rotation = require('./rotation.cjs');
const slotProducts = require('./slot-products.cjs');
const { indexPhotos, photoRank } = require('./photo-reuse.cjs');
const { NoFreshCopy } = require('./caption.cjs');
const { writingOptions, matchProduct, composeTexts, verifyGroupPosts } = require('./copy.cjs');
const { reserved, checkMobile } = require('./telegram-job.cjs');
const daily = require('./daily.cjs');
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
function photoRules(input) {
  const rules = {};
  for (const field of ['hiddenPhotos','skipPhotos']) {
    const keys = input?.[field];
    if (keys === undefined) continue;
    if (!Array.isArray(keys) || keys.some(k => typeof k !== 'string' || !/^[a-f0-9]{64}$/.test(k)))
      fail('Danh sách ảnh tạm bỏ qua không hợp lệ.');
    if (keys.length) rules[field] = [...new Set(keys)];
  }
  return rules;
}
function portable(input, groups) {
  if (!input) return null;
  const used = input.used || [];
  if (!Array.isArray(used) || used.some((key) => typeof key !== 'string' || !/^[a-f0-9]{64}$/.test(key)))
    fail('Dấu nhận dạng ảnh không hợp lệ.');
  const result = { ...preferences(input, groups), ...photoRules(input), used: [...new Set(used)], enabled: false };
  if (input.daily) {
    const spec=daily.build(input.daily,groups,input.daily.profile,false,input.daily);
    if (JSON.stringify(daily.selectedIds(spec))!==JSON.stringify(result.ids))
      fail('Kiểm tra lại nơi đăng của lịch hằng ngày.');
    result.daily=spec;
  }
  return result;
}
function* files(dir, now, used, { gallery = false, scenes = readScenes(dir) } = {}) {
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
      (now - Math.max(st.birthtimeMs, st.mtimeMs) < 5000 &&
        !(gallery && /-tg-[a-p]{24}\.(jpg|png|webp)$/i.test(name)))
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
      const dispatch = sceneOf(name, scenes[key]);
      yield { key, name, buffer, type, ...(dispatch === undefined ? {} : {dispatch}) };
    }
  }
}
// Only the configured inbox is scanned. Telegram receives opaque references,
// never local paths. Hold the bytes for just the requested photo.
function photoShelf(dir, now, usedKeys, requested, booked = [], history, rules) {
  const waiting = [], used = [], seen = new Set(usedKeys);
  const hidden = new Set(rules?.hiddenPhotos), skip = new Set(rules?.skipPhotos);
  const lookup = history && indexPhotos(history);
  let selected;
  for (const file of files(folder(dir), now, new Set(), { gallery: true })) {
    const ref = file.key.slice(0, 32);
    const row = { name: file.name, ref, used: seen.has(file.key), booked: booked.includes(file.key) };
    if (file.dispatch) row.dispatch = true;
    if (hidden.has(file.key)) row.hidden = true;
    else if (skip.has(file.key)) row.skipNext = true;
    else if (lookup && row.used && !row.booked && lookup(file)) row.reusable = true;
    (row.hidden || row.skipNext || row.used || row.booked ? used : waiting).push(row);
    if (requested === ref) selected = file;
  }
  return { rows: waiting.concat(used.reverse()), waiting: waiting.length,
    reusable: used.filter(row => row.reusable).length, selected };
}
async function pickPhoto({ opts, db, render, now = Date.now, stopRequested, selected, slotAt }, excluded) {
  const dir = folder(opts.path);
  const priority = !selected && rotation.priority(opts.daily);
  const lookup = !selected && opts.daily?.reusePhotos && indexPhotos(db.history);
  let best, bestRank = Infinity, reason = '', skipped = 0, outside = 0;
  const used = new Set(db.inbox?.used || []);
  const unavailable = new Set([...reserved(db), ...excluded, ...(lookup ? [] : used),
    ...(db.inbox?.hiddenPhotos || []), ...(db.inbox?.skipPhotos || [])]);
  const stock = !selected && opts.daily?.stock;
  const time = !selected && slotAt != null && slots.local(slotAt).slice(11);
  const stockTurn = stock && rotation.stockSlot(opts.daily,time);
  const selection = !selected && !stockTurn && opts.daily?.slotProducts?.[time];
  const fixed = selection && !slotProducts.dynamic(selection);
  const prefer = selection && slotProducts.preference(opts.daily,selection,slotAt,db.history);
  for (const file of selected ? [selected] : files(dir, now(), unavailable)) {
    if (stopRequested()) fail('Đã dừng theo yêu cầu.');
    const old = lookup && used.has(file.key);
    const previous = old && lookup(file);
    if (old && !previous) continue;
    const isStock = topic => stockTurn && rotation.promoted(opts.daily,topic,file.name,time);
    const rankOf = topic => {
      if (isStock(topic)) return previous?.lastUse || 0;
      // An ordinary slot must never fall back to the promoted product,
      // even if that is the only fresh or reusable photo in the folder.
      const explicitVariant = fixed && specific(topic,file.name)===selection;
      if (stock && !rotation.otherProduct(opts.daily,topic,file.name,explicitVariant)) return Infinity;
      if (prefer) return prefer(topic,file.name,previous);
      return (stockTurn ? db.history.length + 1 : 0) +
        photoRank(priority ? priority(topic, file.name) : 0, previous, opts.daily, db.history.length);
    };
    const custom = matchProduct(opts, file);
    const setting = custom ? 'general' : opts.topic;
    // Avoid opening Chrome for a named photo that cannot improve the choice.
    // Unknown names still go through the usual local image recognition.
    const known = (stock || prefer || priority || old) && knownProduct(file, setting);
    if (known?.topic && rankOf(known.topic) >= bestRank) {
      if (!best) outside++;
      continue;
    }
    const pic = known?.skip ? known : await render(file, setting);
    if (custom && !pic.skip) {
      pic.topic = 'general';
      pic.reason = 'Mẫu sản phẩm riêng';
    }
    if (pic.skip) {
      reason = file.name + ' • ' + pic.skip;
      skipped++;
      continue;
    }
    const rank = rankOf(pic.topic);
    if (rank === Infinity) outside++;
    if (rank >= bestRank) continue;
    best = { file, pic, custom, previous, promoted:isStock(pic.topic) };
    bestRank = rank;
    if (rank === 0) break;
  }
  if (best) {
    if (fixed && !slotProducts.matches(selection,best.pic.topic,best.file.name))
      best.replaced = time+' · '+rotation.label(selection);
    return { ...best, skipped, reason };
  }
  if (fixed)
    return { empty: time+' · '+rotation.label(selection)+' · Không có ảnh phù hợp cho cả mặt hàng đã chọn và hàng thay thế. Bỏ qua khung này.' };
  if (reason) return { empty: 'Đã bỏ qua ' + skipped + ' ảnh. Kiểm tra ' + reason };
  if (!selected && (db.inbox?.hiddenPhotos?.length || db.inbox?.skipPhotos?.length))
    return { empty: 'Không còn ảnh phù hợp cho lượt này. Vào Ảnh chờ để xem ảnh đã ẩn hoặc tạm bỏ qua.' };
  if (stock && !stockTurn)
    return { empty: 'Thiếu ảnh sản phẩm khác. Bỏ qua khung này để không đăng thêm hàng tồn.' };
  if (outside && opts.daily.avoidRepeat && opts.daily.lastProduct)
    return { empty: 'Lượt trước · ' + rotation.label(opts.daily.lastProduct) +
      '. Chờ ảnh mặt hàng khác để tránh lặp. Giữ nguyên lượt xoay.' };
  if (outside) return { empty: 'Chưa có ảnh phù hợp cho các mặt hàng đã chọn. Giữ nguyên lượt xoay.' };
  if (lookup) return { empty: 'Chưa có ảnh mới hoặc ảnh cũ đủ điều kiện. Kiểm tra thư mục ảnh và lịch hẹn riêng.' };
  return { empty: 'Chưa có ảnh mới đủ điều kiện. Ảnh vừa chép cần chờ 5 giây.' };
}
async function composeFolder(input) {
  if (!input.selected && (input.opts.daily?.stock || input.opts.daily?.slotProducts) && input.slotAt == null) {
    // A preview follows the next free scheduled time, including when paused
    // or saved as a draft. The live runner supplies the actual due time.
    const {opts,db,now=Date.now}=input;
    const from=db.inbox?.nextAt && db.inbox.enabled && !db.paused ? db.inbox.nextAt-1 : now();
    input={...input,slotAt:slots.next(opts.daily,db.jobs,from)[0]};
  }
  const excluded = new Set();
  while (true) {
    const choice = await pickPhoto(input, excluded);
    if (choice.empty) return excluded.size
      ? { empty: 'Chưa có lời chào bán mới cho ảnh phù hợp. Bỏ qua lượt này để tránh trùng bài.' }
      : choice;
    try {
      // Only the first choice can spend a Gemini request in this slot.
      return await composePhoto(input, choice, excluded.size ? undefined : input.writer);
    } catch (error) {
      if (!(error instanceof NoFreshCopy) || !input.opts.daily?.reusePhotos || input.selected) throw error;
      excluded.add(choice.file.key);
    }
  }
}
async function composePhoto(input, choice, writer) {
  const { opts, db, mode, selected, stopRequested } = input;
  if (stopRequested()) fail('Đã dừng theo yêu cầu.');
  const { file, pic, custom, skipped, reason, previous } = choice;
  const writing = previous ? { ...opts, previousCaptions: previous.captions } : opts;
  const { text, variants, originals, sources } = await composeTexts(writing, file, pic.topic, db, custom, undefined, writer);
  const post = {
    mode,
    product: pic.topic,
    ids: opts.ids,
    text,
    variants,
    usePhoto: false,
    extra: [pic.url],
  };
  prepare(post, db.groups);
  const detail = specific(pic.topic, file.name);
  const topic = custom?.title || (detail === pic.topic ? labels[pic.topic] : catalog[detail].label);
  return {
    post,
    sources,
    ...(selected && !custom ? { originals } : {}),
    ...(previous ? { reused: true } : {}),
    ...(choice.promoted ? { promoted:true } : {}),
    ...(choice.replaced ? { replacement:'🔁 '+choice.replaced+' → chọn '+topic+' thay cho lượt này' } : {}),
    ...(input.slotAt && opts.daily?.slotProducts ? { slotLabel:rotation.slotLabel(opts.daily,slots.local(input.slotAt).slice(11)) } : {}),
    filename: file.name,
    dispatch: file.dispatch===true,
    key: file.key,
    reason: pic.reason,
    position: pic.position,
    topic,
    skipped,
    warning: reason,
  };
}
function createInbox({
  store,
  writer,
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
  let lastPreview;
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
    const slotLabels=opts.daily && Object.fromEntries(opts.daily.times.map(t=>[t,rotation.slotLabel(opts.daily,t)]));
    return { ...opts, count: used.length, labels, rotationSummary: rotation.summary(opts.daily), slotLabels };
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
  function configureDaily({plan,groups,profile,path:dir,enabled,confirm}) {
    if (confirm!==true || typeof enabled!=='boolean' || !profile || db.profile!==profile ||
        active || busy() || db.delivery || (db.paused && !db.remotePaused))
      fail('Máy đang bận hoặc tài khoản, lịch đã đổi. Kiểm tra lại trước khi lưu.');
    const current=settings();
    if (dir!==(current.enabled ? current.path : defaultPath)) fail('Thư mục ảnh đã đổi.');
    const spec=daily.build(plan,groups,profile,enabled,current.daily);
    const calendar=slots.validate(spec);
    const ids=daily.selectedIds(spec);
    const options=preferences({...current,ids,topic:'auto',awake:true},groups);
    const before={groups:db.groups,inbox:db.inbox,calendar:db.calendar};
    const updated={...options,...photoRules(current),enabled,path:folder(dir),used:current.used,daily:spec,
      nextAt:enabled ? slots.next(calendar,[],now())[0] : null,
      last:enabled ? 'Đã lưu lịch hằng ngày từ Telegram.' : 'Đã lưu khung giờ, chưa bật đăng.'};
    Object.assign(db,{calendar,groups,inbox:updated});
    try { store.save(); } catch(error) { Object.assign(db,before); throw error; }
    lastPreview=null;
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
      ...photoRules(before),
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
  async function preview(input, { readOnly = false } = {}) {
    if (active || busy()) fail('Đang xử lý một lượt khác.');
    if (!readOnly) lastPreview = null;
    active = true;
    resetStop();
    try {
      const opts = { ...preferences(input, db.groups), path: input.path };
      if (opts.topic === 'auto' && db.inbox?.daily && (readOnly || opts.path === db.inbox.path))
        opts.daily = db.inbox.daily;
      else if (readOnly && opts.topic === 'auto' && opts.path === defaultPath && daily.newScheduleUsesArchive(db))
        opts.daily = { reusePhotos: true };
      const result = await composeFolder({ opts, db, render, now, stopRequested, mode: 'draft', writer });
      if (result.empty) return result;
      const { post, ...info } = result;
      // Keep the actual reviewed bytes in the app. A UI request can only consume
      // this preview once and cannot supply a different photo, text or target.
      if (!readOnly && !result.reused && db.profile && !db.inbox?.enabled && !db.paused && !db.delivery &&
          (!opts.ids.length || (opts.ids.length === 1 && opts.ids[0] === personalDestination(db.profile).id))) {
        info.once = require('node:crypto').randomUUID();
        lastPreview = { ...result, id: info.once, profile: db.profile, at: now(), path: opts.path };
      }
      return { ...info, text: post.text, variants: post.variants, url: post.extra[0] };
    } finally {
      active = false;
    }
  }
  // This is independent of composing a post: never replace lastPreview, mark
  // an image used, run a model or change a scheduled delivery.
  async function viewPhoto(directory, ref, withLogo) {
    if (active || busy()) fail('Máy đang bận.');
    if (!/^[a-f0-9]{32}$/.test(ref)) return null;
    const opts = settings();
    const dir = opts.enabled ? opts.path : defaultPath;
    if (dir !== directory) return null;
    active = true;
    try {
      const { rows, selected } = photoShelf(dir, now(), opts.used, ref, reserved(db), undefined, opts);
      if (!selected) return null;
      const pic = await render(selected, 'general', withLogo ? 'logo' : 'original');
      if (pic.skip || !pic.url) fail('Không mở được ảnh này.');
      return { rows, index: rows.findIndex(r => r.ref === ref), url: pic.url, kept: pic.position === 'kept' };
    } finally {
      active = false;
    }
  }
  function setPhotoRule(directory, ref, action) {
    const opts=settings();
    if (active || busy() || opts.inFlight || directory !== (opts.enabled ? opts.path : defaultPath))
      fail('Thư mục đã đổi hoặc đang xử lý ảnh. Mở lại Ảnh chờ.');
    const {selected} = photoShelf(directory,now(),opts.used,ref);
    if (selected && (action==='dispatch'||action==='ordinary')) {
      correctScene(directory,selected.key,action==='dispatch');
      lastPreview=null;
      return;
    }
    if (!selected || !['hide','skip','restore'].includes(action)) fail('Ảnh đã đổi. Mở lại Ảnh chờ.');
    const key = selected.key, before = db.inbox;
    const updated = {...opts};
    for (const [field,mode] of [['hiddenPhotos','hide'],['skipPhotos','skip']]) {
      const keys = new Set(opts[field]);
      if (action === mode) keys.add(key);
      else keys.delete(key);
      if (keys.size) updated[field] = [...keys];
      else delete updated[field];
    }
    db.inbox=updated;
    try { store.save(); } catch(error) { db.inbox=before; throw error; }
    lastPreview=null;
  }
  function selectedPhoto(directory, ref) {
    const opts = settings();
    if (!/^[a-f0-9]{32}$/.test(ref) || directory !== (opts.enabled ? opts.path : defaultPath))
      fail('Thư mục ảnh đã thay đổi. Hãy chọn lại.');
    const { selected } = photoShelf(directory, now(), opts.used, ref);
    if (!selected) fail('Không còn ảnh đã chọn. Hãy mở lại danh sách ảnh.');
    if (reserved(db).includes(selected.key)) fail('Ảnh này đã có lịch chờ.');
    return selected;
  }
  function identifyPhoto(directory, ref) {
    const file = selectedPhoto(directory, ref);
    return { key: file.key, name: file.name, used: settings().used.includes(file.key),
      ...(file.dispatch ? {dispatch:true} : {}) };
  }
  async function planPhoto(directory, ref, ids, skipped = [], groups = db.groups) {
    if (active || busy()) fail('Máy đang bận. Thử lại sau.');
    active = true;
    resetStop();
    try {
      const selected = selectedPhoto(directory, ref);
      const current = settings();
      const opts = { ...preferences({ ...current, ids, topic: 'auto' }, groups), path: directory, skipped };
      const draft = await composeFolder({ opts, db:{...db,groups}, render, now, stopRequested, mode:'post', selected, writer });
      if (draft.empty) fail('Không nhận diện được ảnh này. Hãy đặt tên tệp theo sản phẩm.');
      verifyGroupPosts(draft.post, store, groups);
      return draft;
    } finally { active = false; }
  }
  function takeProfilePreview(input) {
    const draft = lastPreview;
    lastPreview = null;
    if (!draft || input?.confirm !== true || draft.id !== input.id ||
        !db.profile || db.profile !== draft.profile || now() - draft.at > 300000)
      fail('Cần xem lại ảnh và tài khoản trước khi đăng một lần.');
    if (active || busy() || db.inbox?.enabled || db.paused || db.delivery ||
        db.jobs?.some(j => j.mode === 'post' && ['queued', 'working'].includes(j.status)))
      fail('Đang có lịch khác hoặc lịch tạm dừng. Đã dừng đăng một lần.');
    const { used, hiddenPhotos=[], skipPhotos=[] } = settings();
    const current = files(folder(draft.path), now(), new Set([...used,...hiddenPhotos,...skipPhotos,...reserved(db)])).next().value;
    if (!current || current.key !== draft.key || current.name !== draft.filename)
      fail('Ảnh đã đổi hoặc đã dùng. Bấm Xem thử để kiểm tra lại.');
    const target = personalDestination(db.profile);
    const post = {
      ...draft.post, mode: 'post', confirm: true, ids: [target.id], variants: null,
      folderFile: draft.filename,
    };
    const prepared = prepare(post, [target]);
    const [photo] = prepared.files;
    if (prepared.files.length !== 1 ||
        (photo.buffer.toString('ascii', 6, 22) !== 'VuDatAgentLogoV1' &&
          !(draft.position === 'kept' && logo().known.includes(hash(photo.buffer)))))
      fail('Chưa xác nhận được một ảnh có logo Vũ Đạt.');
    return { post, target, key: draft.key };
  }
  function reservePhoto(key) {
    if (!db.inbox) db.inbox = settings();
    if (db.inbox.used.includes(key)) fail('Ảnh này đã được dùng.');
    // Persist with the sending record, before the Facebook click.
    db.inbox.used.push(key);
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
        const route=opts.daily && daily.verifyDaily(opts,db,at);
        const selectedOpts=route ? {...opts,ids:route.ids} : opts;
        const draft = await composeFolder({ opts:selectedOpts, db, render, now, stopRequested, mode: 'post', writer, slotAt:at });
        if (stopRequested()) fail('Đã dừng theo yêu cầu.');
        // Only a real automatic slot consumes a skip. Previews and a collision
        // with a one-off booking must leave the owner's choice untouched.
        if (now() - at <= 120000) delete opts.skipPhotos;
        if (draft.empty) job.note = draft.empty;
        else if (now() - at > 120000) job.note = 'Xử lý ảnh quá 2 phút, bỏ qua giờ này.';
        else {
          const { post, key, filename } = draft;
          if (!post.ids.length) fail('Chưa chọn nhóm.');
          if (route) {
            daily.verifyDaily(opts,db,at);
            post.mobile={profile:opts.daily.profile,targets:route.targets,photo:key};
            checkMobile({...post,folderFile:filename},db.groups,db.profile);
          }
          verifyGroupPosts(post, store);
          opts.inFlight = key;
          if (!draft.reused) opts.used.push(key);
          store.save();
          const { outcome, attempted } = await run({ ...post, folderFile: filename, confirm: true });
          if (outcome.kind==='ok' || attempted) daily.advance(opts.daily,at,post.product,filename,draft.promoted);
          delete opts.inFlight;
          if (!draft.reused && outcome.kind !== 'ok' && attempted === false && !db.delivery) opts.used.pop();
          if (outcome.kind !== 'ok') fail(filename + ' • ' + outcome.text);
          if (draft.promoted) rotation.consumeStock(opts.daily);
          job.note =
            (draft.replacement ? draft.replacement+' · ' : '') +
            (draft.promoted ? (rotation.stockLabel(opts.daily) || '📦 Đã đủ lượt ưu tiên') + ' · ' : '') +
            (draft.reused ? '♻️ Ảnh cũ · Bài mới · ' : '') +
            filename +
            ' • ' +
            draft.topic +
            ' • ' +
            outcome.text +
            (Object.keys(draft.sources).length ? ' · ' + [...new Set(Object.values(draft.sources))].join(' · ') : '') +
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
    configureDaily,
    disable,
    resume,
    preview,
    viewPhoto,
    setPhotoRule,
    identifyPhoto,
    planPhoto,
    takeProfilePreview,
    reservePhoto,
    tick,
    get active() {
      return active;
    },
  };
}
module.exports = { createInbox, composeFolder, folder, portable, preferences, files, photoShelf };
