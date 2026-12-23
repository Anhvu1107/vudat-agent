'use strict';
const { caption, copySignature, NoFreshCopy } = require('./caption.cjs');
const { fail, hash, prepare } = require('./store.cjs');
const { filename } = require('./recognize.cjs');
const ai = require('./ai.cjs');
const { specific } = require('../ui/sales.js');
const { pitches } = require('./pitches.cjs');
const { sceneLabel } = require('./photo-scenes.cjs');
const styles = ['trade', 'owner', 'short'];
function writingOptions(data, ids) {
  const tones = Object.fromEntries(
    ids.map((id) => [id, styles.includes(data.tones?.[id]) ? data.tones[id] : 'trade'])
  );
  const model = String(data.model || '').trim();
  if (model && (!/^[\w.:/-]{1,120}$/.test(model) || /cloud/i.test(model)))
    fail('Chỉ dùng tên mô hình Ollama cục bộ.');
  const facts = String(data.facts || '').trim();
  if (facts.length > 360 || /\b(304|430|EPS|PIR|PU)\b/i.test(facts))
    fail('Thông tin chung áp dụng cho mọi ảnh. Hãy bỏ thông số riêng của sản phẩm.');
  const products = String(data.products || '').trim();
  const rows = products ? products.split(/\r?\n/) : [];
  if (rows.length > 30) fail('Tối đa 30 mẫu riêng.');
  const keys = new Set();
  for (const raw of rows) {
    const [key, title, body, ...extra] = raw.split('|').map((x) => x.trim());
    if (
      !/^[a-z][a-z0-9]{2,29}$/i.test(key) ||
      filename(key + '.jpg') ||
      keys.has(key.toLowerCase()) ||
      !title ||
      title.length > 80 ||
      !body ||
      body.length > 480 ||
      extra.length
    )
      fail('Kiểm tra mẫu sản phẩm riêng. Mỗi dòng cần một mã riêng, tên và nội dung.');
    keys.add(key.toLowerCase());
  }
  return { tones, model, facts, products };
}
function matchProduct(opts, file) {
  if (
    !opts.products ||
    opts.topic !== 'auto' ||
    filename(file.name) ||
    require('./workshop-photos.json')[file.key]
  )
    return null;
  const prefix = file.name.split(/[._ -]/)[0].toLowerCase();
  for (const raw of opts.products.split(/\r?\n/)) {
    const [key, title, body] = raw.split('|').map((x) => x.trim());
    if (key.toLowerCase() === prefix) return { title, body };
  }
}
function forGroup(post, variants, g) {
  const text = variants?.[g.id] ?? post.text;
  if (typeof text !== 'string' || !text.trim() || text.length > 5000) fail('Bài cho nhóm chưa hợp lệ.');
  return { ...post, text, key: hash(text.toLowerCase().replace(/\s+/g, ' ')), targets: [g] };
}
function localCopy(args) {
  if (!args.dispatch && args.tone !== 'short') {
    const pool = pitches(args.topic).filter(d => args.tone !== 'owner' || !/anh em|đội thi công/i.test(d.head+d.body));
    const text = caption({...args,pool});
    if (text) return text;
  }
  return caption(args);
}
async function composeTexts(opts, file, topic, db, custom, rewrite = ai.rewrite, writer) {
  const variants = Object.create(null), batch = [], rewrites = new Map(), sources = Object.create(null);
  const useGemini = !custom && !opts.model && writer?.view().enabled;
  const blockedCopy = opts.previousCaptions && new Set(opts.previousCaptions.map(copySignature));
  const skipped = blockedCopy ? [...opts.previousCaptions, ...(opts.skipped || [])] : opts.skipped;
  let fetchAllowed = true;
  for (const id of opts.ids.length ? opts.ids : ['preview']) {
    const tone = opts.tones?.[id] || 'trade';
    const args = {
      topic:specific(topic,file.name), key:file.key, contact:opts.contact,
      dispatch:!custom && (file.dispatch ?? sceneLabel(file.name)) === true,
      history:db.history, ids:opts.ids.length ? [id] : [], jobs:db.jobs, tone,
      facts:opts.facts, skipped, batch, blockedCopy,
    };
    let text;
    if (custom) text = [custom.title, custom.body, 'Zalo ' + opts.contact, opts.facts].filter(Boolean).join('\n\n');
    if (useGemini) {
      const result = await writer.pick(args,fetchAllowed);
      if (result.requested || !result.text) fetchAllowed = false;
      text = result.text;
      sources[id] = text ? result.note : result.note + ' Dùng bài trên máy.';
      if (text && blockedCopy?.has(copySignature(text))) {
        text = '';
        sources[id] = 'Tránh trùng bài cũ. Dùng bài trên máy.';
      }
    }
    if (!text) text = opts.model ? caption(args) : localCopy(args);
    batch.push(text);
    if (opts.model) {
      if (!rewrites.has(text)) {
        const revised = await rewrite(opts.model, text);
        const facts = (s) => (s.toLowerCase().match(/\b(?:eps|pir|pu|inox|[0-9]+)\b/g) || []).join('|');
        if (
          facts(revised) !== facts(text) ||
          !revised.includes(opts.contact) ||
          /https?:|www\.|bảo hành|giảm giá|miễn phí|cam kết|khuyến mãi|[₫$]/i.test(revised)
        )
          fail('AI đổi dữ kiện hoặc thêm lời hứa. Cần kiểm tra nội dung trước khi đăng.');
        if (!custom && revised.split(/\r?\n/, 1)[0] !== text.split('\n', 1)[0])
          fail('AI đã thay đổi lời chào bán của xưởng. Kiểm tra lại nội dung.');
        rewrites.set(text, revised);
      }
      text = rewrites.get(text);
    }
    if (blockedCopy) {
      if (blockedCopy.has(copySignature(text)) && opts.model) text = batch.at(-1);
      if (blockedCopy.has(copySignature(text))) throw new NoFreshCopy();
      blockedCopy.add(copySignature(text));
    }
    variants[id] = text;
  }
  // Keep the source drafts in memory so a local model cannot cause the same
  // source to be selected again when the user asks for another version.
  return { variants, text: variants[opts.ids[0] || 'preview'], originals: batch, sources };
}
function verifyGroupPosts(data, store, groups = store.db.groups) {
  const post = prepare(data, groups);
  for (const g of post.targets) store.check(forGroup(post, data.variants, g));
}
module.exports = { writingOptions, matchProduct, forGroup, localCopy, composeTexts, verifyGroupPosts };
