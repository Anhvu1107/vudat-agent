'use strict';
const known = require('./workshop-photos.json');
const { fail } = require('./store.cjs');
const path = require('node:path');
const base = path.resolve(__dirname, '../runtime/clip');
const labels = {
  auto: 'Theo tên file, sau đó dùng AI',
  sheet: 'Panel chưa rõ vật liệu',
  general: 'Vật tư kho lạnh',
  door: 'Cửa kho lạnh',
  door304: 'Cửa inox 304',
  door430: 'Cửa inox 430',
  panel: 'Panel EPS',
  parts: 'Phụ kiện cửa',
  trim: 'Nẹp và thanh la',
};

async function embedding(bytes) {
  if (bytes.length !== 224 * 224 * 4) fail('Không đọc được ảnh thu nhỏ.');
  const ort = require(path.join(base, 'node_modules/onnxruntime-node'));
  const model = await ort.InferenceSession.create(path.join(base, 'vision_model_quantized.onnx'), {
    executionProviders: ['cpu'],
    intraOpNumThreads: 2,
    interOpNumThreads: 1,
  });
  try {
    const area = 224 * 224,
      pixels = new Float32Array(area * 3);
    for (let c = 0; c < 3; c++) {
      const mean = [0.48145466, 0.4578275, 0.40821073][c],
        std = [0.26862954, 0.26130258, 0.27577711][c];
      for (let i = 0; i < area; i++) pixels[c * area + i] = (bytes[4 * i + c] / 255 - mean) / std;
    }
    const { image_embeds: output } = await model.run({
      pixel_values: new ort.Tensor('float32', pixels, [1, 3, 224, 224]),
    });
    const norm = Math.hypot(...output.data);
    return Array.from(output.data, (x) => x / norm);
  } finally {
    await model.release();
  }
}
async function scores(bytes) {
  return rankEmbedding(await embedding(bytes));
}
function rankEmbedding(vec) {
  const compare = (v) => v.reduce((s, x, i) => s + x * vec[i], 0);
  const refs = require(path.join(base, 'workshop.json'));
  const closest = refs
    .map((r) => ({ topic: r.topic, score: compare(r.vec) }))
    .sort((a, b) => b.score - a.score);
  const first = closest[0],
    second = closest.find((o) => o.topic !== first.topic);
  if (first.score > 0.81 && first.score - second.score > 0.06) return [first, second];
  const vectors = require(path.join(base, 'vectors.json'));
  return Object.entries(vectors)
    .map(([topic, v]) => ({ topic, score: compare(v) }))
    .sort((a, b) => b.score - a.score);
}
function filename(name) {
  const n = path
    .parse(name)
    .name.toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/[^a-z0-9]+/g, ' ')
    .replace(/([a-z])(\d)/g, '$1 $2')
    .replace(/(\d)([a-z])/g, '$1 $2')
    .replace(/\bcua(kholanh)?(inox)?\b/g, 'cua ');
  if (/\b(?:pu|pir|pur|rockwool|glasswool|xps|puf)\b/.test(n)) return 'conflict';
  if (/\bpanel\b/.test(n) && /\bcua\b/.test(n)) return 'conflict';
  const trim = /\b(nep|nep[uv]|thanh ?la|op goc)\b/.test(n);
  const parts = /\b(phu kien|tay ?khoa|ban ?le|gioang|gioan cua|ron cua|chi tiet cua truot)\b/.test(n);
  if (trim && parts) return 'conflict';
  if (trim) return 'trim';
  if (parts) return 'parts';
  if (/\bvat tu kho lanh\b/.test(n)) return 'general';
  if (/\bcua\b/.test(n)) {
    const grades = ['304', '430'].filter((g) => new RegExp('\\b' + g + '\\b').test(n));
    if (grades.length > 1) return 'conflict';
    return grades.length === 1 ? 'door' + grades[0] : 'door';
  }
  if (/\beps\b/.test(n)) return 'panel';
  if (/\b(panel|tam cach nhiet)\b/.test(n)) return 'sheet';
}
function knownProduct(file, setting) {
  const exact = known[file.key],
    hint = filename(file.name);
  const compatible = (a, b) =>
    !a ||
    !b ||
    a === b ||
    (['panel', 'sheet'].includes(a) && ['panel', 'sheet'].includes(b)) ||
    a === 'general' ||
    b === 'general' ||
    (a.startsWith('door') && b.startsWith('door') && [a, b].includes('door'));
  const fixed = setting === 'auto' ? null : setting;
  if (hint === 'conflict')
    return { skip: 'Tên file có nhiều loại hàng hoặc vật liệu chưa được hỗ trợ. Kiểm tra lại tên ảnh.' };
  if (!compatible(hint, exact) || !compatible(hint, fixed) || !compatible(exact, fixed))
    return {
      skip: 'Tên ảnh, mẫu xưởng hoặc loại hàng đã chọn không khớp. Kiểm tra lại trước khi đăng.',
    };
  if (fixed) return { topic: fixed, reason: 'Theo sản phẩm đã chọn' };
  if (hint === 'sheet' && exact === 'panel') return { topic: exact, reason: 'Khớp ảnh mẫu của xưởng' };
  if (hint && hint !== 'door') return { topic: hint, reason: 'Theo tên ảnh' };
  if (exact) return { topic: exact, reason: 'Khớp ảnh mẫu của xưởng' };
  if (hint) return { topic: hint, reason: 'Theo tên ảnh' };
}
async function classify(file, setting, image) {
  const known = knownProduct(file, setting);
  if (known) return known;
  let rank;
  try {
    rank = await scores(Buffer.from(image.pixels, 'base64'));
  } catch {
    fail('Không chạy được AI ảnh. Kiểm tra thư mục runtime/clip hoặc chọn sản phẩm cố định.');
  }
  const [first, second] = rank;
  if (!Object.hasOwn(labels, first.topic))
    return { skip: 'Có thể là ảnh cá nhân, tài liệu hoặc ảnh ngoài sản phẩm.' };
  if (first.score < 0.2 || first.score - second.score < 0.012)
    return { skip: 'Chưa rõ mặt hàng. Đặt tên ảnh theo sản phẩm để dùng.' };
  return { topic: first.topic === 'panel' ? 'sheet' : first.topic, reason: 'AI nhận diện trên máy' };
}
async function renderFile(panel, ui, file, setting, view) {
  if (panel.url() !== ui) fail('Cần mở đúng cửa sổ trợ lý.');
  const input = panel.locator('#inboxRenderer');
  await input.setInputFiles(
    { name: file.name, mimeType: file.type, buffer: file.buffer },
    { timeout: 10000 }
  );
  const pic = await input.evaluate(
    async (el, { needPixels, mark }) => {
      const file = el.files[0];
      el.value = '';
      try {
        const src = await branding.importFile(file);
        const { url, position } = await branding.render(src, {
          enabled: mark,
          place: 'smart',
          size: 38,
          opacity: 68,
        });
        let pixels;
        if (needPixels) {
          const bmp = await createImageBitmap(file, { imageOrientation: 'from-image' });
          try {
            const c = document.createElement('canvas');
            c.width = c.height = 224;
            const ctx = c.getContext('2d');
            ctx.fillStyle = '#fff';
            ctx.fillRect(0, 0, 224, 224);
            ctx.imageSmoothingQuality = 'high';
            const size = Math.min(bmp.width, bmp.height);
            ctx.drawImage(
              bmp,
              (bmp.width - size) / 2,
              (bmp.height - size) / 2,
              size,
              size,
              0,
              0,
              224,
              224
            );
            const bytes = ctx.getImageData(0, 0, 224, 224).data;
            let raw = '';
            for (let i = 0; i < bytes.length; i += 8192)
              raw += String.fromCharCode(...bytes.subarray(i, i + 8192));
            pixels = btoa(raw);
          } finally {
            bmp.close();
          }
        }
        return { url, position, pixels };
      } catch (e) {
        return { skip: e.message };
      }
    },
    { needPixels: !view && setting === 'auto' && !known[file.key] && !filename(file.name),
      mark: view !== 'original' }
  );
  if (view) return pic;
  if (pic.skip) return pic;
  const result = await classify(file, setting, pic);
  return { ...result, url: pic.url, position: pic.position };
}
module.exports = { classify, knownProduct, renderFile, filename, labels, scores, embedding, rankEmbedding };
