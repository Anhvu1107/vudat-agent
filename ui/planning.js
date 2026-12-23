'use strict';
(() => {
  let edited = false,
    loadingMove = false;
  const dayLabels = ['CN', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7'];
  for (const n of [1, 2, 3, 4, 5, 6, 0]) {
    const b = button(
      dayLabels[n],
      () => {
        b.setAttribute('aria-pressed', String(b.getAttribute('aria-pressed') !== 'true'));
        edited = true;
      },
      'weekday'
    );
    b.dataset.day = n;
    $('#weekDays').append(b);
  }
  $('#dailyTimes').oninput = () => (edited = true);
  window.planView = () => {
    const plan = state.calendar;
    if (!edited) {
      for (const b of $$('.weekday'))
        b.setAttribute('aria-pressed', String(!!plan?.days.includes(+b.dataset.day)));
      $('#dailyTimes').value = plan?.times.join(', ') || '';
    }
    const [next] = slots.next(plan, state.jobs || []);
    $('#nextAvailable').textContent = next
      ? 'Khung giờ trống tiếp theo • ' + slots.label(next)
      : 'Chọn ngày, nhập giờ rồi lưu. Khi hẹn bài, bạn có thể chọn giờ trống tiếp theo.';
    const paused = state.paused;
    $('#pauseJobs').textContent = paused ? 'Bật lại lịch' : 'Tạm dừng lịch';
    $('#testPlan').disabled = !!paused;
    $('#planStatus').textContent = paused ? 'Đã tạm dừng' : state.running ? 'Đang chạy' : 'Sẵn sàng';
    $('#planStatus').className = 'badge ' + (paused ? 'stopped' : 'done');
    $('#trayMode').hidden = !state.tray || state.background || state.draftOnly;
    $('#hostNote').textContent = paused
      ? 'Không tự đăng trong lúc tạm dừng. Khi bật lại, trợ lý bỏ qua giờ đã qua.'
      : state.tray
        ? 'Bấm Chạy nền để ẩn trình duyệt. Nhấp đúp biểu tượng Vũ Đạt gần đồng hồ Windows để mở lại. Máy cần thức, có mạng và còn đăng nhập Windows.'
        : 'Mở VuDat-Lich.exe nếu muốn chạy nền. Với chế độ hiện tại, cần để cửa sổ này mở.';
  };
  if (state.jobs) window.planView();
  $('#storeTimes').onclick = async () => {
    try {
      const days = $$('.weekday[aria-pressed=true]').map((b) => Number(b.dataset.day));
      const times = $('#dailyTimes')
        .value.split(/[,;\s]+/)
        .filter(Boolean)
        .map((s) => s.replace(/^(\d):/, '0$1:'));
      state = await call('calendar', slots.validate({ days, times }));
      edited = false;
      renderPlans();
      msg('Đã lưu khung giờ Việt Nam. Các bài đã hẹn giữ nguyên giờ.');
    } catch (e) {
      msg(e.message, true);
    }
  };
  $('#autoTime').onchange = () => {
    $('#at').disabled = $('#autoTime').checked;
    if ($('#at').disabled) $('#at').value = slots.local(slots.next(state.calendar, state.jobs)[0]);
  };
  $('#pauseJobs').onclick = async () => {
    if (
      state.paused &&
      !await askUser('Bật lịch trên máy này?',
        'Kiểm tra nick Facebook, các bài chờ và bảo đảm máy cũ đã dừng. Các bài còn hạn sẽ tự đăng.', 'Bật lịch'
      )
    )
      return;
    state = await call('pause', !state.paused);
    renderPlans();
  };
  $('#trayMode').onclick = async () => {
    if (loading || loadingMove) return msg('Chờ xử lý ảnh hoặc chuyển máy xong.', true);
    if (edited) return msg('Bấm Lưu giờ trước khi chuyển sang chạy nền.', true);
    if (
      !await askUser('Chạy nền trên máy này?',
        'Chuyển sang chạy nền sẽ đóng các tab trong cửa sổ riêng của trợ lý. Hãy hoàn tất đăng nhập và kiểm tra các nháp Facebook trước khi tiếp tục.', 'Chạy nền'
      )
    )
      return;
    await save();
    await call('background');
  };
  window.inspectPlan = async (job) => {
    const d = await call('inspectJob', job.id);
    const item = workshop.products.find((p) => p.id === d.product);
    $('#jobLine').textContent = slots.label(d.at) + ' · ' + job.groups.join(', ');
    $('#jobText').textContent = d.variants
      ? d.ids.map((id, i) => job.groups[i] + '\n' + d.variants[id]).join('\n\n────────\n\n')
      : d.text;
    const src = [...(d.usePhoto ? ['img/' + item.photo + '.webp'] : []), ...d.extra];
    $('#jobPhotos').replaceChildren(...src.map((s) => photo(s, item.title, 'thumb')));
    $('#jobModal').showModal();
  };
  const modal = $('#moveModal');
  function info(text) {
    $('#moveInfo').hidden = false;
    $('#moveInfo').textContent = text;
  }
  function lock(on) {
    loadingMove = on;
    for (const b of modal.querySelectorAll('input,button')) b.disabled = on;
  }
  modal.oncancel = (e) => {
    if (loadingMove) e.preventDefault();
  };
  modal.onclose = () => {
    $('#moveKey').value = '';
    $('#moveFile').value = '';
  };
  $('#moveData').onclick = () => {
    if (loading) return msg('Chờ ảnh xử lý xong.', true);
    if (edited) return msg('Lưu khung giờ trước khi chuyển máy.', true);
    $('#moveInfo').hidden = true;
    modal.showModal();
  };
  function password() {
    const pass = $('#moveKey').value;
    if (pass.length < 8) throw new Error('Dùng mật khẩu riêng có ít nhất 8 ký tự để bảo vệ tệp.');
    return pass;
  }
  $('#exportData').onclick = async () => {
    try {
      const pass = password();
      if (
        !await askUser('Xuất dữ liệu và tạm dừng lịch?',
          'Tệp gồm bản nháp, ảnh, lịch, nhóm và lịch sử. Nhớ mật khẩu riêng, trợ lý không lưu mật khẩu này.', 'Xuất và tạm dừng'
        )
      )
        return;
      lock(true);
      info('Đang tạo tệp…');
      await save();
      const r = await call('exportMove', { pass, draft: data(), images: extras });
      state = r.state;
      renderPlans();
      $('#moveKey').value = '';
      info('Đã tạm dừng lịch. Chép tệp này và bộ ứng dụng sang máy mới. ' + r.file);
    } catch (e) {
      info(e.message);
    } finally {
      lock(false);
    }
  };
  function read(file) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result.split(',')[1]);
      reader.onerror = () => reject(new Error('Không đọc được tệp.'));
      reader.readAsDataURL(file);
    });
  }
  $('#importData').onclick = async () => {
    try {
      const pass = password(),
        file = $('#moveFile').files[0];
      if (!file || file.size > 90 * 1024 * 1024) throw Error('Chọn tệp .vudat không quá 90 MB.');
      if (
        !await askUser('Nhập dữ liệu từ tệp?',
          'Tệp sẽ thay bản nháp, ảnh nháp và khung giờ hiện tại. Danh sách nhóm và lịch sử sẽ được gộp. Lịch sẽ tạm dừng cho đến khi bạn bật lại.', 'Nhập dữ liệu'
        )
      )
        return;
      lock(true);
      info('Đang kiểm tra tệp…');
      clearTimeout(saveTimer);
      const r = await call('importMove', { pass, b64: await read(file) });
      state = r.state;
      edited = false;
      $('#moveKey').value = '';
      const d = state.draft;
      if (d) {
        product = workshop.products.find((p) => p.id === d.product);
        tone = d.tone;
        $('#contact').value = d.contact;
        $('#body').value = d.text;
        $('#photo').checked = d.usePhoto;
      }
      sources = [];
      extras = [];
      chosen.clear();
      settings = { enabled: true, place: 'smart', size: 38, opacity: 68 };
      $('#brand').checked = true;
      $('#place').value = 'smart';
      for (const k of ['size', 'opacity']) {
        $('#' + k).value = settings[k];
        $('#' + k + 'Label').textContent = settings[k] + '%';
      }
      for (const uri of r.images) {
        const [prefix, content] = uri.split(',');
        const file = new File([Uint8Array.from(atob(content), (c) => c.charCodeAt(0))], 'vu-dat', {
          type: prefix.slice(5, -7),
        });
        sources.push({ file, already: true });
        extras.push(uri);
      }
      $('#photoHint').textContent = extras.length
        ? 'Ảnh chuyển từ máy cũ giữ nguyên như bản đã xuất.'
        : 'Kéo ảnh vào đây hoặc dán bằng Ctrl + V · Tối đa 4 ảnh';
      await saveImages();
      renderProduct();
      destinations();
      historyList();
      renderPlans();
      info(
        'Đã nhập ' +
          r.count +
          ' lịch chờ. Lịch đang tạm dừng. Đăng nhập Facebook, kiểm tra bài và nhóm rồi bấm Bật lại lịch.'
      );
    } catch (e) {
      info(e.message);
    } finally {
      lock(false);
    }
  };
})();
