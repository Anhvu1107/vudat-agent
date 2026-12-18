'use strict';
(() => {
  let version = '';
  window.reloadServices = async () => {
    state = await call('state');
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
    if (version !== JSON.stringify(opts.settings)) {
      version = JSON.stringify(opts.settings);
      for (const k of ['autoStart', 'autoBackup', 'telegram']) $('#' + k).checked = !!opts.settings?.[k];
      $('#chatId').value = opts.settings?.chatId || '';
    }
    $('#serviceNote').textContent = opts.note || 'Tùy chọn chỉ áp dụng cho máy này.';
  };
  $('#saveProfile').onclick = async () => {
    state = await call('profile', $('#profileKey').value);
    $('#profileKey').value = state.profile;
    renderPlans();
    msg('Đã lưu tài khoản để đối chiếu trước khi đăng.');
  };
  $('#saveOptions').onclick = async () => {
    const opts = {};
    for (const k of ['autoStart', 'autoBackup', 'telegram']) opts[k] = $('#' + k).checked;
    for (const k of ['chatId', 'botToken', 'backupKey']) opts[k] = $('#' + k).value.trim();
    if (
      opts.telegram &&
      !confirm('Bật gửi thông báo và điều khiển lịch qua bot Telegram cho ID ' + opts.chatId + '?')
    )
      return;
    state = await call('options', opts);
    $('#botToken').value = $('#backupKey').value = '';
    renderPlans();
    msg('Đã lưu cài đặt trên máy này.');
  };
  $('#abandon').onclick = async () => {
    if (!confirm('Bỏ phần còn lại của lượt này? Bài đã gửi vẫn giữ nguyên.')) return;
    state = await call('abandon', state.delivery.id);
    renderPlans();
  };
  $('#retry').onclick = async () => {
    const d = state.delivery;
    if (
      !confirm(
        'Gửi lại đúng nội dung đã lưu cho các nhóm chưa gửi?\n' +
          d.waiting.map((g) => g.name + ' (' + g.id + ')').join('\n')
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
