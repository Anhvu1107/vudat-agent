'use strict';
// Product identity and examples are shared by the editor, Telegram and the scheduler.
const salesLibrary = (() => {
  const stories = typeof module === 'undefined' ? salesStories : require('./scenarios.js');
  const catalog = {
    door:    { label: 'Cửa chưa rõ mác', code: 'Cua', name: 'cửa kho lạnh' },
    door304: { label: 'Cửa inox 304', code: 'Cua-304', name: 'cửa kho lạnh inox 304', family: 'door' },
    door430: { label: 'Cửa inox 430', code: 'Cua-430', name: 'cửa kho lạnh inox 430', family: 'door' },
    sheet:   { label: 'Panel chưa rõ loại', code: 'Panel', name: 'tấm panel' },
    panel:   { label: 'Panel EPS', code: 'Panel-EPS', name: 'panel EPS', family: 'sheet' },
    trim:    { label: 'Nẹp & thanh la', code: 'Nep', name: 'nẹp U, nẹp V và thanh la' },
    nepu:    { label: 'Nẹp U', code: 'Nep-U', name: 'nẹp U', family: 'trim' },
    nepv:    { label: 'Nẹp V', code: 'Nep-V', name: 'nẹp V', family: 'trim' },
    flat:    { label: 'Thanh la', code: 'Thanh-la', name: 'thanh la', family: 'trim' },
    parts:   { label: 'Phụ kiện cửa', code: 'Phu-kien', name: 'phụ kiện cửa kho lạnh' },
    hinge:   { label: 'Bản lề', code: 'Ban-le', name: 'bản lề cửa kho lạnh', family: 'parts' },
    lock:    { label: 'Tay khóa', code: 'Tay-khoa', name: 'tay khóa cửa kho lạnh', family: 'parts' },
    seal:    { label: 'Gioăng cửa', code: 'Gioang-cua', name: 'gioăng cửa kho lạnh', family: 'parts' },
    sliding: { label: 'Phụ kiện cửa trượt', code: 'Phu-kien-cua-truot', name: 'phụ kiện cửa trượt kho lạnh', family: 'parts' },
    general: { label: 'Vật tư tổng hợp', code: 'Vat-tu-kho-lanh', name: 'vật tư kho lạnh' },
  };
  const family = id => catalog[id]?.family || id;
  function specific(id, text = '') {
    if (id !== 'trim' && id !== 'parts') return id;
    const words = text.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')
      .replace(/đ/g, 'd').replace(/[^a-z]+/g, ' ').trim();
    const matches = id === 'trim' ? {
      nepu: /\bnep ?u\b|\bu v\b/, nepv: /\bnep ?v\b|\bu v\b|\bv (trong|ngoai)\b/, flat: /\bthanh ?la\b/,
    } : {
      hinge: /\bban ?le\b/, lock: /\btay ?khoa\b/, seal: /\b(gioang|ron|gioan)\b/,
      sliding: /\b(phu kien|chi tiet) cua truot\b/,
    };
    const keys = Object.keys(matches).filter(k => matches[k].test(words));
    // Mixed photos keep their family description.
    return keys.length === 1 ? keys[0] : id;
  }
  // Each opening must work on its own in the collapsed Facebook feed.
  function openings(id) {
    const { name } = catalog[id];
    const product = name[0].toUpperCase() + name.slice(1);
    if (family(id) === 'door') return [
      'Vũ Đạt bán ' + name + ' theo số đo.',
      'Xưởng Vũ Đạt nhận làm ' + name + '.',
      product + ' – xưởng Vũ Đạt nhận làm theo yêu cầu.',
      'Vũ Đạt bán ' + name + ' cho kho mới và kho cải tạo.',
      'Đặt ' + name + ' trực tiếp tại xưởng Vũ Đạt.',
      'Bên mình nhận làm ' + name + ' tại xưởng Vũ Đạt.',
      'Vũ Đạt sản xuất ' + name + ' theo từng ô chờ.',
      'Xưởng Vũ Đạt bán ' + name + ' cho đội thi công và chủ kho.',
      'Vũ Đạt nhận làm ' + name + ' theo bản vẽ hoặc số đo.',
      'Vũ Đạt bán ' + name + ' trực tiếp tại xưởng.',
      'Xưởng Vũ Đạt sản xuất và bán ' + name + '.',
      'Vũ Đạt nhận làm ' + name + ' vừa ô cửa của từng kho.',
    ];
    if (family(id) === 'sheet') return [
      'Vũ Đạt bán ' + name + ' làm vách kho lạnh.',
      'Xưởng Vũ Đạt cung cấp ' + name + ' theo kích thước.',
      'Vũ Đạt bán ' + name + ' làm vách ngăn.',
      'Vũ Đạt nhận làm ' + name + ' theo quy cách công trình.',
      'Đặt ' + name + ' trực tiếp tại xưởng Vũ Đạt.',
      'Vũ Đạt bán ' + name + ' cho kho lạnh và nhà xưởng.',
      'Xưởng Vũ Đạt nhận đơn ' + name + ' theo khổ tấm.',
      'Vũ Đạt cung cấp ' + name + ' cho đội thi công.',
      product + ' làm vách kho – xưởng Vũ Đạt nhận sản xuất.',
      'Vũ Đạt bán ' + name + ' cho kho mới và kho cải tạo.',
      'Xưởng Vũ Đạt sản xuất và bán ' + name + '.',
      'Xưởng Vũ Đạt bán ' + name + ' theo độ dày yêu cầu.',
    ];
    const use = {
      trim: 'cho vách panel', nepu: 'ôm mép panel', nepv: 'ốp góc vách panel',
      flat: 'che mối nối panel', parts: 'để lắp mới hoặc thay thế',
      hinge: 'cho cửa mở quay', lock: 'theo mẫu', seal: 'theo quy cách',
      sliding: 'để lắp mới hoặc thay thế', general: 'cho kho mới và kho cải tạo',
    }[id];
    return [
      'Vũ Đạt bán ' + name + '.',
      'Xưởng Vũ Đạt cung cấp ' + name + '.',
      product + ' – Vũ Đạt cung cấp trực tiếp.',
      'Vũ Đạt bán ' + name + ' cho đội thi công và chủ kho.',
      'Đặt ' + name + ' trực tiếp tại xưởng Vũ Đạt.',
      'Vũ Đạt cung cấp ' + name + ' ' + use + '.',
      'Xưởng Vũ Đạt nhận đơn ' + name + ' cho công trình.',
      'Bên mình bán ' + name + ' tại xưởng Vũ Đạt.',
      'Xưởng Vũ Đạt bán ' + name + ' ' + use + '.',
      'Vũ Đạt bán ' + name + ' ' + use + '.',
      'Xưởng Vũ Đạt cung cấp ' + name + ' theo yêu cầu.',
      'Bên Vũ Đạt bán ' + name + ' theo đơn đặt hàng.',
    ];
  }
  const tones = { trade: 'Thợ thi công', owner: 'Chủ kho', short: 'Ngắn gọn' };
  function drafts(id, tone = 'trade') {
    if (!Object.hasOwn(catalog, id) || !Object.hasOwn(tones, tone)) return [];
    const heads = openings(id);
    const rows = stories[id] || stories[family(id)];
    const result = [];
    // Vary both the angle and the headline on each click. Only repeat a pair
    // after every combination has been shown.
    for (let round = 0; round < heads.length; round++) {
      rows.forEach(([label, trade, owner, short], i) => {
        const body = tone === 'short' ? short : tone === 'owner' ? owner : trade;
        const head = heads[(i + round) % heads.length];
        result.push({ label, head, body });
      });
    }
    return result;
  }
  function withContact(base, contact) {
    const label = /báo giá/iu.test(base) ? 'Zalo ' : 'Nhận báo giá qua Zalo ';
    return [base, contact?.trim() && label + contact.trim()].filter(Boolean).join('\n');
  }
  function format(draft, contact, facts = '') {
    return withContact([draft.head, draft.body, facts].filter(Boolean).join('\n'), contact);
  }
  return { catalog, family, specific, tones, drafts, format, withContact };
})();
if (typeof module !== 'undefined') module.exports = salesLibrary;
