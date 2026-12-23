'use strict';
(() => {
  const modal = $('#geminiModal');
  const gm = name => $('#gm' + name);
  const info = (message, error = false) => {
    gm('Note').textContent = message;
    gm('Note').dataset.error = String(error);
  };
  const used = [];
  let last, session = 0, pending = false;
  function resetPreview() {
    gm('Preview').textContent = '';
    gm('Apply').hidden = gm('Preview').hidden = true;
    gm('Try').textContent = 'Lưu và viết thử';
    last = null;
  }
  function settings(status) {
    state.gemini = status;
    gm('Usage').textContent = 'Gemini 3.1 Flash-Lite · Máy này đã gọi ' + status.used + ' lượt hôm nay. Hạn mức do Google áp dụng theo dự án.';
    gm('Auto').checked = status.configured ? status.enabled : true;
    gm('Keys').hidden = gm('Add').hidden = gm('Forget').hidden = !status.configured;
    gm('RotateRow').hidden = status.total < 2;
    gm('Rotate').checked = status.rotate;
    gm('Keys').textContent = status.total + ' khóa đã lưu · ' + status.rotating +
      (status.rotate ? ' luân phiên' : ' chính') + ' · ' + status.standby + ' dự phòng · ' +
      status.paused + ' tạm ngưng. Khi khóa hết hiệu lực, trợ lý tự chuyển khóa. Khi Google giới hạn lượt, trợ lý dùng bài đã lưu hoặc mẫu trên máy.';
    gm('Key').placeholder = status.configured ? 'Để trống để giữ khóa, dán khóa mới nếu muốn thêm' : 'Dán khóa Gemini tại đây';
  }
  gm('Topic').replaceChildren(...Object.entries(salesLibrary.catalog).map(([id,x]) => new Option(x.label,id)));
  const topic = () => currentCopy()?.id || product.id;
  function open(setup = false) {
    if (pending || state.draftOnly) return;
    session++;
    resetPreview();
    settings(state.gemini);
    gm('Topic').value = setup === true ? 'door' : topic();
    info('Viết thử chỉ tạo bản xem trước. Chưa đăng Facebook hay hẹn giờ.');
    modal.showModal();
    (state.gemini.configured ? gm('Topic') : gm('Key')).focus();
  }
  window.openGemini = open;
  if (state.openGemini && !state.running && !modal.open) open(true);
  $('#gemini').onclick = $('#ibGemini').onclick = open;
  modal.addEventListener('close', () => { session++; gm('Key').value = ''; resetPreview(); });
  for (const field of ['Topic','Key','Auto','Rotate']) gm(field).oninput = resetPreview;
  async function save(action) {
    if (pending) return;
    const current = session, id = gm('Topic').value;
    const config = {key:gm('Key').value, enabled:gm('Auto').checked, rotate:gm('Rotate').checked,
      forget:action === 'forget'};
    if (action === 'add') {
      if (!config.key.trim()) return info('Dán một khóa mới vào ô khóa API rồi bấm Thêm dự phòng.',true);
      config.addBackups = [config.key.trim()];
    } else if (config.forget) {
      if (!await askUser('Quên tất cả khóa?', 'Gỡ khóa Gemini và kho bài Gemini trên máy này.', 'Quên khóa')) return;
    } else if (config.key.trim() && state.gemini.total > 1) {
      if (!await askUser('Thay bộ khóa?', 'Lưu khóa mới sẽ gỡ cả bộ khóa cũ. Muốn giữ bộ cũ, hãy hủy rồi bấm Thêm dự phòng.', 'Thay bộ khóa')) return;
    }
    if (!modal.open || session !== current || pending) return;
    gm('Key').value = '';
    pending = true;
    const lock = active => {
      for (const control of modal.querySelectorAll('input,select,button:not([data-close])')) control.disabled = active;
    };
    lock(true);
    resetPreview();
    info('Đang lưu trên máy…');
    try {
      const status = await call('geminiConfig',config);
      if (current !== session) return;
      settings(status);
      if (action === 'add') return info('Đã thêm khóa dự phòng. Khóa chính vẫn giữ nguyên.');
      if (config.forget) { used.length = 0; return info('Đã quên khóa và xóa kho bài Gemini trên máy.'); }
      if (action !== 'try') return info(status.enabled ? 'Đã bật Gemini. Chưa gọi API để thử khóa.' : 'Đã tắt Gemini cho Telegram và thư mục.');
      info('Đang tìm bài mới cho ' + salesLibrary.catalog[id].label + '…');
      const response = await call('geminiSample',{
        topic:id, tone, contact:$('#contact').value.trim(), skipped:[...used,$('#body').value],
      });
      if (current !== session) return;
      settings(response.status);
      if (!response.text) return info(response.note, true);
      used.push(response.text);
      if (used.length > 16) used.shift();
      last = {id, text:response.text, original:$('#body').value};
      gm('Preview').textContent = response.text;
      gm('Preview').hidden = false;
      gm('Apply').hidden = id !== topic();
      gm('Try').textContent = 'Viết bài khác';
      info(response.note + ' · Chưa đăng. ' + (id !== topic() ? 'Mặt hàng khác ảnh đang soạn, chỉ xem thử.' : ''));
      gm('Preview').scrollIntoView({block:'nearest'});
    } catch (e) {
      if (current === session) info(e.message,true);
    } finally {
      pending = false;
      lock(false);
    }
  }
  gm('Try').onclick = () => save('try');
  gm('Save').onclick = () => save('save');
  gm('Add').onclick = () => save('add');
  gm('Forget').onclick = () => save('forget');
  gm('Apply').onclick = async () => {
    const copy = last;
    if (!copy || copy.id !== topic() || $('#body').value !== copy.original) return;
    if (copy.original.trim() && !currentCopy() &&
        !await askUser('Thay nội dung?', 'Bản Gemini sẽ thay phần đang chỉnh.', 'Dùng bản này')) return;
    if (last !== copy || !modal.open || $('#body').value !== copy.original) return;
    $('#body').value = copy.text;
    update(true);
    modal.close();
    msg('Đã đưa bài vào ô soạn. Kiểm tra nội dung trước khi đăng.');
  };
})();
