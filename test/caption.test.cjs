'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { caption } = require('../lib/caption.cjs');
const { hash } = require('../lib/store.cjs');
const { filename } = require('../lib/recognize.cjs');
const { catalog, specific, drafts, format } = require('../ui/sales.js');
const { composeTexts } = require('../lib/copy.cjs');
const { products, phone, write } = require('../ui/catalog.js');
const ai = require('../lib/ai.cjs');

const subjects = {
  door: /cửa kho lạnh/,
  door304: /cửa kho lạnh inox 304/,
  door430: /cửa kho lạnh inox 430/,
  sheet: /panel/,
  panel: /panel EPS/,
  trim: /nẹp U/,
  parts: /(?:phụ kiện|bản lề).*cửa kho lạnh/,
  general: /kho lạnh/,
  nepu: /nẹp U/, nepv: /nẹp V/, flat: /thanh la/,
  hinge: /bản lề/, lock: /tay khóa/, seal: /gioăng/, sliding: /phụ kiện cửa trượt/,
};
function checkOffer(text, topic, tone) {
  const first = text.split('\n')[0];
  assert.match(first, /Vũ Đạt/);
  assert.match(first, /nhận (làm|gia công|đơn|cung cấp)|sản xuất|bán |cung cấp|đặt (hàng |trực tiếp|.+ trực tiếp)/i);
  assert.match(first, new RegExp(subjects[topic].source, 'i'));
  assert.doesNotMatch(first, /[?？]|cần mua|tìm mua|xin báo giá/i);
  assert.match(text, /báo giá/i);
  assert.equal(text.split(phone).length, 2);
  if (topic === 'door') assert.doesNotMatch(text, /304|430|inox/i);
  if (topic === 'sheet') assert.doesNotMatch(text, /EPS|PIR|\bPU\b/);
  if (tone === 'owner') assert.doesNotMatch(text, /anh em/i);
}

const base = { contact: phone, ids: ['a'], history: [], jobs: [], key: '00000000' };
test('Mọi mẫu soạn tay và ảnh tự động đều chào bán đúng sản phẩm ngay dòng đầu', () => {
  for (const tone of ['trade', 'owner', 'short']) {
    for (const item of products) checkOffer(write(item, tone), item.id, tone);
    for (const topic of Object.keys(catalog)) {
      const list = drafts(topic, tone);
      assert.ok(new Set(list.map(row => row.body)).size >= 6);
      assert.ok(new Set(list.map(row => row.head)).size >= 12);
      assert.equal(new Set(list.map(row => format(row, phone))).size, list.length);
      for (let seed = 0; seed < list.length; seed++) {
        const key = seed.toString(16).padStart(8, '0');
        const text = caption({ ...base, topic, tone, key });
        assert.equal(text, format(list[seed], phone));
        assert.equal(text.split('\n').length, 3);
        assert.ok(text.length <= 180, text);
        assert.ok(text.split('\n')[0].length <= 75, text);
        assert.doesNotMatch(text, /giảm giá|miễn phí|rẻ nhất|cam kết|có sẵn|giao ngay|xả kho/i);
        checkOffer(text, topic, tone);
      }
    }
  }
});

test('Luân phiên tình huống, giọng văn và nơi đăng mà không thay đổi bản xem thử', async () => {
  const db = { jobs: [], history: [] }, opts = { ids: ['a','b','c','d'], contact: phone };
  for (const [id, row] of Object.entries(catalog)) {
    const file = { key: '12344567', name: row.code + '-tg-bcabc.jpg' };
    const topic = filename(file.name);
    assert.equal(specific(topic, file.name), id);
    const batch = await composeTexts(opts, file, topic, db);
    const posts = Object.values(batch.variants);
    assert.deepEqual(await composeTexts(opts, file, topic, db), batch);
    assert.equal(new Set(posts.map(text => text.split('\n')[0])).size, 4, id);
    assert.equal(new Set(posts.map(text => text.split('\n')[1])).size, 4, id);
    for (const text of posts) checkOffer(text, id, 'trade');
  }
  const used = new Set();
  for (let i = 0; i < 8; i++) {
    const text = caption({ ...base, topic:'door304', history:db.history, key:hash('file' + i) });
    used.add(text.split('\n')[1]);
    db.history.unshift({ groupId:'a', mode:'post', status:'posted', caption:text,
      key:hash(text.toLowerCase().replace(/\s+/g, ' ')) });
  }
  assert.equal(used.size, 8);
  assert.equal(specific('trim', 'Nep-U-V.jpg'), 'trim');
  assert.equal(specific('parts', 'Ban-le-Tay-khoa.jpg'), 'parts');
});

test('Giữ giọng người bán khi đổi nhóm, đọc được cả lịch sử cách dòng cũ', () => {
  const first = caption({ ...base, topic:'door' });
  const history = [{ mode:'post', status:'posted', groupId:'elsewhere', caption:first.replaceAll('\n','\n\n') }];
  const next = caption({ ...base, topic:'door', history });
  for (const i of [0,1]) assert.notEqual(first.split('\n')[i], next.split('\n')[i]);
  const skipped = [next];
  for (let i = 0; i < 11; i++) skipped.push(caption({ ...base, topic:'door', history, skipped }));
  assert.equal(new Set(skipped).size, 12);
  assert.equal(new Set(skipped.map(t => t.split('\n')[1])).size, 12);
  assert.equal(caption({ ...base, topic:'door', history }), next);
});

test('Tránh bài đã đăng hoặc đã hẹn mà vẫn giữ lời chào bán và thông tin riêng', () => {
  const facts = 'Xưởng nhận tư vấn cho anh em thi công.';
  const opts = { ...base, topic: 'door', tone: 'owner', facts };
  const keyOf = (text) => hash(text.toLowerCase().replace(/\s+/g, ' '));
  const first = caption(opts);
  const history = [{ mode: 'post', status: 'posted', groupId: 'a', key: keyOf(first) }];
  const next = caption({ ...opts, history });
  const jobs = [{ status: 'queued', ids: ['a'], key: keyOf(next) }];
  const last = caption({ ...opts, history, jobs });
  assert.equal(new Set([first, next, last]).size, 3);
  assert.ok(last.includes(facts));
  checkOffer(last.replace(facts, ''), 'door', 'owner');
});

test('AI viết lại được phần thân nhưng không được biến xưởng thành người hỏi mua', async (t) => {
  const source = caption({ ...base, topic: 'door' });
  let answer = source.replace(/^[^\n]+/, 'Cần báo giá cửa kho lạnh theo ô chờ thực tế?');
  t.mock.method(global, 'fetch', async (url) => ({
    ok: true,
    json: async () => url.endsWith('tags')
      ? { models: [{ name: 'local', size: 2e9 }] }
      : { response: answer },
  }));
  await assert.rejects(ai.rewrite('local', source), /lời chào bán/);
  answer = source.replace('Anh em gửi', 'Anh em cứ gửi');
  assert.notEqual(answer, source);
  assert.equal(await ai.rewrite('local', source), answer);
});
