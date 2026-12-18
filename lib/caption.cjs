'use strict';
const { hash, fail } = require('./store.cjs');
const { products } = require('../ui/catalog.js');
function blocks(topic) {
  if (topic.startsWith('door')) {
    const grade = topic.slice(4);
    const door = 'cửa kho lạnh' + (grade ? ' inox ' + grade : '');
    return [
      [
        'Anh em cần đặt ' + door + ' cho công trình?',
        'Thay ' + door + ' thì đo những chỗ nào?',
        'Đang làm vách kho mà chưa chốt kích thước cửa?',
        'Cần báo giá ' + door + ' theo ô chờ thực tế?',
        'Ô cửa kho đã có sẵn, đặt cánh mới thế nào cho vừa?',
      ],
      [
        'Xưởng Vũ Đạt nhận làm ' +
          door +
          '. Khi hỏi giá, anh em đo giúp mình chiều rộng và chiều cao lọt lòng ô cửa nhé.',
        'Vũ Đạt nhận làm ' +
          door +
          '. Anh em cho mình biết bề dày vách và kích thước thông thủy của ô chờ để xưởng kiểm tra.',
        'Bên mình làm ' +
          door +
          ' theo quy cách công trình. Nếu đang thay cửa cũ, chụp giúp mình cả phần khung và phía bản lề nhé.',
        'Với ' +
          door +
          ', anh em gửi thêm hướng mở và một ảnh chụp toàn bộ ô chờ để xưởng dễ đối chiếu.',
      ],
      [
        'Có bản vẽ thì gửi mình xem và báo giá nhé.',
        'Nhắn mình số lượng và nơi cần giao để mình báo giá.',
        'Chưa rõ cách đo, cứ gửi ảnh hiện trạng qua Zalo cho mình.',
        'Cần tư vấn quy cách, anh em nhắn trực tiếp cho xưởng nhé.',
      ],
    ];
  }
  const content = {
    sheet: [
      [
        'Anh em đang tính vật tư cho vách kho?',
        'Cần thay một vài tấm panel cho khớp vách cũ?',
        'Cần hỏi giá panel theo bản vẽ công trình?',
      ],
      [
        'Để đối chiếu tấm panel, xưởng cần biết vật liệu lõi, độ dày và kích thước từng tấm.',
        'Nếu cần ghép panel vào vách có sẵn, chụp giúp mình mặt cắt và phần ngàm nối nhé.',
      ],
      [
        'Gửi mình số lượng và quy cách qua Zalo để xưởng xem giúp.',
        'Nhắn xưởng kích thước cần làm và địa điểm giao hàng nhé.',
      ],
    ],
    panel: [
      [
        'Đang tính số tấm panel để ngăn vách kho?',
        'Cần thay vài tấm panel cũ cho khớp vách đang dùng?',
        'Anh em làm kho lạnh cần panel theo kích thước công trình?',
        'Cần báo giá panel cho vách kho hoặc nhà xưởng?',
        'Đo panel thế nào để xưởng báo giá cho sát?',
      ],
      [
        'Vũ Đạt sản xuất panel EPS thủ công với hai mặt tôn và lõi xốp EPS.',
        'Xưởng Vũ Đạt làm panel EPS cho vách kho lạnh và vách ngăn nhà xưởng.',
        'Bên mình làm panel EPS. Nếu ghép vào vách cũ, anh em nhớ chụp cả phần ngàm để đối chiếu.',
        'Xưởng nhận làm panel EPS. Khi thay tấm cũ, một ảnh chụp mặt cắt sẽ giúp mình xem rõ độ dày và kiểu nối.',
      ],
      [
        'Anh em gửi chiều dài, khổ rộng, độ dày và số lượng từng loại để mình báo giá nhé.',
        'Có bản vẽ vách hoặc bảng quy cách tấm, gửi qua Zalo để xưởng xem giúp nhé.',
        'Nhắn quy cách từng tấm và nơi cần giao để xưởng tính giá.',
        'Gửi mình kích thước vách và độ dày panel dự kiến, mình cùng xem cách chia tấm nhé.',
      ],
    ],
    trim: [
      [
        'Ốp mép panel và góc vách thì dùng nẹp nào?',
        'Anh em đang hoàn thiện kho, còn thiếu nẹp U, V hay thanh la?',
        'Chỗ nối hai tấm panel cần che bằng gì?',
        'Đặt nẹp U cho vách panel cần đo những gì?',
        'Cần nẹp cho góc trong hay góc ngoài của vách kho?',
      ],
      [
        products.find((p) => p.id === 'trim').fact,
        'Xưởng có nẹp U, V trong, V ngoài và thanh la. Với nẹp U, mình cần biết độ dày tấm để đối chiếu.',
        'Bên mình có nẹp U ôm mép tấm, nẹp V ốp góc và thanh la cho mối nối phẳng.',
        'Mỗi vị trí trên vách cần một kiểu nẹp. Anh em có thể chụp ngay chỗ cần ốp để xưởng xem giúp.',
      ],
      [
        'Nhắn mình kích thước và số lượng từng loại để nhận báo giá.',
        'Có bảng vật tư, gửi qua Zalo cho xưởng đối chiếu và tính giá nhé.',
        'Anh em gửi quy cách, chiều dài từng thanh và nơi giao hàng nhé.',
        'Gửi ảnh mẫu kèm thước đo cho mình nếu cần làm theo nẹp cũ nhé.',
      ],
    ],
    parts: [
      [
        'Cần thay phụ kiện cửa kho lạnh mà chưa rõ mã?',
        'Tìm bản lề, tay khóa hay gioăng cho cửa kho lạnh?',
        'Đặt phụ kiện thay cho cửa kho cũ, chụp gì để dễ đối chiếu?',
        'Anh em đang tìm phụ kiện cửa kho lạnh cho công trình?',
        'Cửa kho cần thay một vài chi tiết?',
      ],
      [
        'Bên mình có bản lề, tay khóa và gioăng cửa kho lạnh.',
        'Xưởng Vũ Đạt có phụ kiện cửa kho lạnh. Khi thay bản lề hay tay khóa, nhớ đo cả khoảng cách lỗ bắt vít nhé.',
        'Với phụ kiện cửa kho lạnh, ảnh chụp cận chi tiết cũ kèm thước đo giúp xưởng đối chiếu dễ hơn.',
        'Từ bản lề, tay khóa đến gioăng cửa kho, anh em có thể gửi mẫu cũ để bên mình kiểm tra quy cách.',
      ],
      [
        'Gửi mình ảnh toàn bộ cánh cửa và chi tiết cần tìm nhé.',
        'Có mã phụ kiện thì nhắn kèm số lượng để mình báo giá.',
        'Anh em gửi quy cách cần dùng qua Zalo cho xưởng kiểm tra nhé.',
        'Nhắn mình loại phụ kiện, kích thước và số lượng cần lấy nhé.',
      ],
    ],
    general: [
      [
        'Anh em làm kho lạnh đang cần tìm vật tư?',
        'Cần báo giá vật tư cho một kho mới?',
        'Đang sửa kho lạnh, anh em cần thay hạng mục nào?',
        'Có bản vẽ kho mà chưa chốt danh sách vật tư?',
        'Tìm xưởng làm cửa và panel kho lạnh?',
      ],
      [
        'Xưởng Vũ Đạt làm cửa kho lạnh, panel EPS và cung cấp nẹp, phụ kiện cửa.',
        'Bên mình có cửa inox, tấm panel, nẹp U, V và phụ kiện cho cửa kho lạnh.',
        'Vũ Đạt nhận làm cửa và panel cho kho lạnh. Xưởng cũng có nẹp góc, thanh la, bản lề và tay khóa.',
        'Từ vách panel đến cửa kho và phụ kiện, anh em có thể gửi danh sách để xưởng Vũ Đạt kiểm tra từng hạng mục.',
      ],
      [
        'Nhắn mình kích thước, số lượng và địa điểm giao để xưởng báo giá nhé.',
        'Có ảnh hiện trạng hoặc bản vẽ thì gửi qua Zalo để mình xem giúp.',
        'Anh em gửi bảng vật tư cần dùng, mình đối chiếu quy cách và báo giá.',
        'Cần hỏi riêng từng món, cứ nhắn tên vật tư và kích thước cho mình nhé.',
      ],
    ],
  };
  return content[topic];
}
function caption({ topic, key, contact, history, ids, jobs, tone = 'trade', facts = '' }) {
  const rows = blocks(topic);
  const headers = ['Xưởng Vũ Đạt • Zalo ', 'Liên hệ Vũ Đạt qua Zalo ', 'Zalo xưởng Vũ Đạt '];
  rows.push(headers.map((s) => s + contact));
  const used = new Set(
    [
      ...history.filter((r) => r.mode === 'post' && ids.includes(r.groupId) && r.status !== 'cleared'),
      ...jobs.filter((j) => j.status === 'queued' && j.ids.some((id) => ids.includes(id))),
    ].map((r) => r.key)
  );
  const count = rows.reduce((n, a) => n * a.length, 1);
  for (let offset = 0; offset < count; offset++) {
    let seed = (parseInt(key.slice(0, 8), 16) + offset) % count;
    const parts = rows.map((a) => {
      const x = a[seed % a.length];
      seed = Math.floor(seed / a.length);
      return x;
    });
    if (tone === 'short') parts.shift();
    if (facts) parts.splice(parts.length - 1, 0, facts);
    let text = parts.join('\n\n');
    if (tone === 'owner') text = text.replace(/Anh em/g, 'Anh chị').replace(/anh em/g, 'anh chị');
    if (!used.has(hash(text.toLowerCase().replace(/\s+/g, ' ')))) return text;
  }
  fail('Đã dùng hết các bài về mặt hàng này. Hãy bổ sung nội dung mới.');
}
module.exports = { caption };
