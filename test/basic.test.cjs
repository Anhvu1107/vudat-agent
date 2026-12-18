'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs'),
  os = require('node:os'),
  path = require('node:path');
const { group, parseGroups, prepare, openStore } = require('../lib/store.cjs');
const { products, write, understand } = require('../ui/catalog.js');
const { checkTarget } = require('../lib/browser.cjs');
const ai = require('../lib/ai.cjs');

test('Nhận diện sản phẩm và giữ đúng số liệu đã biết', () => {
  assert.deepEqual(understand('Soạn ngắn cho cửa inox 430'), { id: 'door430', tone: 'short' });
  assert.deepEqual(understand('Tấm panel cho chủ kho'), { id: 'panel', tone: 'owner' });
  assert.equal(understand('nẹp V ngoài').id, 'trim');
  assert.equal(understand('bản lề cửa kho lạnh').id, 'parts');
  assert.ok(understand('cửa kho lạnh').error);
  assert.ok(understand('cửa 304 và 430').error);
  for (const p of products) {
    for (const tone of ['short', 'trade', 'owner']) {
      const text = write(p, tone);
      assert.match(text, /0363 003 507/);
      assert.ok(!text.includes('undefined'));
      const result = prepare({ product: p.id, text, extra: [], usePhoto: true }, []);
      assert.ok(result.files[0].buffer.length > 10000);
    }
  }
  assert.throws(() => prepare({ product: 'door304', text: 'inox 430', extra: [] }, []));
});
test('Chỉ nhận link nhóm thật và chống chuyển hướng sang nhóm khác', () => {
  const list = parseGroups(
    'Điện lạnh | https://m.facebook.com/groups/XxY/?ref=feed\nhttps://www.facebook.com/groups/xxy\nfacebook.com/groups/11'
  );
  assert.equal(list.length, 2);
  assert.equal(list[0].url, 'https://www.facebook.com/groups/xxy/');
  for (const u of [
    'https://fakesite.example/groups/12',
    'https://www.facebook.com@ex.org/groups/1',
    'https://www.facebook.com/groups/../',
    'https://facebook.com/groups/feed',
    'https://facebook.com/groups/1/posts/2',
    'https://facebook.com/groups/1?pass\nx',
  ])
    assert.throws(() => group(u));
  assert.throws(() => checkTarget({ url: () => list[0].url, isClosed: () => false }, list[1], null));
});
test('Không lặp lại lượt gửi kể cả khi mở lại ứng dụng', () => {
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'vd-unit-'));
  const s = openStore(folder);
  const g = { ...group('facebook.com/groups/111'), name: 'Thử' };
  const post = prepare({ product: 'panel', text: 'Panel', extra: [], ids: ['111'] }, [g]);
  const update = s.history(g, post, 'sending', 'abc', 'post');
  assert.throws(() => openStore(folder).check(post));
  update('posted', 'ok');
  assert.throws(() => openStore(folder).check(post));
  assert.throws(() => s.check({ ...post, key: post.key }));
  assert.doesNotThrow(() => s.check({ ...post, key: 'post2' }));
});
test('AI chỉ dùng localhost, loại model cloud, giữ các chữ số', async (t) => {
  const old = global.fetch;
  t.after(() => {
    global.fetch = old;
  });
  let answer = 'Cửa inox 304';
  global.fetch = async (url) => {
    assert.match(url, /^http:\/\/127\.0\.0\.1:11434\/api\//);
    return {
      ok: true,
      json: async () =>
        url.endsWith('tags')
          ? {
              models: [
                { name: 'local', size: 2e9 },
                { name: 'test:cloud', size: 2e9 },
              ],
            }
          : { response: answer },
    };
  };
  assert.deepEqual(await ai.models(), ['local']);
  assert.equal(await ai.rewrite('local', 'inox 304'), answer);
  answer = 'Cửa inox 430';
  await assert.rejects(ai.rewrite('local', 'inox 304'));
  await assert.rejects(ai.rewrite('test:cloud', 'inox 304'));
});
