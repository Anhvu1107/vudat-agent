'use strict';
const { fail } = require('./store.cjs');
const base = 'http://127.0.0.1:11434/api/';
async function local(endpoint, body) {
  let response;
  try {
    response = await fetch(base + endpoint, {
      redirect: 'error',
      signal: AbortSignal.timeout(body ? 90000 : 3000),
      ...(body
        ? { method: 'POST', body: JSON.stringify(body), headers: { 'Content-Type': 'application/json' } }
        : {}),
    });
  } catch {
    fail('Không kết nối được Ollama trên máy hoặc chờ quá lâu. Bạn vẫn dùng được các mẫu của xưởng.');
  }
  if (!response.ok) fail('Ollama chưa trả lời được. Chọn mẫu có sẵn để tiếp tục.');
  return response.json();
}
async function models() {
  const data = await local('tags');
  return data.models
    .filter((m) => m.size > 1000000 && !m.remote_host && !m.remote_model && !/cloud/i.test(m.name))
    .map((m) => m.name);
}
async function rewrite(model, text) {
  if (!(await models()).includes(model)) fail('Chọn một mô hình có sẵn trên máy.');
  const firstLine = text.split(/\r?\n/, 1)[0];
  const keepOffer = /Vũ Đạt/i.test(firstLine) && /nhận |sản xuất|cung cấp|bán |gia công|đặt /i.test(firstLine);
  const prompt =
    'Viết lời chào bán bằng tiếng Việt như người bán hàng tại xưởng Vũ Đạt. ' +
    (keepOffer ? 'Giữ nguyên văn dòng đầu của bài gốc. ' : 'Mở đầu bằng lời chào bán nêu rõ tên xưởng và sản phẩm. ') +
    'Không viết như khách cần mua, tìm nhà cung cấp hay xin báo giá. ' +
    'Thân bài chỉ một câu tối đa 18 từ, nêu công dụng hoặc mời khách nhắn đúng thông tin để xưởng báo giá. ' +
    'Không viết đoạn hướng dẫn, lời chào xã giao, khẩu hiệu hay hashtag. Giữ nguyên dòng Zalo cuối bài và ghi chú của xưởng. ' +
    'Chỉ trả về bài đăng. Giữ đúng mọi dữ kiện, tên xưởng, mác inox và liên hệ trong bài gốc. Không thêm bất cứ giá, số, địa điểm, khuyến mãi, lời hứa hay thông số nào. Không dùng Markdown. Bài gốc:\n' +
    String(text).slice(0, 5000);
  const data = await local('generate', {
    model,
    prompt,
    stream: false,
    think: false,
    options: { temperature: 0.35, num_ctx: 4096, num_predict: 450 },
  });
  const content = data.response?.trim();
  if (!content || content.length > 5000 || data.done_reason === 'length')
    fail('Không nhận được bài hoàn chỉnh.');
  const digits = (s) => s.replace(/\D/g, '');
  if (digits(content) !== digits(text))
    fail('AI đã thay đổi số liệu. Giữ nguyên bản gốc để bạn kiểm tra.');
  if (keepOffer && content.split(/\r?\n/, 1)[0] !== firstLine)
    fail('AI đã thay đổi lời chào bán của xưởng. Giữ nguyên bản gốc để bạn kiểm tra.');
  return content;
}
module.exports = { models, rewrite };
