'use strict';
const dialog = document.querySelector('[role=dialog]');
document.querySelector('#open').onclick = () => (dialog.hidden = false);
document.querySelector('input').onchange = (e) => {
  for (const f of e.target.files) {
    const img = new Image();
    img.src = URL.createObjectURL(f);
    document.querySelector('#photos').append(img);
  }
};
document.querySelector('#post').onclick = () => {
  dialog.hidden = true;
  document.querySelector('[role=alert]').innerText = 'Bài viết của bạn đã được đăng (mô phỏng).';
};
