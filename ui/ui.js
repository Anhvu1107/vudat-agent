'use strict';
const $ = (s) => document.querySelector(s),
  $$ = (s) => [...document.querySelectorAll(s)];
const names = {
  folder: 'M3 6a2 2 0 0 1 2-2h5l3 3h6a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2zM3 10h18',
  calendar: 'M3 5h18v16H3zM3 10h18M8 3v4M16 3v4M7 14h2M12 14h2M7 17h2',
  save: 'M12 3v12M7 10l5 5 5-5M3 16v5h18v-5',
  pen: 'M14 5l5 5M4 20l5-1L21 7l-5-5L4 14z',
  group: 'M16 21v-2c0-6-13-6-13 0v2M9 4a4 4 0 1 0 .01 0M16 4c5 0 5 7 0 7M18 15q4 1 4 6',
  person: 'M4 21c0-9 16-9 16 0M12 3a4 4 0 1 0 .01 0',
  history: 'M3 11a9 9 0 1 1 2 7M3 5v6h6M12 7v6l4 2',
  facebook: 'M14 22V13h3l1-4h-4V7q0-2 2-2h2V2h-4q-4 0-4 5v2H7v4h3v9Z',
  out: 'M14 3h7v7M21 3l-11 11M9 5H4v15h15v-6',
  shield: 'M12 2 3.5 6v6q0 6 8.5 10 8.5-4 8.5-10V6ZM8 12l3 3 5-6',
  stars:
    'M9 3Q8 12 2 13q6 1 7 9 1-8 7-9-6-1-7-10ZM18 2l1.1 3.8L22 7l-2.9 1.2L18 12l-1.1-3.8L14 7l2.9-1.2Z',
  arrow: 'M4 12h16M14 6l6 6-6 6',
  redo: 'M3 10a9 9 0 1 1 1 7M3 4v6h6',
  image: 'M3 4h18v16H3zM3 17l6-6 5 5 3-3 4 4M15 8h1v1h-1z',
  plus: 'M12 5v14M5 12h14',
  copy: 'M8 8h12v13H8zM4 16V3h11',
  play: 'M6 3v18l14-9Z',
};
for (const i of $$('[data-i]'))
  i.innerHTML =
    '<svg aria-hidden="true" viewBox="0 0 24 24" fill="' +
    (i.dataset.i === 'facebook' ? 'currentColor' : 'none') +
    '" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="' +
    names[i.dataset.i] +
    '"/></svg>';
let state = { groups: [], history: [] },
  chosen = new Set(),
  product = workshop.products[0],
  tone = 'trade',
  extras = [];
let saveTimer,
  toastTimer,
  lastRow,
  prepared,
  loading = false;
let sources = [],
  settings = { enabled: true, place: 'smart', size: 38, opacity: 68 };
let draftTabs = [],
  draftTarget = null,
  tabRequest = 0;
