'use strict';
const { caption } = require('./caption.cjs');
const { fail, hash, prepare } = require('./store.cjs');
const { filename } = require('./recognize.cjs');
const ai = require('./ai.cjs');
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
async function composeTexts(opts, file, topic, db, custom, rewrite = ai.rewrite) {
  const byTone = new Map(),
    variants = Object.create(null);
  for (const id of opts.ids.length ? opts.ids : ['preview']) {
    const tone = opts.tones?.[id] || 'trade';
    if (!byTone.has(tone)) {
      let text = custom
        ? [custom.title, custom.body, 'Zalo ' + opts.contact].join('\n\n')
        : caption({
            topic,
            key: file.key,
            contact: opts.contact,
            history: db.history,
            ids: opts.ids,
            jobs: db.jobs,
            tone,
            facts: opts.facts,
          });
      if (custom && opts.facts) text += '\n\n' + opts.facts;
      if (opts.model) {
        const revised = await rewrite(opts.model, text);
        const facts = (s) => (s.toLowerCase().match(/\b(?:eps|pir|pu|inox|[0-9]+)\b/g) || []).join('|');
        if (
          facts(revised) !== facts(text) ||
          !revised.includes(opts.contact) ||
          /https?:|www\.|bảo hành|giảm giá|miễn phí|cam kết|khuyến mãi|[₫$]/i.test(revised)
        )
          fail('AI đổi dữ kiện hoặc thêm lời hứa. Cần kiểm tra nội dung trước khi đăng.');
        text = revised;
      }
      byTone.set(tone, text);
    }
    variants[id] = byTone.get(tone);
  }
  return { variants, text: variants[opts.ids[0] || 'preview'] };
}
function verifyGroupPosts(data, store) {
  const post = prepare(data, store.db.groups);
  for (const g of post.targets) store.check(forGroup(post, data.variants, g));
}
module.exports = { writingOptions, matchProduct, forGroup, composeTexts, verifyGroupPosts };
