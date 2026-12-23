'use strict';
(() => {
  let tones = {};
  let saved = '',
    selected = new Set(),
    working = false;
  const $i = (s) => $('#ib' + s);
  function approveOnce(owner, r) {
    return askUser('Đăng thật lên trang cá nhân ' + owner + '?',
      r.filename + '\n\n' + r.text + '\n\nGiữ đối tượng xem hiện tại của Facebook. Không đăng nhóm, không bật lịch.',
      'Cho trợ lý đăng một lần', 'ibApproveOnce');
  }
  function clearPreview() {
    const example = $i('Example');
    const empty = el('div', '', 'ibEmpty');
    empty.append(
      el('strong', 'Thả ảnh vào thư mục đã chọn'),
      el('p', 'Bấm Xem thử để kiểm tra nội dung, ảnh và vị trí logo Vũ Đạt trước khi chạy.')
    );
    example.replaceChildren(empty);
  }
  function summary() {
    $i('Total').textContent = selected.size + ' nơi đã chọn';
    $i('Help').textContent =
      $i('Topic').value === 'auto'
        ? 'Ví dụ Cua-304.jpg, Cua-430.jpg, Panel-EPS-01.png, Nep-U.jpg. AI không đoán mác inox từ màu ảnh.'
        : 'Dùng loại hàng này cho cả thư mục. Ảnh có tên hoặc mẫu xưởng mâu thuẫn sẽ được bỏ qua.';
  }
  function config() {
    return {
      path: $i('Path').value.trim().replace(/^"|"$/g, ''),
      ids: [...selected],
      topic: $i('Topic').value,
      tones,
      model: $i('AI').checked ? $i('Model').value.trim() : '',
      facts: $i('Facts').value,
      products: $i('Products').value,
      contact: $i('Contact').value.trim(),
      awake: $i('Awake').checked,
      calendar: state.calendar,
    };
  }
  function calendar(c) {
    if (!c) return 'Chưa đặt giờ. Vào Chỉnh lịch để chọn ngày và giờ đăng.';
    const days =
      c.days.length === 7
        ? 'Hằng ngày'
        : [1, 2, 3, 4, 5, 6, 0]
            .filter((d) => c.days.includes(d))
            .map((d) => (d ? 'T' + (d + 1) : 'CN'))
            .join(', ');
    return days + '  ·  ' + c.times.join(', ') + '  ·  Giờ Việt Nam';
  }
  window.inboxView = () => {
    if (!state.inbox || state.draftOnly) return;
    $('[data-page=inbox]').hidden = false;
    const o = state.inbox,
      on = o.enabled;
    const key = JSON.stringify([
      o.path,
      o.topic,
      o.contact,
      o.ids,
      o.daily,
      o.awake,
      o.tones,
      o.products,
      o.model,
      o.facts,
      on,
      o.count,
    ]);
    if (saved !== key) {
      tones = { ...o.tones };
      $i('AI').checked = !!o.model;
      for (const k of ['Model', 'Facts', 'Products']) $i(k).value = o[k.toLowerCase()] || '';
      saved = key;
      selected = new Set(o.daily && !on ? [] : o.ids);
      $i('Path').value = o.path;
      $i('Contact').value = o.contact;
      $i('Topic').replaceChildren(...Object.entries(o.labels).map(([k, v]) => new Option(v, k)));
      $i('Topic').value = o.topic;
      $i('Awake').checked = o.awake;
      clearPreview();
    }
    for (const id of ['Path', 'Topic', 'Choose', 'Awake', 'Contact', 'AI', 'Model', 'Facts', 'Products'])
      $i(id).disabled = on;
    selected = new Set([...selected].filter((id) => state.groups.some((g) => g.id === id)));
    const list = $i('Groups');
    list.replaceChildren();
    if (!state.groups.length)
      list.append(el('p', 'Thêm trang cá nhân hoặc nhóm trong mục Nơi đăng, rồi đánh dấu tại đây.'));
    for (const g of state.groups) {
      const label = el('label', '', 'check');
      const box = el('input');
      box.type = 'checkbox';
      box.value = g.id;
      box.checked = selected.has(g.id);
      box.disabled = on;
      box.onchange = () => {
        if (box.checked) selected.add(g.id);
        else selected.delete(g.id);
        summary();
        clearPreview();
      };
      const name = el('span', g.name);
      name.append(el('small', g.url.replace('https://www.', '')));
      const style = el('select');
      style.setAttribute('aria-label', 'Giọng văn cho ' + g.name);
      for (const [v, t] of [
        ['trade', 'Thợ thi công'],
        ['owner', 'Chủ kho'],
        ['short', 'Ngắn gọn'],
      ])
        style.add(new Option(t, v));
      style.value = tones[g.id] || 'trade';
      style.disabled = on;
      style.onchange = () => {
        tones[g.id] = style.value;
        clearPreview();
      };
      const wrap = el('div');
      label.append(box, name);
      wrap.append(label, style);
      list.append(wrap);
    }
    $i('Calendar').textContent = calendar(state.calendar);
    if (o.daily) {
      const plan = o.daily;
      const names = ids => ids.map(id => state.groups.find(g => g.id === id)?.name || 'Nơi đã đổi').join(', ');
      const details = el('div');
      details.append(el('strong', 'Lịch Telegram · ' + (on ? 'Đang dùng' : 'Đã tắt')));
      if (o.rotationSummary) details.append(el('p',o.rotationSummary));
      details.append(el('p',plan.reusePhotos ? '♻️ Hết ảnh mới, xoay ảnh cũ với nội dung mới.' : 'Chỉ dùng ảnh mới.'));
      for (const t of plan.times) details.append(el('p',t + ' · ' +
        (o.slotLabels?.[t] ? o.slotLabels[t]+' · ' : '') +
        (plan.rotate && !plan.routes[t] ? 'Luân phiên · ' : '') +
        (names(plan.routes[t] || plan.common) || 'Chưa chọn nơi')));
      details.append(el('small','Để giữ cách xoay ảnh, sản phẩm và nơi riêng từng giờ, hãy sửa và bật trong Telegram → Lịch đăng → Lịch hằng ngày.'));
      $i('Calendar').append(details);
    }
    const next = on && !state.paused ? slots.next(state.calendar, state.jobs)[0] : null;
    $i('Status').className = 'badge ' + (next ? 'done' : state.paused ? 'stopped' : '');
    $i('Status').textContent = state.paused
      ? 'Lịch đang tạm dừng'
      : next
        ? 'Đang bật · Lượt tới ' + slots.label(next)
        : 'Chưa bật tự đăng';
    $i('Plan').textContent = 'Thư mục ảnh · ' + $i('Status').textContent;
    $i('Toggle').textContent = on ? 'Tắt tự đăng' : 'Bật tự đăng';
    $i('Toggle').className = on ? 'stop' : 'primary';
    $i('Last').textContent = o.last || (o.daily?.reusePhotos ? 'Có thể dùng lại ảnh cũ với bài mới.' : 'Mỗi ảnh chỉ dùng một lần. Hết ảnh sẽ bỏ qua khung giờ đó.');
    $i('Hint').textContent = on
      ? 'Các giờ đã lưu sẽ chạy tự động. Tắt tự đăng trước khi sửa cài đặt. Xem kết quả từng nơi ở Lịch sử.'
      : 'Ảnh được xử lý trên máy. Nếu bật Gemini, xem thử có thể dùng một lượt viết. Lịch tự đăng sẽ gửi bài đến các nơi đã chọn mà không hỏi lại.';
    summary();
  };
  for (const id of ['Path', 'Contact', 'Topic', 'Facts', 'Products', 'AI', 'Model'])
    $i(id).oninput = () => {
      summary();
      clearPreview();
    };
  $i('Open').onclick = () => call('inboxOpen', config().path);
  $i('Choose').onclick = async () => {
    const dir = await call('inboxChoose');
    if (dir && !state.inbox.enabled) {
      $i('Path').value = dir;
      clearPreview();
    }
  };
  $i('Preview').onclick = async () => {
    if (working) return;
    working = true;
    const btn = $i('Preview'),
      box = $i('Example');
    btn.disabled = true;
    $i('Toggle').disabled = true;
    box.replaceChildren(el('p', 'Đang chọn ảnh và chèn logo…'));
    try {
      const opts = config();
      const r = await call('inboxPreview', opts);
      if (JSON.stringify(opts) !== JSON.stringify(config())) return clearPreview();
      if (r.empty) return box.replaceChildren(el('p', r.empty));
      const head = el('div', r.topic + ' · ' + r.reason, 'ibPhotoName');
      const details = el(
        'small',
        r.filename + ' · ' + (r.position === 'kept' ? 'Đã có logo' : 'Đã chèn logo')
      );
        const imageInfo = details.textContent;
        const source = id => {
          details.textContent = imageInfo + (r.sources?.[id] ? ' · ' + r.sources[id] : '');
        };
        source(opts.ids[0] || 'preview');
      box.replaceChildren(head, details, el('div', r.text, 'ibText'), photo(r.url, r.filename));
      if (r.replacement) box.prepend(el('p', r.replacement));
      if (opts.ids.length > 1) {
        const choose = el('select');
        choose.setAttribute('aria-label', 'Xem nội dung theo nhóm');
        for (const id of opts.ids)
          choose.add(new Option(state.groups.find((g) => g.id === id).name, id));
          choose.onchange = () => {
            box.querySelector('.ibText').textContent = r.variants[choose.value];
            source(choose.value);
          };
        box.prepend(choose);
      }
      if (r.skipped) box.append(el('p', 'Đã bỏ qua ' + r.skipped + ' ảnh. ' + r.warning));
      if (r.once) {
        const owner = state.profile;
        const send = button('Đăng một lần lên trang cá nhân', async () => {
          if (working || state.running) return;
          if (state.profile !== owner || JSON.stringify(opts) !== JSON.stringify(config()))
            return clearPreview();
          if (!await approveOnce(owner, r)) return;
          send.disabled = true;
          working = true;
          busy(true);
          try {
            state = await call('profileOnce', { id: r.once, confirm: true });
            historyList();
            renderPlans();
            box.replaceChildren(el('strong', state.outcome.text), el('div', r.text, 'ibText'), photo(r.url, r.filename));
            msg(state.outcome.text, state.outcome.kind !== 'ok');
          } finally {
            working = false;
            busy(false);
          }
        }, 'primary');
        send.id = 'ibProfileOnce';
        box.append(el('p', 'Chỉ trang cá nhân · ' + owner + ' · Giữ đối tượng xem hiện tại trên Facebook.'), send);
      }
    } catch (e) {
      box.replaceChildren(el('p', e.message));
    } finally {
      working = false;
      btn.disabled = false;
      $i('Toggle').disabled = false;
    }
  };
  $i('Toggle').onclick = async () => {
    const on = state.inbox.enabled;
    const opts = config();
    if (!on) {
      if ($i('AI').checked && !opts.model) return msg('Nhập tên mô hình Ollama đã cài.', true);
      if (state.paused) return msg('Lịch đang tạm dừng. Vào Lịch đăng để bật lại.', true);
      if (!opts.ids.length) return msg('Chọn nơi nhận bài trước.', true);
      if (!opts.calendar) return msg('Bấm Chỉnh lịch, chọn ngày và lưu giờ trước.', true);
      const names = state.groups
        .filter((g) => selected.has(g.id))
        .map((g) => '• ' + g.name + ' (' + g.id + ')')
        .join('\n');
      if (
        !await askUser('Bật lịch từ thư mục?',
          'Cho phép tự đăng thật bằng tài khoản Facebook đã đăng nhập?\n\n' +
            opts.path +
            '\n' +
            calendar(opts.calendar) +
            '\n' +
            $i('Topic').selectedOptions[0].text +
            ' · Zalo ' +
            opts.contact +
            '\n\n' +
            names +
            (state.inbox.daily ? '\n\nLịch này sẽ thay lịch Telegram, bỏ ưu tiên hàng tồn, xoay ảnh cũ, sản phẩm và nơi riêng từng giờ.' : '') +
            '\n\nMỗi lượt sẽ gửi một ảnh và bài viết đến các nơi trên, không hỏi lại. Kiểm tra quyền đăng và đối tượng xem trên Facebook.',
          'Bật tự đăng'
        )
      )
        return;
    }
    state = await call('inboxSet', on ? { enabled: false } : { ...opts, enabled: true, confirm: true });
    renderPlans();
    msg(
      on
        ? 'Đã tắt tự đăng từ thư mục.'
        : 'Đã bật tự đăng. Giữ ứng dụng mở hoặc chọn Chạy nền trong Lịch đăng.'
    );
  };
  window.inboxView();
})();