function el(tag, text = '', cls = '') {
  const e = document.createElement(tag);
  e.textContent = text;
  e.className = cls;
  return e;
}
function button(text, action, cls = 'link') {
  const b = el('button', text, cls);
  b.onclick = action;
  return b;
}
// The managed browser dismisses native confirm() calls when no handler is attached.
// Keep approval in the panel, with Cancel focused and Escape treated as cancellation.
function askUser(title, details, action, id = 'approveAction') {
  const modal = el('dialog');
  const actions = el('div', '', 'actions');
  const cancel = button('Hủy', () => modal.close('cancel'), 'secondary');
  const approve = button(action, () => modal.close('approve'), 'primary');
  approve.id = id;
  actions.append(cancel, approve);
  modal.append(el('h2', title), el('div', details, 'ibText'), actions);
  document.body.append(modal);
  return new Promise(resolve => {
    modal.onclose = () => {
      if (modal.contains($('#toast'))) document.body.append($('#toast'));
      modal.remove();
      resolve(modal.returnValue === 'approve');
    };
    modal.showModal();
    cancel.focus();
  });
}
function photo(src, alt, cls = '') {
  const img = el('img', '', cls);
  img.src = src;
  img.alt = alt;
  return img;
}
window.showGroupReview = ({ ticket, target, profile, text, image }) => {
  const modal = el('dialog');
  modal.id = 'reviewGroup';
  const actions = el('div', '', 'actions');
  const cancel = button('Hủy', () => modal.close(), 'secondary');
  const approve = button('Cho tool đăng vào nhóm', event => {
    if (event.isTrusted && !approve.disabled) modal.close('approve');
  }, 'primary');
  const agree = el('input');
  agree.type = 'checkbox';
  approve.disabled = true;
  agree.onchange = () => { approve.disabled = !agree.checked; };
  const label = el('label', '', 'check consent');
  label.append(agree, el('span', 'Tôi đã kiểm tra bài và đồng ý đăng một lần vào nhóm trên.'));
  actions.append(cancel, approve);
  modal.append(el('h2', 'Duyệt bài đăng nhóm'), el('p', 'Tài khoản Facebook · ' + profile),
    el('strong', target.name), el('small', target.url), el('div', text, 'ibText'),
    photo(image, 'Ảnh có logo từ bài cá nhân'),
    el('p', 'Chỉ đăng vào nhóm này. Giữ nguyên bài cá nhân và lịch. Bản duyệt có hiệu lực 15 phút.'),
    label, actions);
  modal.onclose = async () => {
    modal.remove();
    if (modal.returnValue !== 'approve' || !agree.checked) {
      await call('cancelGroupReview', { ticket });
      return msg('Đã hủy, chưa gửi bài vào nhóm.');
    }
    busy(true);
    try {
      state = await call('approveGroupReview', { ticket, confirm: true });
      historyList();
      renderPlans();
      msg(state.outcome.text, state.outcome.kind !== 'ok');
    } finally {
      busy(false);
      show('history');
    }
  };
  document.body.append(modal);
  modal.showModal();
  cancel.focus({ preventScroll: true });
};
function msg(text, warn = false) {
  const modal = $('dialog[open]');
  const toast = $('#toast');
  (modal || document.body).append(toast);
  toast.querySelector('span').textContent = text;
  toast.className = warn ? 'warn' : '';
  toast.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => (toast.hidden = true), warn ? 16000 : 7500);
}
$('#dismiss').onclick = () => ($('#toast').hidden = true);
async function call(method, data) {
  if (!window.desktop) throw new Error('Mở ứng dụng bằng Mo-tro-ly.cmd để kết nối với trình duyệt.');
  const r = await window.desktop(method, data);
  if (r.error) {
    if (!['models', 'rewrite'].includes(method)) msg(r.error, true);
    throw new Error(r.error);
  }
  return r.value;
}
window.addEventListener('unhandledrejection', (e) => {
  msg(e.reason.message || String(e.reason), true);
  e.preventDefault();
});
function show(page) {
  if (state.running) return;
  for (const item of $$('.page')) item.hidden = item.id !== page;
  $$('nav button').forEach((b) => b.classList.toggle('active', b.dataset.page === page));
  $('footer').hidden = page !== 'compose';
  window.scrollTo(0, 0);
  if (page === 'plans') {
    renderPlans();
    if (window.reloadServices) window.reloadServices();
  }
  if (page === 'inbox') window.inboxView?.();
}
$$('[data-page],[data-goto]').forEach(b => b.onclick = () => {
  if (state.running) return;
  $('#toast').hidden = true;
  show(b.dataset.page || b.dataset.goto);
});
$$('[data-close]').forEach((b) => (b.onclick = () => b.closest('dialog').close()));
$$('dialog').forEach((d) =>
  d.addEventListener('close', () => {
    if (d.contains($('#toast'))) {
      $('#toast').hidden = true;
      document.body.append($('#toast'));
    }
  })
);
function data() {
  return {
    text: $('#body').value,
    product: product.id,
    tone,
    contact: $('#contact').value,
    usePhoto: $('#photo').checked,
  };
}
function payload() {
  return { ...data(), ids: [...chosen], extra: [...extras] };
}
function save() {
  clearTimeout(saveTimer);
  return call('save', data());
}
function pics() {
  return [...($('#photo').checked ? ['img/' + product.photo + '.webp'] : []), ...extras];
}
function update(lazy = false) {
  $('#sample').textContent = $('#body').value || 'Nhập nội dung để xem trước.';
  $('#length').textContent = $('#body').value.length + ' ký tự';
  if (!state.running)
    $('#chosenCount').textContent =
      (chosen.size ? chosen.size + ' nơi đã chọn' : 'Chưa chọn nơi đăng') + ' · ' + pics().length + ' ảnh';
  if (lazy) {
    clearTimeout(saveTimer);
    saveTimer = setTimeout(save, 450);
  }
}
function renderPhotos() {
  $('#visuals').replaceChildren(
    ...pics().map((src) => {
      const img = photo(src, product.title);
      img.onclick = () => {
        $('#largePhoto img').src = src;
        $('#largePhoto').showModal();
      };
      return img;
    })
  );
  $('#brandPanel').hidden = !sources.length;
  $('#brandOpts').hidden = !settings.enabled || sources.every((x) => x.already);
  $('#extras').replaceChildren(
    ...extras.map((url, i) => {
      const b = button(
        '',
        () => {
          if (loading) return;
          sources.splice(i, 1);
          extras.splice(i, 1);
          if (!sources.length)
            $('#photoHint').textContent = 'Kéo ảnh vào đây hoặc dán bằng Ctrl + V · Tối đa 4 ảnh';
          renderPhotos();
          update(true);
          saveImages();
        },
        'extra'
      );
      b.title = 'Bỏ ảnh ' + (i + 1);
      b.append(photo(url, b.title));
      return b;
    })
  );
  update();
}
function renderProduct() {
  $('#products').replaceChildren(
    ...workshop.products.map((item) => {
      const b = button(
        item.name,
        () => choose(item, tone),
        'product' + (product === item ? ' selected' : '')
      );
      b.title = item.title;
      b.prepend(photo('img/' + item.photo + '.webp', ''));
      b.setAttribute('aria-pressed', String(product === item));
      return b;
    })
  );
  for (const b of $$('[data-tone]')) b.classList.toggle('chosen', b.dataset.tone === tone);
  $('#photoLabel').textContent = product.illustration ? 'Dùng ảnh minh họa' : 'Dùng ảnh xưởng';
  renderPhotos();
}
// Recognize a saved generated draft without marking the user's own edits as disposable.
function currentCopy() {
  const value = $('#body').value, contact = $('#contact').value;
  for (const [id, item] of Object.entries(salesLibrary.catalog)) {
    if (id !== product.id && item.family !== product.id) continue;
    const index = salesLibrary.drafts(id, tone).findIndex(d => editorCopy(d, product, contact) === value);
    if (index !== -1) return { id, index };
  }
}
function editorCopy(draft, item, contact) {
  return salesLibrary.format(draft, contact, item.illustration ? item.fact : '');
}
async function choose(item, t, force = false, kind, index = -1) {
  const body = $('#body');
  if (!force && product === item && t === tone) return;
  const current = currentCopy();
  if (
    body.value.trim() &&
    !current &&
    !await askUser('Thay nội dung?', 'Bài đang chỉnh sửa sẽ được thay bằng mẫu mới.', 'Thay nội dung')
  )
    return;
  if (!force && product === item && current?.index >= 0) {
    kind = current.id;
    index = current.index;
  }
  if (product !== item && !sources.length) $('#photo').checked = true;
  tone = t;
  product = item;
  if (index < 0) body.value = workshop.write(product, tone, $('#contact').value);
  else {
    const list = salesLibrary.drafts(kind, tone);
    const draft = list[index % list.length];
    if (kind !== product.id && kind !== current?.id) $('#photo').checked = false;
    body.value = editorCopy(draft, item, $('#contact').value);
    msg(draft.label + ' · ' + (index % list.length + 1) + '/' + list.length +
      (kind !== product.id && !pics().length ? ' · Thêm ảnh đúng mặt hàng trước khi đăng.' : ''));
  }
  renderProduct();
  update(true);
}
$('#write').onclick = () => {
  const request = $('#command').value;
  const r = workshop.understand(request);
  if (r.error) return msg(r.error, true);
  const kind = salesLibrary.specific(r.id, request);
  choose(
    workshop.products.find((p) => p.id === r.id),
    r.tone,
    true, kind, kind === r.id ? -1 : 0
  );
};
$('#command').onkeydown = (e) => {
  if (e.key === 'Enter') $('#write').click();
};
$('#reset').onclick = () => choose(product, tone, true);
$('#nextCopy').onclick = () => {
  const current = currentCopy();
  choose(product, tone, true, current?.id || product.id, (current?.index ?? -1) + 1);
};
$$('[data-tone]').forEach((b) => (b.onclick = () => choose(product, b.dataset.tone)));
$('#body').oninput = () => update(true);
$('#contact').onchange = () => {
  const body = $('#body'),
    contact = $('#contact').value.trim();
  const base = body.value.replace(/(?:^|\n)(?:Liên hệ xưởng Vũ Đạt • |Nhận báo giá qua )?Zalo \+?[\d .-]+$/, '').trimEnd();
  body.value = salesLibrary.withContact(base, contact);
  update(true);
};
$('#photo').onchange = () => {
  renderPhotos();
  update(true);
};
$('#copy').onclick = async () => {
  try {
    await navigator.clipboard.writeText($('#body').value);
  } catch {
    $('#body').select();
    if (!document.execCommand('copy')) return msg('Nhấn Ctrl + C để sao chép phần đã chọn.');
  }
  msg('Đã sao chép nội dung.');
};
function saveImages() {
  return branding
    .draft({ sources, settings, photo: $('#photo').checked })
    .catch(() => msg('Không lưu được ảnh nháp. Hãy kiểm tra ảnh khi mở lại.', true));
}
async function processImages(files = [], restore = false) {
  if (loading || state.running) return;
  if (files.length + sources.length > 4) return msg('Tối đa 4 ảnh mới mỗi bài.', true);
  const drop = $('#drop'),
    hint = $('#photoHint'),
    prev = hint.textContent;
  const opts = {
    enabled: $('#brand').checked,
    place: $('#place').value,
    size: +$('#size').value,
    opacity: +$('#opacity').value,
  };
  drop.inert = true;
  loading = true;
  hint.textContent = 'Đang xử lý ảnh trên máy…';
  try {
    const next = [...sources];
    for (const f of files) next.push(await branding.importFile(f));
    const output = [];
    for (const src of next) output.push(await branding.render(src, opts));
    if (files.length && !sources.length) $('#photo').checked = false;
    settings = opts;
    sources = next;
    extras = output.map((x) => x.url);
    const kept = next.filter((x) => x.already).length;
    hint.textContent = next.length
      ? kept === next.length
        ? 'Đã nhận ra ảnh có logo, giữ nguyên bản đã gắn.'
        : opts.enabled
          ? 'Đã gắn logo · Bấm ảnh xem trước để phóng to'
          : 'Đã tắt gắn logo cho ảnh mới'
      : 'Kéo ảnh vào đây hoặc dán bằng Ctrl + V · Tối đa 4 ảnh';
    renderPhotos();
    update(!restore);
    if (!restore) {
      await saveImages();
      await save();
    }
  } catch (e) {
    $('#brand').checked = settings.enabled;
    for (const k of ['place', 'size', 'opacity']) $('#' + k).value = settings[k];
    hint.textContent = prev;
    msg(e.message || 'Không xử lý được ảnh.', true);
  } finally {
    loading = false;
    drop.inert = false;
  }
}
$('#files').onchange = (e) => {
  const files = Array.from(e.target.files);
  e.target.value = '';
  if (files.length) processImages(files);
};
for (const id of ['brand', 'place', 'size', 'opacity']) $('#' + id).onchange = () => processImages();
for (const id of ['size', 'opacity'])
  $('#' + id).oninput = (e) => ($('#' + id + 'Label').textContent = e.target.value + '%');
