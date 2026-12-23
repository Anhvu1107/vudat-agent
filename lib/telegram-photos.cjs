'use strict';
const fs = require('node:fs');
const path = require('node:path');
const { folder } = require('./inbox.cjs');
const { filename } = require('./recognize.cjs');
const { catalog, family, specific } = require('../ui/sales.js');
const { hash } = require('./store.cjs');
const { sceneLabel } = require('./photo-scenes.cjs');

const limit = 20 * 1024 * 1024;
const help = 'Bấm 📷 Gửi ảnh → chọn đúng mặt hàng → gửi lại một ảnh. Hoặc ghi tên sản phẩm, ví dụ Bản lề, Nẹp V, Cua-304. ' +
  'JPG, PNG, WebP tối đa 20 MB. Gửi ảnh chỉ đưa vào hàng chờ.';
const identify = text => specific(filename(text || ''), text || '');
const compatible = (a, b) => !a || !b || a === b || family(a) === b || family(b) === a;

function ownerMessage(update, chatId) {
  const m = update.message;
  return !!m && m.chat?.type === 'private' && !m.from?.is_bot &&
    String(m.from?.id) === chatId && String(m.chat.id) === chatId &&
    Number.isFinite(m.date);
}
function attachment(m, selection) {
  if (m.animation || m.video || m.sticker || m.forward_origin) return null;
  const file = m.document || (Array.isArray(m.photo) && m.photo.at(-1));
  if (!file?.file_id) return null;
  if (m.media_group_id) return { error: 'Chọn loại từng ảnh trong bảng phân loại album.' };
  if (file.file_size > limit) return { error: 'Ảnh vượt quá 20 MB.' };
  const hint = identify(m.caption);
  const name = identify(file.file_name);
  if (hint === 'conflict' || name === 'conflict' || !compatible(hint, name))
    return { error: 'Tên ảnh hoặc chú thích mâu thuẫn. Kiểm tra lại sản phẩm và gửi lại.' };
  let topic = name && family(name) === hint ? name : hint || name;
  if (selection && Object.hasOwn(catalog, selection)) {
    if (!compatible(topic, selection))
      return { error: 'Loại vừa chọn khác tên ảnh hoặc chú thích. Chọn lại sản phẩm rồi gửi lại ảnh.' };
    if (!topic || family(selection) === topic) topic = selection;
  }
  const dispatch=sceneLabel(m.caption) ?? sceneLabel(file.file_name);
  const scene=dispatch===undefined ? {} : {dispatch};
  if (!Object.hasOwn(catalog, topic)) return { error: help, unlabelled:file.file_id,...scene };
  return { fileId: file.file_id, topic,...scene };
}
function imageType(b) {
  if (b.length < 24) return '';
  if (b.subarray(0, 3).toString('hex') === 'ffd8ff' && b.readUInt16BE(b.length - 2) === 0xffd9) return 'jpg';
  if (b.subarray(0, 8).toString('hex') === '89504e470d0a1a0a' &&
      b.toString('ascii', 12, 16) === 'IHDR') return 'png';
  if (b.toString('ascii', 0, 4) === 'RIFF' && b.toString('ascii', 8, 12) === 'WEBP') return 'webp';
  return '';
}
async function fetchPhoto({fileId,telegram,request,token,current}) {
  const info = await telegram('getFile', { file_id:fileId });
  if (!current()) return;
  if (info.file_size > limit) return 'Ảnh vượt quá 20 MB.';
  if (!/^(?:[\w-]+\/)*[\w-]+\.[a-z0-9]+$/i.test(info.file_path || ''))
    return 'Không đọc được đường dẫn ảnh Telegram.';
  const response = await request('https://api.telegram.org/file/bot' + token + '/' + info.file_path, {
    redirect: 'error', signal: AbortSignal.timeout(30000),
  });
  if (!response.ok || !response.body) throw Error('download');
  if (Number(response.headers?.get('content-length')) > limit) return 'Ảnh vượt quá 20 MB.';
  const chunks = [];
  let total = 0;
  for await (const chunk of response.body) {
    total += chunk.length;
    if (total > limit) return 'Ảnh vượt quá 20 MB.';
    chunks.push(chunk);
  }
  if (!current()) return;
  if (info.file_size && info.file_size !== total) throw Error('download');
  const data = Buffer.concat(chunks);
  const ext = imageType(data);
  if (!ext) return 'Không nhận được ảnh JPG, PNG hoặc WebP hợp lệ.';
  const key = hash(data);
  return {data,ext,key};
}
async function receivePhoto({ item, telegram, request, token, destination, current, used, saved, photo, detectScene }) {
  if (item.error) return item.error;
  const image=photo || await fetchPhoto({fileId:item.fileId,telegram,request,token,current});
  if(!current() || !image) return;
  if(typeof image==='string') return image;
  const {data,ext,key}=image;
  if(item.key && key!==item.key) return 'Ảnh đã thay đổi. Chưa thêm ảnh, vui lòng gửi lại.';
  if (used().includes(key)) return 'Ảnh này đã dùng ở một lượt trước. Không thêm lại.';
  const dir = folder(destination());
  // Encode the digest as letters so digits never get mistaken for an inox grade.
  const tag = key.slice(0, 24).replace(/./g, (n) => String.fromCharCode(97 + parseInt(n, 16)));
  const suffix = '-tg-' + tag + '.' + ext;
  if (fs.readdirSync(dir).some((n) => n.endsWith(suffix))) return 'Ảnh đã có trong thư mục. Không thêm bản trùng.';
  let dispatch=item.dispatch;
  if(dispatch===undefined && detectScene) {
    dispatch=await detectScene(image);
    if(!current() || dir!==folder(destination()) || used().includes(key)) return 'Ảnh hoặc thư mục đã đổi. Chưa thêm ảnh.';
    if (fs.readdirSync(dir).some(n=>n.endsWith(suffix))) return 'Ảnh đã có trong thư mục. Không thêm bản trùng.';
  }
  const tagScene=dispatch ? '-Xuat-hang' : dispatch===false ? '-Anh-thuong' : '';
  const name = catalog[item.topic].code + tagScene + suffix;
  const temp = path.join(dir, '~' + name + '.part');
  try {
    fs.writeFileSync(temp, data, { flag: 'wx' });
  } catch (e) {
    if (e.code === 'EEXIST') return 'Có tệp tải dở. Kiểm tra thư mục ảnh trên máy.';
    throw e;
  }
  try {
    fs.renameSync(temp, path.join(dir, name));
  } finally {
    fs.rmSync(temp, { force: true });
  }
  saved?.({ ref: key.slice(0, 32) });
  return 'Đã nhận ' + catalog[item.topic].label + (dispatch?' · 🚚 Xuất hàng':'') + ' vào hàng chờ. Chưa đăng Facebook.';
}
module.exports = { ownerMessage, attachment, receivePhoto, fetchPhoto, help };
