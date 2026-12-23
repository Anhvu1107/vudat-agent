'use strict';
const {catalog, family, tones} = require('../ui/sales.js');
const batchSize = 5;
const schema = {
  type:'array', minItems:batchSize, maxItems:batchSize,
  items:{type:'object', properties:{head:{type:'string'},body:{type:'string'}},required:['head','body']},
};
const campaigns = {
  door:[
    'Đơn cá nhân theo mẫu. Mời khách gửi hình mẫu ưng ý để lấy giá.',
    'Anh em thầu lo phần kho, để xưởng lo phần cửa. Gợi chốt đơn theo bản vẽ.',
    'Mời người có kho lâu năm đặt cửa thay bộ cũ, chỉ cần nhắn để xem mẫu.',
    'Chào đơn nhiều phòng. Mỗi bộ một cỡ, báo giá tách từng bộ.',
    'Mời khách nhắn lấy giá. Chỉ ở dòng body mới chơi chữ nhẹ với kho lạnh và báo giá nóng hổi.',
    'Gợi khách sắp mở thêm kho đặt cửa cùng xưởng.',
    'Mời người đang so giá giữa các xưởng lấy báo giá trực tiếp.',
    'Nhận làm theo bản vẽ cho đội thi công đang lên dự toán.',
    'Khách chỉ cần đặt một bộ cho kho nhỏ cũng có thể hỏi xưởng.',
    'Chào bán cho khách muốn làm lại cửa theo mẫu cũ.',
  ],
  sheet:['Đặt thẳng xưởng làm vách mới','Chào đơn chia thêm phòng','Bán tấm đặt bổ sung','Chào đội làm nhiều kho','Mời gửi bảng cắt lấy giá'],
  trim:['Đội đang hoàn thiện vách','Chào đơn bổ sung','Chào bán cho công trình mới','Đặt lại theo mẫu cũ','Mời gửi danh sách lấy giá'],
  parts:['Mời mua thay món cũ','Nhận đơn nhiều bộ','Mời đặt theo mẫu','Chào thợ sửa kho','Mời chủ kho nhắn hỏi giá trực tiếp'],
  general:['Mời lấy hàng trực tiếp từ xưởng','Chào thợ làm kho mới','Nhận đơn bổ sung','Chủ kho cải tạo','Nhận báo giá theo danh sách'],
};
const instructions = [
  'Bạn là người chào hàng của xưởng Vũ Đạt, bán vật tư kho lạnh ở miền Nam. Viết 5 bài đăng ngắn lên hội mua bán. Người đọc lướt Facebook phải biết ngay bạn đang bán món gì và có lý do nhắn hỏi mua.',
  'Mỗi bài có head là câu mở bán và body là lời mời mua. Chỉ cần 2 câu tự nhiên như người thật nhắn khách. Câu mở dưới 80 ký tự, có nguyên tên sản phẩm, Vũ Đạt và một động từ: bán, nhận làm, cung cấp, nhận gia công. Dòng sau dưới 105 ký tự. Luân phiên cách mở đầu và chốt bài.',
  'Tham khảo nhịp văn của người bán một mặt hàng khác, không sao chép:',
  '“Xưởng Vũ Đạt nhận làm tủ bếp theo mẫu. Mê mẫu nào cứ gửi hình cho em, ưng giá mình lên đơn!”',
  '“Anh em nhận công trình, Vũ Đạt nhận gia công tủ bếp. Có bản vẽ trong tay là có báo giá, alo em!”',
  '“Vũ Đạt bán tủ bếp trực tiếp tại xưởng. Ai đang tính thay tủ cũ, nhắn em gửi vài mẫu coi thử nghen.”',
  'Không viết kiểu tư vấn kỹ thuật, không dạy cách dùng hay cách đo, không hỏi mua, không bịa chi tiết ảnh. Chỉ mời mua, đặt hàng hoặc hỏi giá. Không hứa chất lượng, lắp đặt, tồn kho, thời gian, giá tốt, khuyến mại hay chiết khấu. Không thêm thông số, vật liệu, số liên hệ, hashtag. Tool sẽ tự nối Zalo.',
].join('\n');

// The prompt only uses catalogue fields and a rotating set of selling situations.
function requestBody(topic,tone,turn,model,dispatch=false) {
  const options = campaigns[family(topic)];
  const start = turn * 3 % options.length;
  const angles = options.slice(start).concat(options.slice(0,start)).slice(0,batchSize);
  const prompt = [
    'Tên hàng chính xác: '+catalog[topic].name+'.',
    dispatch ? 'Ảnh tư liệu xưởng xếp hàng lên xe. Từng bài phải có cụm “lên xe” hoặc “xuất hàng” và lời mời đặt đơn mới. Không nói thời điểm, đã giao, nơi đến, khách cụ thể hay số lượng.' : '',
    family(topic)==='door' ? 'Xưởng nhận đặt cửa theo yêu cầu cho kho mới và thay cửa cũ.' : '',
    tone === 'short' ? 'Thân bài tối đa 60 ký tự.' :
      tone === 'owner' ? 'Nói chuyện với chủ kho, gọi anh chị.' : 'Khách là '+tones[tone].toLowerCase()+' và chủ kho.',
    'Viết lần lượt theo 5 ý này. Tự nghĩ câu chữ mới, không chép đề.',
    ...angles,
  ].join('\n');
  return {
    systemInstruction:{parts:[{text:instructions}]},
    contents:[{role:'user',parts:[{text:prompt}]}],
    generationConfig:{responseMimeType:'application/json',responseJsonSchema:schema,maxOutputTokens:1200,
      thinkingConfig:{thinkingLevel:'minimal'}},
  };
}
module.exports = {batchSize,requestBody};
