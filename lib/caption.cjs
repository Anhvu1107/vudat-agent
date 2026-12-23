'use strict';
const { hash } = require('./store.cjs');
const { drafts, format } = require('../ui/sales.js');
const { dispatchDrafts } = require('./pitches.cjs');
const digest = text => hash(text.toLowerCase().replace(/\s+/g, ' '));
class NoFreshCopy extends Error {
  constructor() { super('Đã dùng hết các bài về mặt hàng này. Hãy bổ sung nội dung mới.'); }
}
// Ignore changes to a contact footer, spacing or punctuation when reusing a photo.
const copySignature = text => text.normalize('NFC').toLowerCase()
  .replace(/^(?:nhận báo giá qua )?zalo[^\r\n]*$/gmu,'')
  .replace(/[^\p{L}\p{N}]/gu,'');

// A preview must agree with the scheduler: no random numbers, time or writes.
// Newest posts come first. Rank by story, then headline, ignoring the footer.
function caption({ topic, key, contact, history, ids, jobs, tone = 'trade', facts = '', batch = [], skipped = [], pool, blockedCopy, dispatch }) {
  const posts = history.filter(r => r.mode === 'post' && r.status !== 'cleared');
  const previous = posts.filter(r => ids.includes(r.groupId));
  const queued = jobs.filter(j => j.status === 'queued' && j.ids.some(id => ids.includes(id)));
  const used = new Set(previous.map(row => row.key));
  for (const text of skipped) used.add(digest(text));
  for (const job of queued) for (const id of ids)
    if (job.ids.includes(id)) used.add(job.keys?.[id] ?? job.key);
  // Different bookings for the same photo should also vary between destinations.
  // Only a post at this destination blocks a match permanently.
  const elsewhere = posts.filter(r => !ids.includes(r.groupId)).slice(0, 40);
  const recent = [...skipped, ...batch].reverse()
    .concat([...previous, ...elsewhere].map(r => r.caption).filter(Boolean));
  const heads = new Map(), bodies = new Map();
  recent.forEach((text, index) => {
    const [head, body] = text.split(/[\r\n]+/, 2);
    if (!heads.has(head)) heads.set(head, index);
    if (body && !bodies.has(body)) bodies.set(body, index);
  });
  const choices = pool || (dispatch ? dispatchDrafts(topic,tone) : drafts(topic, tone));
  const start = parseInt(key.slice(0, 8), 16) || 0;
  let best;
  for (let i = 0; i < choices.length; i++) {
    const draft = choices[(start + i) % choices.length];
    const text = format(draft, contact, facts);
    if (used.has(digest(text)) || blockedCopy?.has(copySignature(text))) continue;
    const bodyAge = bodies.get(draft.body) ?? Infinity;
    const headAge = heads.get(draft.head) ?? Infinity;
    // A complete pitch is one idea. Don't recycle it under a different heading.
    if (pool && (bodyAge < Infinity || batch.includes(text))) continue;
    const repeated = batch.includes(text);
    if (!best || (best.repeated && !repeated) ||
        (best.repeated === repeated && (bodyAge > best.bodyAge ||
          (bodyAge === best.bodyAge && headAge > best.headAge))))
      best = { text, repeated, bodyAge, headAge };
    if (!repeated && bodyAge === Infinity && headAge === Infinity) break;
  }
  if (!best && pool) return '';
  if (!best) throw new NoFreshCopy();
  return best.text;
}
module.exports = { caption, copySignature, NoFreshCopy };
