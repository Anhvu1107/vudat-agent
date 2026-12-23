'use strict';
const workshop = (() => {
  const sales = typeof module === 'undefined' ? salesLibrary : require('./sales.js');
  const phone = '0363 003 507';
  const door = (grade) => ({
    id: 'door' + grade,
    name: 'Cửa inox ' + grade,
    title: 'Cửa kho lạnh inox ' + grade,
    photo: grade === 304 ? 'cua-kho-lanh-vu-dat' : 'cua-inox-430-vu-dat',
    examples: [
      String(grade),
      'cua kho lanh inox ' + grade,
      'cua ' + grade,
      grade === 304 ? 'cua mang xanh' : 'cua mang trong suot',
    ],
  });
  const products = [
    door(304),
    door(430),
    {
      id: 'panel',
      name: 'Panel EPS',
      title: 'Panel cách nhiệt EPS',
      photo: 'panel-thu-cong-vu-dat',
      examples: [
        'panel',
        'tam panel cach nhiet eps',
        'vach ngan nha xuong',
        'tam ton loi xop',
        'panel kho lanh',
        'tam cach nhiet',
      ],
    },
    {
      id: 'trim',
      name: 'Nẹp & thanh la',
      title: 'Nẹp U, V và thanh la',
      photo: 'nep-u-v-la-vu-dat',
      examples: [
        'nep',
        'thanh la',
        'nep u nep v',
        'v trong v ngoai',
        'nep goc vach panel',
        'op goc vach',
      ],
    },
    {
      id: 'parts',
      name: 'Phụ kiện',
      title: 'Phụ kiện cửa kho lạnh',
      photo: 'phu-kien-studio',
      illustration: true,
      examples: [
        'phu kien',
        'phu kien cua kho lanh',
        'ban le',
        'tay khoa',
        'gioang cua',
        'phu kien lap dat',
      ],
      fact: 'Ảnh minh họa phụ kiện.',
    },
  ];
  function write(item, tone, contact = phone) {
    const [draft] = sales.drafts(item.id, tone);
    return sales.format(draft, contact, item.illustration ? item.fact : '');
  }
  const norm = (s) =>
    s
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/đ/g, 'd')
      .replace(/[^a-z0-9]+/g, ' ')
      .trim();
  // Nearest-example classifier. The short training phrases stay on the device.
  function features(s) {
    const words = norm(s).split(' ').filter(Boolean);
    return new Set([...words, ...words.slice(1).map((word, i) => words[i] + ' ' + word)]);
  }
  const training = products.flatMap((p) => p.examples.map((e) => ({ id: p.id, x: features(e) })));
  function understand(s) {
    const words = norm(s),
      x = features(s);
    const grades = ['304', '430'].filter((grade) => x.has(grade));
    if (grades.length > 1) return { error: 'Mỗi bài dùng một loại cửa. Bạn chọn 304 hoặc 430 nhé.' };
    const ranked = training
      .map(({ id, x: y }) => {
        const common = [...x].filter((a) => y.has(a));
        return { id, score: common.length / Math.sqrt(y.size * (x.size || 1)), specific: common.length };
      })
      .sort((a, b) => b.score - a.score);
    const best = ranked[0];
    const ambiguous = ranked.some((r) => r.id !== best.id && r.score === best.score);
    const id = grades.length
      ? 'door' + grades[0]
      : !best.specific || ambiguous || (best.id.startsWith('door') && !/mang (xanh|trong)/.test(words))
        ? null
        : best.id;
    if (!id)
      return { error: 'Chưa rõ sản phẩm. Thử ghi “cửa 304”, “panel EPS”, “nẹp U” hoặc “phụ kiện”.' };
    const tone = /\b(ngan|gon|van tat)\b/.test(words)
      ? 'short'
      : /\b(chu kho|chu cua hang|chu xuong|khach le)\b/.test(words)
        ? 'owner'
        : 'trade';
    return { id, tone };
  }
  return { products, phone, write, understand };
})();
if (typeof module !== 'undefined') module.exports = workshop;