window.addEventListener('dragover', (e) => {
  e.preventDefault();
  if (!$('#compose').hidden) $('#drop').classList.add('over');
});
window.addEventListener('dragleave', (e) => {
  if (!e.relatedTarget) $('#drop').classList.remove('over');
});
window.addEventListener('drop', (e) => {
  e.preventDefault();
  $('#drop').classList.remove('over');
  if (!$('#compose').hidden && !$('dialog[open]') && e.dataTransfer.files.length)
    processImages([...e.dataTransfer.files]);
});
window.addEventListener('paste', (e) => {
  if ($('#compose').hidden || $('dialog[open]') || !e.clipboardData.files.length) return;
  e.preventDefault();
  processImages([...e.clipboardData.files]);
});
$('#export').onclick = async () => {
  if (!loading && extras.length)
    msg('Đã lưu ' + extras.length + ' ảnh vào ' + (await call('export', extras)));
};
function destinations() {
  if (state.openGroupPreview) {
    selectTab();
    return;
  }
  const gs = state.groups;
  chosen = new Set([...chosen].filter((id) => gs.some((g) => g.id === id)));
  $('#counter').textContent = chosen.size + '/' + gs.length;
  $('#nGroups').textContent = gs.length;
  const first = gs.find((g) => chosen.has(g.id));
  $('#dest').textContent = first
    ? first.name + (chosen.size > 1 ? ' + ' + (chosen.size - 1) + ' nơi' : '')
    : 'Nhóm Facebook';
  function render(g, selecting) {
    const row = el('div', '', 'pick'),
      label = el(selecting ? 'label' : 'div', '', 'check');
    const name = el('div', g.name);
    name.append(el('small', g.url.replace('https://www.', '')));
    if (selecting) {
      const cb = el('input');
      cb.type = 'checkbox';
      cb.checked = chosen.has(g.id);
      cb.onchange = () => {
        if (cb.checked) chosen.add(g.id);
        else chosen.delete(g.id);
        destinations();
      };
      label.append(cb);
    }
    label.append(name);
    row.append(label);
    if (!selecting)
      row.append(
        button('Bỏ khỏi danh sách', async () => {
          state = await call('remove', g.id);
          destinations();
        })
      );
    return row;
  }
  $('#picks').replaceChildren(...gs.map((g) => render(g, true)));
  $('#allGroups').replaceChildren(...gs.map((g) => render(g, false)));
  if (!gs.length) {
    $('#picks').append(
      el('div', 'Vào Nơi đăng để thêm trang cá nhân hoặc nhóm nhận bài.', 'empty')
    );
    $('#allGroups').append(el('div', 'Chưa lưu nơi đăng nào.', 'empty'));
  }
  update();
}
function selectTab() {
  draftTarget = draftTabs.find((t) => t.token === $('#tabTarget').value) || null;
  chosen = new Set(draftTarget ? [draftTarget.id] : []);
  $('#draft').disabled = !draftTarget;
  $('#dest').textContent = draftTarget?.name || 'Nhóm Facebook';
  $('#targetURL').textContent = draftTarget?.url || '';
  update();
}
async function refreshDraftTabs() {
  if (!state.openGroupPreview || state.running) return;
  const request = ++tabRequest;
  const tabs = await call('openGroupTabs');
  if (request !== tabRequest || state.running) return;
  draftTabs = tabs;
  const list = $('#tabTarget'),
    previous = list.value;
  const label = tabs.length ? 'Chọn một nhóm đang mở' : 'Chưa thấy trang chính của nhóm';
  list.replaceChildren(
    new Option(label, ''),
    ...tabs.map((t, i) => new Option((tabs.length > 1 ? i + 1 + '. ' : '') + t.name, t.token))
  );
  list.disabled = !tabs.length;
  if (tabs.some((t) => t.token === previous)) list.value = previous;
  else if (tabs.length === 1 && !previous) list.value = tabs[0].token;
  selectTab();
}
$('#tabTarget').onchange = selectTab;
$('#reloadTabs').onclick = refreshDraftTabs;
$('#addHere').onclick = $('#addGroup').onclick = () => {
  $('#links').value = '';
  $('#groupModal').showModal();
};
$('#addProfile').onclick = async () => {
  if (!state.profile) return msg('Vào Lịch đăng để lưu tài khoản Facebook trước.', true);
  state = await call('addProfile');
  destinations();
  renderPlans();
  msg('Đã thêm trang cá nhân. Đánh dấu nơi đăng khi bạn muốn dùng.');
};
$('#saveGroup').onclick = async () => {
  const old = state.groups;
  try {
    state = await call('add', $('#links').value);
  } catch {
    return;
  }
  if (!$('#compose').hidden)
    state.groups.filter((g) => !old.some((o) => o.id === g.id)).forEach((g) => chosen.add(g.id));
  destinations();
  $('#groupModal').close();
  msg('Đã lưu nhóm trên máy.');
};
const statusNames = {
  demo: 'Đã thử trên máy',
  draft: 'Đã điền thử',
  posted: 'Đã đăng',
  pending: 'Chờ duyệt',
  uncertain: 'Cần kiểm tra',
  sending: 'Cần kiểm tra',
  stopped: 'Đã dừng',
  cleared: 'Chưa gửi',
};
function historyList() {
  const rows = state.history.filter((r) => !$('#hideDemo').checked || r.mode === 'post');
  $('#logs').replaceChildren(
    ...rows.map((r) => {
      const row = el('div', '', 'entry'),
        label = el('b', r.group);
      label.append(el('small', r.product));
      const notes = el('div', r.note, 'note');
      if (r.filename && r.caption) {
        const details = el('details');
        details.append(el('summary', 'Xem bài từ ' + r.filename), el('div', r.caption, 'ibText'));
        notes.append(details);
      }
      if (['sending', 'uncertain'].includes(r.status) && r.mode === 'post')
        notes.append(
          button('Xác minh kết quả', () => {
            lastRow = r.id;
            $('#resolution').value = 'posted';
            $('#verifyNote').textContent = r.group + ' • ' + r.product;
            $('#resolveModal').showModal();
          })
        );
      row.append(
        el('time', slots.label(Date.parse(r.date))),
        label,
        el('span', statusNames[r.status], 'badge ' + r.status),
        notes
      );
      return row;
    })
  );
  if (!rows.length) $('#logs').append(el('div', 'Chưa có lượt chạy nào ở đây.', 'empty'));
}
$('#resolve').onclick = async () => {
  state = await call('resolve', { id: lastRow, status: $('#resolution').value });
  historyList();
  $('#resolveModal').close();
};
$('#hideDemo').onchange = historyList;
$('#login').onclick = () => call('login');
$('#ai').onclick = async () => {
  $('#aiModal').showModal();
  $('#aiRun').disabled = true;
  $('#models').hidden = true;
  const status = $('#modelStatus');
  status.textContent = 'Đang tìm mô hình đã cài…';
  try {
    const models = await call('models');
    if (!models.length) {
      status.textContent = 'Chưa có mô hình cục bộ. Bạn có thể đóng cửa sổ này để dùng Soạn nhanh.';
      return;
    }
    $('#models').replaceChildren(...models.map((name) => new Option(name, name)));
    $('#models').hidden = false;
    status.textContent = 'Kiểm tra lại thông tin do AI viết trước khi duyệt.';
    $('#aiRun').disabled = false;
  } catch (e) {
    status.textContent = e.message;
  }
};
$('#aiRun').onclick = async () => {
  $('#aiRun').disabled = true;
  $('#modelStatus').textContent = 'Đang viết trên máy…';
  const initial = $('#body').value;
  try {
    const result = await call('rewrite', { model: $('#models').value, text: initial });
    if (!$('#aiModal').open || $('#body').value !== initial) return;
    $('#body').value = result;
    update(true);
    $('#aiModal').close();
    msg('Đã viết lại trên máy. Kiểm tra lại thông số và liên hệ.');
  } catch (e) {
    $('#modelStatus').textContent = e.message;
  } finally {
    $('#aiRun').disabled = false;
  }
};
function busy(on) {
  state.running = on;
  $('main').inert = on;
  $('header').inert = on;
  $('footer').hidden = !on && $('#compose').hidden;
  $('.foot .actions').hidden = on;
  $('#stop').hidden = !on;
  $('#stop').disabled = false;
  if (on) $('#chosenCount').textContent = 'Đang chuẩn bị…';
  else update();
}
window.progress = (p) => {
  if (state.running)
    $('#chosenCount').textContent = p.index + '/' + p.total + ' • ' + p.group + ' · ' + p.step;
};
$('#stop').onclick = async () => {
  $('#stop').disabled = true;
  await call('stop');
  msg('Đã yêu cầu dừng. Lượt đã bấm Đăng có thể vẫn được gửi.');
};
async function start(mode, input = payload()) {
  if (state.running || loading) return;
  if (mode === 'draft' && chosen.size !== 1)
    return msg('Chọn đúng một nơi để thử điền và dừng trước khi đăng.', true);
  busy(true);
  try {
    await save();
    state = await call('run', { ...input, mode });
    historyList();
    msg(state.outcome.text, state.outcome.kind === 'warn');
  } catch (e) {
    msg(e.message, true);
  } finally {
    busy(false);
  }
}
$('#demo').onclick = () => start('demo');
$('#draft').onclick = () => start('draft', { ...payload(), tabToken: draftTarget?.token });
function review(later) {
  if (!chosen.size) return msg('Chọn nơi nhận bài trước khi duyệt.', true);
  if (loading || !$('#body').value.trim()) return msg('Kiểm tra nội dung và ảnh trước khi gửi.', true);
  prepared = payload();
  $('#timeBox').hidden = !later;
  $('#confirmModal h2').textContent = later ? 'Hẹn giờ đăng bài' : 'Duyệt lượt đăng';
  if (later) {
    $('#awake').checked = false;
    const at = slots.next(state.calendar, state.jobs)[0];
    $('#autoTimeLine').hidden = !at;
    $('#autoTime').checked = !!at;
    $('#at').disabled = !!at;
    $('#at').value = slots.local(at || Date.now() + 30 * 60000);
    $('#whenNote').textContent = state.paused
      ? 'Lịch đang tạm dừng. Bạn cần bật lại để bài được gửi.'
      : 'Trợ lý sẽ tự bấm Đăng. Giữ máy thức và không đổi tài khoản Facebook.';
  }
  $('#approved').replaceChildren(
    ...state.groups
      .filter((g) => chosen.has(g.id))
      .map((g) => el('div', '• ' + g.name + ' · ' + g.url.replace('https://www.', '')))
  );
  $('#approvedText').textContent = prepared.text;
  $('#approvedPhotos').replaceChildren(...pics().map((u) => photo(u, product.title, 'thumb')));
  $('#recap').textContent = product.title + ' · ' + pics().length + ' ảnh · ' + chosen.size + ' nơi';
  $('#consent').checked = false;
  $('#send').disabled = true;
  $('#send').textContent = (later ? 'Hẹn đăng vào ' : 'Đăng vào ') + chosen.size + ' nơi';
  $('#confirmModal').showModal();
}
$('#review').onclick = () => review(false);
$('#schedule').onclick = () => review(true);
$('#consent').onchange = () => ($('#send').disabled = !$('#consent').checked);
$('#send').onclick = async () => {
  if (!$('#consent').checked || !$('#confirmModal').open) return;
  if (!$('#timeBox').hidden) {
    const at = slots.parse($('#at').value);
    if (!Number.isFinite(at) || at <= Date.now()) return msg('Chọn giờ đăng trong tương lai.', true);
    $('#send').disabled = true;
    try {
      await save();
      state = await call('schedule', {
        ...prepared,
        mode: 'post',
        at,
        useSlot: $('#autoTime').checked,
        awake: $('#awake').checked,
        confirm: true,
      });
      prepared = null;
      $('#confirmModal').close();
      show('plans');
      msg('Đã lưu lịch cùng nội dung và ảnh bạn vừa duyệt.');
    } catch (e) {
      msg(e.message, true);
    } finally {
      $('#send').disabled = false;
    }
    return;
  }
  $('#confirmModal').close();
  start('post', { ...prepared, confirm: true });
  prepared = null;
};
const jobNames = {
  queued: 'Đang chờ',
  working: 'Đang chạy',
  done: 'Đã xử lý',
  stopped: 'Đã dừng',
  cancelled: 'Đã hủy',
  missed: 'Lỡ giờ',
};
window.powerUpdate = (status) => {
  state.powerStatus = status;
  const labels = {
    starting: 'Đang kiểm tra nguồn điện…',
    awake: 'Đang giữ máy thức khi cắm sạc. Bạn vẫn có thể khóa màn hình. Hãy để nắp laptop mở.',
    battery: 'Máy đang dùng pin. Cắm sạc để bật giữ máy thức.',
    failed: 'Chưa giữ máy thức được. Kiểm tra cài đặt ngủ của Windows trước khi rời máy.',
  };
  $('#power').hidden = !labels[status];
  $('#power').textContent = labels[status] || '';
};
function renderPlans() {
  window.planView?.();
  window.inboxView?.();
  window.settingsView?.();
  window.powerUpdate(state.powerStatus);
  const jobs = state.jobs || [];
  $('#nPlans').textContent = jobs.filter((j) => j.status === 'queued').length;
  const wrap = $('#jobs');
  wrap.replaceChildren();
  const sorted = [...jobs].sort((a, b) => {
    const active = (j) => ['queued', 'working'].includes(j.status);
    return Number(active(b)) - Number(active(a)) || (active(a) ? a.at - b.at : b.at - a.at);
  });
  for (const job of sorted) {
    const r = el('div', '', 'entry'),
      title = el('b', job.name);
    title.append(
      el('small', job.total + ' ảnh · ' + (job.mode === 'demo' ? 'Mô phỏng' : job.groups.join(', ')))
    );
    const notes = el('div', job.note, 'note');
    if (job.status === 'queued' && job.mode === 'post')
      notes.append(button('Xem nội dung và ảnh', () => window.inspectPlan(job)));
    if (job.status === 'queued')
      notes.append(
        button('Hủy lịch', async () => {
          state = await call('cancel', job.id);
          renderPlans();
          msg('Đã hủy lịch.');
        })
      );
    r.append(
      el('time', slots.label(job.at)),
      title,
      el('span', statusNames[job.status] || jobNames[job.status], 'badge ' + job.status),
      notes
    );
    wrap.append(r);
  }
  if (!jobs.length)
    wrap.append(el('div', 'Chưa hẹn bài nào. Chọn nơi đăng ở trang Soạn bài, sau đó bấm Hẹn giờ.', 'empty'));
}
$('#testPlan').onclick = async () => {
  if (loading || state.running) return;
  state = await call('schedule', { ...payload(), mode: 'demo' });
  renderPlans();
  msg('Trợ lý sẽ thử trên máy sau 10 giây.');
};
window.scheduleUpdate = async ({ phase, job }) => {
  if (phase === 'start') {
    busy(true);
    $('#chosenCount').textContent = 'Đang chạy lịch · ' + job.name;
    const j = state.jobs.find((o) => o.id === job.id);
    if (j) Object.assign(j, job);
    renderPlans();
  } else {
    state = await call('state');
    busy(state.running);
    renderPlans();
    historyList();
    msg(job.note, job.status !== 'done');
  }
};
async function init() {
  state = await call('state');
  if (state.draftOnly) {
    $('#review').hidden = $('#schedule').hidden = $('#testPlan').hidden = true;
    $('#compose h1').textContent = 'Chỉ điền nháp';
    $('.local').textContent = 'Đã tắt tự đăng và hẹn giờ trong phiên này';
  }
  if (state.openGroupPreview) {
    $('#tabPicker').hidden = false;
    $('.picker').hidden = $('[data-page=groups]').hidden = $('[data-page=plans]').hidden = true;
    $('#draft').textContent = 'Điền nháp';
    $('#draft').className = 'primary';
    $('#draft').disabled = true;
  }
  const d = state.draft;
  if (d) {
    product = workshop.products.find((p) => p.id === d.product) || product;
    tone = d.tone;
    $('#photo').checked = d.usePhoto;
  }
  $('#contact').value = d?.contact ?? workshop.phone;
  $('#body').value = d?.text ?? workshop.write(product, tone);
  try {
    const saved = await branding.draft();
    if (saved?.sources?.length) {
      sources = saved.sources;
      settings = saved.settings;
      $('#photo').checked = d?.usePhoto ?? saved.photo;
      $('#brand').checked = settings.enabled;
      for (const k of ['place', 'size', 'opacity']) $('#' + k).value = settings[k];
      for (const k of ['size', 'opacity']) $('#' + k + 'Label').textContent = settings[k] + '%';
      await processImages([], true);
      if (!extras.length) sources = [];
    }
  } catch {
    msg('Không mở được ảnh nháp. Chọn lại ảnh trước khi đăng.', true);
  }
  renderProduct();
  destinations();
  historyList();
  renderPlans();
  busy(state.running);
  if (state.draftOnly) $('#gemini').hidden = $('#ibGemini').hidden = true;
  if (state.openGemini && !state.running && !$('#geminiModal').open) window.openGemini?.(true);
  if (state.openTelegram && !state.running) {
    show('plans');
    $('#telegramSetup').open = true;
    $('#telegramSetup').scrollIntoView({ block: 'center' });
    $('#botToken').focus({ preventScroll: true });
  }
  if (state.openGroupPreview) {
    window.addEventListener('focus', refreshDraftTabs);
    document.addEventListener('visibilitychange', () => {
      if (!document.hidden) refreshDraftTabs();
    });
    await refreshDraftTabs();
  }
  if (state.running) {
    const id = setInterval(async () => {
      state = await call('state');
      if (!state.running) {
        clearInterval(id);
        busy(false);
        historyList();
        msg('Xem Lịch sử để kiểm tra kết quả.');
      }
    }, 1500);
  }
}
init();
