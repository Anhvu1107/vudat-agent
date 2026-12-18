'use strict';
const workshop = (() => {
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
    fact:
      'Cửa kho lạnh inox ' +
      grade +
      ' một cánh, mở bản lề, có tay khóa. ' +
      (grade === 304
        ? 'Lớp màu xanh trong ảnh là màng bảo vệ bề mặt inox.'
        : 'Bên ngoài cửa có lớp màng bảo vệ trong suốt.'),
    trade: 'Anh em đang làm kho lạnh cần cửa inox ' + grade + ' cho công trình?',
    owner: 'Cần thay cửa kho lạnh nhưng chưa biết đo từ đâu?',
    ask: 'Gửi xưởng chiều rộng × chiều cao lọt lòng ô cửa, độ dày vách và một ảnh vị trí lắp để xưởng kiểm tra quy cách, báo giá nhé.',
    short: 'Gửi kích thước lọt lòng ô cửa và độ dày vách để nhận báo giá.',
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
      fact: 'Xưởng Vũ Đạt làm panel EPS thủ công, hai mặt tôn định hình, lõi xốp EPS. Tấm dùng cho vách kho lạnh và vách ngăn nhà xưởng.',
      trade: 'Anh em cần đặt panel theo kích thước công trình?',
      owner: 'Định ngăn thêm một gian kho hoặc thay vài tấm vách cũ?',
      ask: 'Gửi xưởng khổ rộng, chiều dài, độ dày và số tấm cần dùng. Nếu thay tấm cũ, chụp thêm mặt cắt và kiểu ngàm để xưởng đối chiếu nhé.',
      short: 'Gửi chiều rộng, chiều dài, độ dày và số tấm cần dùng để xưởng báo giá.',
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
      fact: 'Vũ Đạt có nẹp U ôm mép panel, nẹp V trong và V ngoài để ốp góc, thanh la che mối nối phẳng giữa các tấm.',
      trade: 'Anh em đang hoàn thiện vách panel, còn thiếu nẹp hay thanh la?',
      owner: 'Mép và góc vách kho cần ốp nẹp loại nào?',
      ask: 'Gửi loại nẹp, kích thước, chiều dài và số lượng từng loại. Với nẹp U, cho xưởng biết thêm độ dày tấm panel nhé.',
      short: 'Gửi kích thước và số lượng từng loại để xưởng báo giá.',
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
      fact: 'Xưởng Vũ Đạt có bản lề, tay khóa và gioăng cửa kho lạnh. Ảnh minh họa phụ kiện.',
      trade: 'Anh em cần tìm phụ kiện thay thế cho cửa kho lạnh?',
      owner: 'Cần thay bản lề, tay khóa hay gioăng cửa kho lạnh?',
      ask: 'Chụp giúp xưởng toàn bộ cánh cửa và cận cảnh chi tiết cũ kèm thước đo. Có ảnh lỗ bắt vít và mã phụ kiện thì càng dễ đối chiếu.',
      short: 'Gửi ảnh chi tiết cũ kèm thước đo và số lượng để xưởng đối chiếu, báo giá.',
    },
  ];
  function write(item, tone, contact = phone) {
    const start = tone === 'short' ? item.title + ' • Xưởng Vũ Đạt' : item[tone];
    const facts = item.fact;
    const end = tone === 'short' ? item.short : item.ask;
    return [start, facts, end, contact.trim() ? 'Liên hệ xưởng Vũ Đạt • Zalo ' + contact.trim() : '']
      .filter(Boolean)
      .join('\n\n');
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
