'use strict';
const { catalog, family } = require('../ui/sales.js');

// Each pitch is a complete idea. Keep its opening and second line together.
// These product situations can also guide the writer without sharing customer data.
const ideas = {
  door: [
    ['Đặt hàng theo mẫu', 'Xưởng Vũ Đạt nhận làm % theo yêu cầu.',
      'Ưng mẫu nào cứ gửi hình qua, bên em báo giá mẫu đó.'],
    ['Thầu kho lạnh', 'Anh em làm kho ơi, Vũ Đạt nhận gia công %!',
      'Anh em lo phần kho, phần cửa để xưởng em lo. Gửi bản vẽ em báo giá.'],
    ['Thay cửa', 'Vũ Đạt bán % cho anh chị muốn thay cửa cũ.',
      'Nhắn em chữ “CỬA”, em gửi mẫu cho mình chọn.'],
    ['Bán tại xưởng', '% – xưởng Vũ Đạt nhận đơn trực tiếp.',
      'Đặt một bộ cho kho nhà mình hay cả dãy kho, bên em đều nhận.'],
    ['Lên dự toán', 'Vũ Đạt nhận gia công % cho đội thi công.',
      'Kho còn trên giấy, tiền cửa đã tính được rồi. Có bản vẽ cứ gửi mình báo giá.'],
    ['Nhiều phòng', 'Kho nhiều phòng, Vũ Đạt nhận làm % từng bộ.',
      'Mỗi phòng một cỡ vẫn đặt chung một đơn. Em báo giá riêng từng bộ cho dễ chốt.'],
    ['Mở thêm kho', 'Vũ Đạt bán % theo kích thước đặt hàng.',
      'Anh chị mở thêm kho, muốn làm giống bộ cũ cứ gửi em hình mẫu.'],
    ['Ngắn gọn', 'Xưởng Vũ Đạt bán % theo mẫu anh chị chọn.',
      'Kho thì lạnh, báo giá thì nóng hổi. Nhắn em lấy giá!'],
  ],
  sheet: [
    ['Làm vách', 'Vũ Đạt bán % làm vách kho lạnh và nhà xưởng.',
      'Đặt tấm cho một phòng hay cả công trình, cứ gửi em danh sách lấy giá.'],
    ['Mua bổ sung', 'Xưởng Vũ Đạt cung cấp % theo quy cách.',
      'Vách còn thiếu mấy tấm, anh chị nhắn em số lượng và khổ tấm để em báo giá.'],
    ['Đặt theo bảng cắt', 'Anh em làm vách ơi, Vũ Đạt nhận gia công %!',
      'Anh em chốt bảng cắt, bên em nhận đơn theo từng khổ tấm.'],
  ],
  trim: [
    ['Trọn đơn', 'Vũ Đạt bán nẹp U, nẹp V và thanh la cho vách panel.',
      'Ba món đặt chung một đơn. Gửi em bảng vật tư, em tách giá từng loại.'],
    ['Đặt thêm', 'Xưởng Vũ Đạt cung cấp nẹp U, nẹp V và thanh la.',
      'Đang làm dở vách mà thiếu nẹp, cứ nhắn em món cần lấy.'],
  ],
  nepu: [
    ['Theo cỡ', 'Vũ Đạt bán nẹp U cho vách panel.',
      'Công trình dùng mấy cỡ U, gửi em danh sách báo giá một lượt.'],
    ['Mua thêm', 'Xưởng Vũ Đạt cung cấp nẹp U ôm mép panel.',
      'Đơn mới hay đặt thêm theo mẫu cũ, nhắn em lấy giá.'],
  ],
  nepv: [
    ['Ốp góc', 'Vũ Đạt bán nẹp V trong và V ngoài cho vách panel.',
      'Anh chị ốp góc cho kho mới hay sửa vách cũ cứ nhắn em đặt nẹp.'],
    ['Nhiều cỡ', 'Xưởng Vũ Đạt cung cấp nẹp V theo quy cách.',
      'Đặt chung nhiều cỡ, em báo giá riêng từng loại cho mình dễ chốt.'],
  ],
  flat: [
    ['Đặt theo bản rộng', 'Vũ Đạt bán thanh la che đường ghép panel.',
      'Anh chị chọn khổ thanh, bên em lên giá theo đơn.'],
    ['Theo danh sách', 'Xưởng Vũ Đạt cung cấp thanh la cho vách kho.',
      'Còn thiếu thanh la để hoàn thiện vách, nhắn em lấy giá!'],
  ],
  parts: [
    ['Theo món', 'Vũ Đạt bán phụ kiện cửa kho lạnh.',
      'Bản lề, tay khóa hay gioăng cửa, cần món nào nhắn em báo giá món đó.'],
    ['Đặt theo bộ', 'Xưởng Vũ Đạt cung cấp phụ kiện cửa kho lạnh cho đội thi công.',
      'Cả kho bao nhiêu bộ cửa, gửi em bảng phụ kiện để lấy giá một lần.'],
  ],
  hinge: [
    ['Bản lề thay thế', 'Vũ Đạt bán bản lề cửa kho lạnh theo mẫu.',
      'Đang tìm bản lề thay bộ cũ, gửi em hình mẫu để em báo giá.'],
    ['Theo công trình', 'Vũ Đạt cung cấp bản lề cửa kho lạnh cho đội lắp cửa.',
      'Anh chị đặt bản lề cho cả công trình thì nhắn em số lượng từng mẫu.'],
  ],
  lock: [
    ['Thay tay khóa', 'Vũ Đạt bán tay khóa cửa kho lạnh.',
      'Khóa cũ đến lúc thay rồi, nhắn em xem mẫu mới.'],
    ['Theo mẫu', 'Xưởng Vũ Đạt cung cấp tay khóa cửa kho lạnh.',
      'Ưng kiểu tay khóa nào, gửi hình qua em báo giá cho mình.'],
  ],
  seal: [
    ['Gioăng thay thế', 'Vũ Đạt bán gioăng cửa kho lạnh theo mẫu.',
      'Anh chị muốn thay gioăng cho cửa cũ, em nhận đơn theo mẫu đang dùng.'],
    ['Nhiều cửa', 'Vũ Đạt cung cấp gioăng cửa kho lạnh cho thợ sửa kho.',
      'Đơn nhiều cửa, nhắn em tổng số mét từng loại để lấy giá.'],
  ],
  sliding: [
    ['Theo mẫu', 'Vũ Đạt bán phụ kiện cửa trượt kho lạnh.',
      'Đang kiếm món thay cho cửa cũ? Gửi em ảnh mẫu, em xem hàng và báo giá.'],
    ['Đặt theo bộ', 'Vũ Đạt cung cấp phụ kiện cửa trượt kho lạnh theo yêu cầu.',
      'Anh chị đang lên đơn cửa trượt cứ gửi em danh sách phụ kiện.'],
  ],
  general: [
    ['Theo hạng mục', 'Vũ Đạt bán vật tư kho lạnh từ cửa đến nẹp vách.',
      'Một bản vẽ, mình tách báo giá cửa, panel và phụ kiện để bạn dễ tính từng phần.'],
    ['Bổ sung', 'Vũ Đạt cung cấp vật tư kho lạnh cho đội thi công.',
      'Đến đoạn hoàn thiện mới thấy thiếu vài món? Gửi danh sách còn thiếu, mình báo giá từng món.'],
  ],
};
function pitches(topic) {
  if (!Object.hasOwn(catalog, topic)) return [];
  return (ideas[topic] || ideas[family(topic)]).map(([label, head, body]) =>
    ({ label, head:head.replace('%',catalog[topic].name), body }));
}
// An archived photo can be used again. Describe the loading scene without
// inventing a date, route, customer, amount or successful delivery.
function dispatchDrafts(topic,tone) {
  const name=catalog[topic].name;
  const product=name[0].toUpperCase()+name.slice(1);
  const heads=[
    'Vũ Đạt bán '+name+'. Mời anh chị xem lúc hàng lên xe!',
    'Từ xưởng lên xe 🚚 Vũ Đạt cung cấp '+name+'.',
    product+' lên xe. Xưởng Vũ Đạt nhận đơn mới!',
    'Ảnh xuất hàng của Vũ Đạt. Bên em nhận đơn '+name+'.',
    'Xưởng Vũ Đạt bán '+name+'. Hàng xếp lên xe như hình.',
  ];
  const offers={
    door:['Ưng mẫu cửa này, nhắn em lấy giá nhé!','Gửi em số đo cửa, em báo giá từng bộ.'],
    sheet:['Gửi em bảng cắt, em báo giá từng tấm.','Làm thêm vách kho, nhắn em lấy giá panel nhé!'],
    trim:['Gửi em chiều dài và số cây để lấy giá nhé!','Thiếu nẹp cho vách kho, nhắn em báo giá.'],
    parts:['Gửi hình món cần thay, em báo giá.','Chọn mẫu rồi nhắn em lấy giá nhé!'],
    general:['Gửi danh sách vật tư, em báo giá từng món.','Làm kho mới, nhắn em lấy báo giá nhé!'],
  };
  const calls=[...offers[family(topic)],'Đặt thêm hàng, nhắn em báo giá nhé!',
    'Gửi số lượng, em báo giá cho mình.','Anh chị cần lô tương tự, nhắn em nhé!'];
  return heads.flatMap(head=>calls.map(body=>({head,body})))
    .filter(d=>tone!=='short' || d.body.length<=60);
}
module.exports = { pitches, dispatchDrafts };
