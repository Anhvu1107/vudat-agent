'use strict';
const $ = (id) => document.getElementById(id);
async function call(method, data) {
  const result = await window.desktop(method, data);
  if (result.error) throw new Error(result.error);
  return result.value;
}
const positions = { br: 'dưới phải', bl: 'dưới trái', tr: 'trên phải', tl: 'trên trái', center: 'giữa ảnh' };
let job;
function clock() {
  if (!job?.at) return;
  const due = new Date(job.at).toLocaleString('vi-VN');
  const seconds = Math.max(0, Math.ceil((job.at - Date.now()) / 1000));
  $('time').textContent = due + (job.status === 'waiting' ? ' · Còn ' + seconds + ' giây' : '');
}
window.showDraft = (data) => {
  job = data;
  document.body.dataset.status = job.status;
  $('status').textContent = job.step || 'Chọn một nơi đăng và giờ chạy thử';
  $('ownLine').hidden = !job.profile;
  $('ownLabel').textContent = 'Trang cá nhân của tôi · ' + job.profile;
  $('path').textContent = job.path;
  $('setup').hidden = job.status !== 'idle';
  $('scheduled').hidden = !job.at;
  $('target').textContent = job.target?.url || '';
  $('stop').hidden = !['waiting', 'working'].includes(job.status);
  $('result').hidden = !job.photo;
  if (job.photo) {
    $('topic').textContent = job.topic;
    const logo = job.position === 'kept' ? 'Giữ logo có sẵn' : 'Đã gắn logo · ' + positions[job.position];
    $('details').textContent = [job.filename, job.reason, logo].join(' · ');
    $('caption').textContent = job.text;
    $('photo').src = job.photo;
  }
  clock();
};
window.progress = ({ step }) => {
  if (job?.status === 'working') $('status').textContent = step;
};
async function action(method, data) {
  $('error').textContent = '';
  try {
    const value = await call(method, data);
    if (value?.status) window.showDraft(value);
  } catch (e) {
    $('error').textContent = e.message;
  }
}
const next = new Date(Date.now() + 60000);
$('when').value = new Date(next.getTime() - next.getTimezoneOffset() * 60000).toISOString().slice(0, 19);
$('open').onclick = () => action('openFolder');
$('stop').onclick = () => action('stop');
$('own').onchange = () => { $('groupLine').hidden = $('own').checked; };
$('start').onclick = () => action('draftAt', {
  personal: $('own').checked, url: $('group').value, at: new Date($('when').value).getTime(),
});
setInterval(clock, 1000);
action('draftState');
