'use strict';
// Work on the input File every time. No edits are made to the source on disk.
const branding = (() => {
  let assets;
  async function init() {
    if (assets) return assets;
    const { svg, known } = await call('logo');
    const load = async (text) => {
      const logo = new Image();
      logo.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(text);
      await logo.decode();
      return logo;
    };
    assets = { known, dark: await load(svg), light: await load(svg.replaceAll('#131419', '#ffffff')) };
    return assets;
  }
  const tag = 'VuDatAgentLogoV1';
  function stamped(data) {
    // APP15 marks copies exported by this app, even after the file is renamed.
    const header = String.fromCharCode(255, 239, 0, tag.length + 2) + tag;
    const bytes = atob(data.slice(23));
    return 'data:image/jpeg;base64,' + btoa(bytes.slice(0, 2) + header + bytes.slice(2));
  }
  async function importFile(file) {
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type) || file.size > 24 * 1024 * 1024)
      throw new Error('Chọn JPEG, PNG hoặc WebP tối đa 24 MB mỗi ảnh.');
    const { known } = await init();
    const buf = await file.arrayBuffer();
    const already =
      new TextDecoder().decode(buf.slice(6, 6 + tag.length)) === tag ||
      known.includes(
        Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', buf)), (n) =>
          n.toString(16).padStart(2, '0')
        ).join('')
      );
    return { file, already };
  }
  function chooseArea(ctx, w, h, logoW, logoH, where) {
    const border = Math.round(Math.min(w, h) * 0.045),
      right = w - border - logoW,
      bottom = h - border - logoH;
    const candidates = {
      br: [right, bottom],
      bl: [border, bottom],
      center: [(w - logoW) / 2, (h - logoH) * 0.56],
      tr: [right, border],
      tl: [border, border],
    };
    const items = where === 'smart' ? Object.entries(candidates) : [[where, candidates[where]]];
    const sampler = document.createElement('canvas');
    sampler.width = 60;
    sampler.height = 12;
    const small = sampler.getContext('2d', { willReadFrequently: true });
    return items
      .map(([position, [left, top]], i) => {
        const x = Math.round(left),
          y = Math.round(top);
        small.drawImage(ctx.canvas, x, y, logoW, logoH, 0, 0, 60, 12);
        const data = small.getImageData(0, 0, 60, 12).data;
        let sum = 0,
          edges = 0,
          prev = 0,
          squares = 0;
        for (let k = 0; k < data.length; k += 4) {
          const val = 0.2126 * data[k] + 0.7152 * data[k + 1] + 0.0722 * data[k + 2];
          sum += val;
          squares += val ** 2;
          if (k % 240) edges += Math.abs(val - prev);
          prev = val;
        }
        const mean = sum / 720,
          spread = Math.sqrt(Math.max(0, squares / 720 - mean ** 2));
        const light = mean < 138;
        return {
          position,
          x,
          y,
          light,
          score: spread + edges / 720 + 0.18 * (128 - Math.abs(mean - 128)) + i * 2,
        };
      })
      .sort((a, b) => a.score - b.score)[0];
  }
  async function render(source, opts) {
    if (source.already && source.file.size <= 6291456) {
      return {
        url: await new Promise((resolve, reject) => {
          const r = new FileReader();
          r.onload = () => resolve(r.result);
          r.onerror = reject;
          r.readAsDataURL(source.file);
        }),
        position: 'kept',
      };
    }
    const bmp = await createImageBitmap(source.file, { imageOrientation: 'from-image' }).catch(
      () => null
    );
    if (!bmp) throw new Error('Không mở được ảnh. Hãy chọn ảnh JPEG, PNG hoặc WebP khác.');
    const canvas = document.createElement('canvas');
    try {
      if (bmp.width < 90 || bmp.height < 90)
        throw new Error('Ảnh quá nhỏ. Chọn ảnh có mỗi chiều từ 90 px.');
      const factor = Math.min(1, 3200 / Math.max(bmp.width, bmp.height));
      const w = (canvas.width = Math.round(bmp.width * factor)),
        h = (canvas.height = Math.round(bmp.height * factor));
      const ctx = canvas.getContext('2d', { alpha: false });
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, w, h);
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(bmp, 0, 0, w, h);
      const mark = opts.enabled && !source.already;
      let area = { position: 'off' };
      if (mark) {
        const a = await init();
        const aspect = a.dark.naturalWidth / a.dark.naturalHeight;
        const lw = Math.max(1, Math.round(Math.min((opts.size * w) / 100, h * 0.27 * aspect))),
          lh = Math.max(1, Math.round(lw / aspect));
        area = chooseArea(ctx, w, h, lw, lh, opts.place);
        ctx.save();
        ctx.globalAlpha = opts.opacity / 100;
        ctx.shadowBlur = Math.max(1, lw / 170);
        ctx.shadowColor = area.light ? 'rgba(0,0,0,.38)' : 'rgba(255,255,255,.48)';
        ctx.drawImage(area.light ? a.light : a.dark, area.x, area.y, lw, lh);
        ctx.restore();
      }
      let url;
      for (const quality of [0.94, 0.87, 0.78, 0.66]) {
        url = canvas.toDataURL('image/jpeg', quality);
        if (url.length < 8388500) break;
      }
      if (url.length >= 8388500) throw new Error('Ảnh sau xử lý vượt 6 MB, hãy dùng ảnh nhỏ hơn.');
      if (mark) url = stamped(url);
      return { url, position: area.position, light: area.light };
    } finally {
      bmp.close();
      canvas.width = canvas.height = 1;
    }
  }
  async function draft(value) {
    return new Promise((resolve, reject) => {
      const request = indexedDB.open('VuDatAnhNhap', 1);
      request.onupgradeneeded = () => request.result.createObjectStore('anh');
      request.onerror = () => reject(request.error);
      request.onsuccess = () => {
        const db = request.result,
          write = value !== undefined;
        const tx = db.transaction('anh', write ? 'readwrite' : 'readonly'),
          store = tx.objectStore('anh');
        const item = !write
          ? store.get(1)
          : value.sources.length
            ? store.put(value, 1)
            : store.delete(1);
        tx.oncomplete = () => {
          db.close();
          resolve(item.result);
        };
        tx.onabort = () => {
          db.close();
          reject(tx.error);
        };
      };
    });
  }
  return { importFile, render, draft };
})();
