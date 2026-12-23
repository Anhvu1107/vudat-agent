'use strict';
(() => {
  let version = '';
  const toggles=['autoStart','autoBackup','telegram','telegramPhotos','cleanup','alerts','checkLogin','monitor'];
  const choices=['idleSeconds','keepBackups'];
  function showConnection(c) {
    const stamp = (t) => new Date(t).toLocaleTimeString('vi-VN');
    const label = { home:'Menu', queue:'Ảnh chờ', photo:'Gửi ảnh', schedule:'Lịch đăng',
      targets:'Nơi đăng', results:'Kết quả', help:'Hướng dẫn', status:'/status', delayed:'Thông báo tin cũ' };
    const receipt = $('#telegramReceipt'), r = c?.receipt;
    receipt.hidden = !c?.enabled || !r;
    receipt.textContent = receipt.hidden ? '' :
      'Lệnh gần nhất · ' + (label[r.kind] || 'Menu') + ' lúc ' + new Date(r.requested).toLocaleString('vi-VN') +
      (r.accepted ? ' · Telegram đã nhận phản hồi lúc ' + stamp(r.checked) :
        ' · Chưa gửi được phản hồi. Trợ lý sẽ thử lại.');
    $('#telegramHealth').textContent = c?.error || (!c?.enabled ? 'Chưa bật kết nối Telegram.' :
      !c.lastPoll ? 'Đã ghép Telegram · Đang kiểm tra kết nối…' :
      'Đã ghép Telegram · Kiểm tra tin nhắn lúc ' + stamp(c.lastPoll) +
        (c.lastReply ? ' · Gửi trả lời lúc ' + stamp(c.lastReply) : ''));
  }
  setInterval(async () => {
    if (!state?.draftOnly && !$('#plans').hidden && $('#telegramSetup').open)
      showConnection(await call('telegramHealth'));
  }, 3000);
  window.reloadServices = async () => {
    state = await call('state');
    destinations();
    renderPlans();
  };
  window.settingsView = () => {
    if (state.draftOnly || !state.jobs) return;
    $('#profileLabel').textContent = state.profile
      ? 'Đã lưu · ' + state.profile
      : 'Cần lưu trước khi tự đăng';
    if (!$('#profileKey').value) $('#profileKey').value = state.profile || '';
    const d = state.delivery;
    $('#partial').hidden = !d;
    if (d) {
      $('#partialName').textContent =
        d.name + ' · ' + (d.blocked ? 'Cần xác minh trong Lịch sử.' : 'Chỉ tiếp tục các nhóm chưa gửi.');
      $('#partialList').replaceChildren(
        ...d.targets.map((g) => el('div', g.name + ' · ' + (statusNames[g.status] || 'Chưa chạy')))
      );
      $('#retry').disabled = d.blocked || !d.waiting.length;
    }
    const opts = state.services || {};
    showConnection(opts.connection);
    $('#beginPair').textContent = opts.settings?.telegram ? 'Ghép lại' : 'Tạo mã ghép';
    if (version !== JSON.stringify(opts.settings)) {
      version = JSON.stringify(opts.settings);
      for (const k of toggles) $('#' + k).checked = !!opts.settings?.[k];
      for (const k of choices) $('#' + k).value = String(opts.settings[k]);
      $('#chatId').value = opts.settings?.chatId || '';
    }
    $('#serviceNote').textContent = opts.note || 'Tùy chọn chỉ áp dụng cho máy này.';
    $('#cleanupNote').textContent = opts.cleanup ?
      'Lần gần nhất · '+new Date(opts.cleanup.at).toLocaleString('vi-VN')+' · Đã dọn '+opts.cleanup.removed+' tệp · Lỗi '+opts.cleanup.failed :
      'Giữ nguyên ảnh gốc, ảnh chờ và lượt đang dở.';
    $('#backupNote').textContent = (opts.lastBackup?'Bản gần nhất · '+opts.lastBackup+' · ':'')+
      'Gồm lịch, ảnh đã hẹn, nhóm đã lưu và lịch sử. Hãy giữ mật khẩu riêng và sao chép bản sao ra ngoài máy.';
    $('#telegramPath').textContent = 'Thư mục nhận ảnh · ' + (opts.photoPath || '');
  };
  $('#beginPair').onclick = async () => {
    const pair = await call('beginPair', $('#botToken').value.trim());
    $('#pairBox').hidden = false;
    $('#pairHint').textContent = 'Gửi nguyên dòng sau trong chat riêng với @' + pair.bot + ' trong 5 phút.';
    $('#pairCode').value = pair.text;
    $('#pairCode').select();
  };
  $('#finishPair').onclick = async () => {
    $('#chatId').value = await call('finishPair', $('#botToken').value.trim());
    $('#telegram').checked = true;
    $('#pairBox').hidden = true;
    $('#pairCode').value = '';
    msg('Đã nhận ID. Chọn nhận ảnh nếu cần rồi bấm Lưu tùy chọn.');
  };
  $('#telegramPhotos').onchange = () => {
    if ($('#telegramPhotos').checked) $('#telegram').checked = true;
  };
  $('#telegram').onchange = () => {
    if (!$('#telegram').checked) $('#telegramPhotos').checked = false;
  };
  $('#saveProfile').onclick = async () => {
    state = await call('profile', $('#profileKey').value);
    $('#profileKey').value = state.profile;
    destinations();
    renderPlans();
    msg('Đã lưu tài khoản để đối chiếu trước khi đăng.');
  };
  $('#exportTask').onclick = async () => {
    const file=await call('exportTask');
    $('#taskNote').textContent='Đã xuất '+file+' · Mở Task Scheduler → Import Task và chọn tệp này trên chính máy này.';
  };
  $('#saveOptions').onclick = async () => {
    const opts = {};
    for (const k of toggles) opts[k] = $('#' + k).checked;
    for (const k of choices) opts[k] = Number($('#' + k).value);
    for (const k of ['chatId', 'botToken', 'backupKey','ping']) opts[k] = $('#' + k).value.trim();
    if (opts.autoBackup && opts.keepBackups && opts.keepBackups!==state.services.settings.keepBackups &&
        !await askUser('Giới hạn bản sao?', 'Sau khi sao lưu thành công, trợ lý sẽ xóa bản tự động cũ và giữ '+opts.keepBackups+' bản gần nhất do máy này tạo.', 'Áp dụng')) return;
    if (
      opts.telegram &&
      !await askUser('Lưu cài đặt Telegram?', 'Bật gửi thông báo và điều khiển lịch qua bot Telegram cho ID ' + opts.chatId + '?' +
        (opts.telegramPhotos ? '\nẢnh có mã sản phẩm sẽ vào thư mục chờ và có thể được đăng theo lịch đã bật.' : '')+
        (opts.monitor ? '\nMáy sẽ gửi tín hiệu hoạt động tới Healthchecks.io mỗi phút.' : ''),
        'Lưu tùy chọn')
    )
      return;
    state = await call('options', opts);
    $('#botToken').value = $('#backupKey').value = $('#ping').value = '';
    renderPlans();
    msg('Đã lưu cài đặt trên máy này.');
  };
  $('#abandon').onclick = async () => {
    if (!await askUser('Bỏ phần còn lại của lượt này?', 'Bài đã gửi vẫn giữ nguyên.', 'Bỏ phần còn lại')) return;
    state = await call('abandon', state.delivery.id);
    renderPlans();
  };
  $('#retry').onclick = async () => {
    const d = state.delivery;
    if (
      !await askUser('Tiếp tục lượt còn dở?',
        'Gửi lại đúng nội dung đã lưu cho các nhóm chưa gửi?\n' +
          d.waiting.map((g) => g.name + ' (' + g.id + ')').join('\n'), 'Gửi phần còn lại'
      )
    )
      return;
    busy(true);
    try {
      state = await call('retry', { id: d.id, confirm: true });
      historyList();
      renderPlans();
      msg(state.outcome.text, state.outcome.kind !== 'ok');
    } finally {
      busy(false);
    }
  };
  window.settingsView();
})();
