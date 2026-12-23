'use strict';
const { catalog, tones } = require('../ui/sales.js');
const { local } = require('../ui/slots.js');
const { caption } = require('./caption.cjs');
const { batchSize, requestBody } = require('./gemini-sales.cjs');
const { keyPlan, quotaDay, classifyFailure } = require('./gemini-keys.cjs');
const { fail } = require('./store.cjs');

const model = 'gemini-3.1-flash-lite';
const endpoint = 'https://generativelanguage.googleapis.com/v1beta/models/' + model + ':generateContent';
const norm = s => s.normalize('NFC').replace(/\s+/g,' ').trim();
const same = s => s.toLowerCase().replace(/[^\p{L}\d]+/gu,' ').trim();
const numbers = s => (s.match(/\d+/g) || []).join('/');
function checked(row, topic, tone, dispatch=false) {
  if (typeof row?.head !== 'string' || typeof row.body !== 'string') return;
  const head = norm(row.head), body = norm(row.body);
  const name = catalog[topic].name;
  const text = head + ' ' + body;
  if (dispatch !== /lên xe|xuất hàng/iu.test(text)) return;
  if (dispatch && /hôm nay|sáng nay|chiều nay|tối nay|vừa |mới (?:lên|xuất)|giao |đã nhận|đến |về (?:tỉnh|kho)|đi |chuyến (?:đầu|cuối)/iu.test(text)) return;
  if (!head || !body || head.length > 80 || body.length > (tone === 'short' ? 60 : 105) ||
      !head.includes('Vũ Đạt') || !same(head).includes(same(name)) ||
      !/bán |nhận (làm|đơn|gia công)|cung cấp|sản xuất/iu.test(head) || /[?？]/.test(head) ||
      numbers(text) !== numbers(name) || (tone === 'owner' && /anh em/i.test(text))) return;
  if (/[\p{C}#@<>{}\[\]*|$₫%]|https?:|www\.|[a-z]\.[a-z]{2,}|zalo|hotline|điện thoại|inbox ngay|cần mua|tìm mua|xin (giá|báo giá)|báo giá giúp|ai bán|tìm nhà cung cấp/iu.test(text)) return;
  if (/bảo hành|giảm giá|giá (?:tốt|rẻ|sốc|xưởng|từ(?!ng)|chỉ)|rẻ nhất|miễn phí|cam kết|khuyến m[aã]i|ưu đãi|chiết khấu|triệu|nghìn|ngàn|đồng\/|vnd|chính hãng|nhập khẩu|có sẵn|sẵn (?:kho|hàng)|còn hàng|vừa (?:giao|lắp|xong|về)|giao (?:ngay|nhanh|tận|toàn)|bao (?:ship|lắp)|freeship|tiết kiệm điện|tuyệt đối|đảm bảo|bền bỉ|hàng đầu|số một|hôm qua|khách vừa|trong ảnh/iu.test(text)) return;
  if (/lắp đặt|bán sỉ|bán lẻ|sẵn máy|hàng sẵn|cho tròn vai|êm ru|lạnh giá|giá lạnh|luôn mở|từng milimet|hoàn thiện đúng|tính toán kỹ|mẹo |đo từ tâm|đo giúp|hướng dẫn đo|tránh .*vướng|nên chọn|bạn nên|cần chú ý|đừng quên|lưu ý khi|cần lưu ý|chú ý khi|khi lắp/iu.test(text)) return;
  for (const material of ['inox','eps','pir','pu','pvc','nhôm','thép','silicone','cao su']) {
    if ((' '+same(text)+' ').includes(' '+material+' ') && !same(name).includes(material)) return;
  }
  return {head,body};
}

function createGemini({store, vault, request=fetch, now=Date.now}) {
  const {db} = store;
  // Older installs saved a daily cap. Keep their usage statistics and server cooldown.
  if (db.gemini && Object.hasOwn(db.gemini,'limit')) {
    delete db.gemini.limit;
    store.save();
  }
  const day = () => local(now()).slice(0,10);
  const count = () => db.geminiUsage?.day === day() ? db.geminiUsage.calls : 0;
  let running = false;
  const view = () => {
    const {order,total,rotate,rotating,standby,paused} = keyPlan(db.gemini,now());
    return {
      configured:!!db.gemini?.secret, enabled:!!db.gemini?.enabled && !!db.gemini?.secret,
      used:count(), model, backups:Math.max(0,order.length-1), total, rotate, rotating, standby, paused,
    };
  };
  function configure({key,enabled,forget,addBackups,rotate}) {
    if (running) fail('Chờ Gemini viết xong rồi thay đổi cài đặt.');
    if (forget === true) {
      delete db.gemini;
    } else if (addBackups) {
      const config = db.gemini;
      if (!config?.secret) fail('Lưu khóa chính trước khi thêm khóa dự phòng.');
      if (!Array.isArray(addBackups) || !addBackups.length ||
          addBackups.some(k=>typeof k !== 'string' || !/^[\w.-]{20,256}$/.test(k)))
        fail('Khóa dự phòng chưa đúng định dạng.');
      const current = vault(config.secret,true);
      const keys = [...new Set([current.key,...(current.spares || []),...addBackups])];
      if (keys.length > 10) fail('Tối đa 10 khóa trên máy.');
      if (keys.length === (current.spares?.length || 0)+1) fail('Khóa này đã được lưu.');
      if (config.roles) {
        for (let i=config.backups+1; i<keys.length; i++) config.roles[i]='standby';
      }
      config.secret = vault({key:keys[0],spares:keys.slice(1)});
      config.backups = keys.length - 1;
      if (config.keyError) {
        delete config.retryAt;
        delete config.keyError;
      }
    } else {
      const value = String(key || '').trim();
      if (value && !/^[\w.-]{20,256}$/.test(value)) fail('Khóa Gemini chưa đúng định dạng.');
      const secret = value ? vault({key:value}) : db.gemini?.secret;
      if (!secret) fail('Dán khóa Gemini từ Google AI Studio vào ô trên.');
      // Updating a checkbox must not reset an active server cooldown.
      db.gemini = {...db.gemini,secret,enabled:enabled === true,cache:db.gemini?.cache || {}};
      if (value) {
        db.gemini.backups = 0;
        delete db.gemini.roles;
        delete db.gemini.rotateFrom;
        if (db.gemini.keyError) delete db.gemini.retryAt;
        delete db.gemini.keyError;
      } else if (rotate === true) {
        db.gemini.rotateFrom ??= quotaDay(now());
      } else if (rotate === false) {
        delete db.gemini.rotateFrom;
      }
    }
    store.save();
    return view();
  }
  async function generate({topic,tone,dispatch}, config) {
    const {order,total} = keyPlan(config,now());
    if (!order.length) return {note:'Không có khóa Gemini đang hoạt động.'};
    const credentials = vault(config.secret,true);
    const keys = [credentials.key,...(credentials.spares || [])];
    if (keys.length !== total) fail('Cần kiểm tra lại bộ khóa Gemini.');
    const payload = JSON.stringify(requestBody(topic,tone,count(),model,dispatch));
    const timeout = AbortSignal.timeout(18000);
    for (const [position,i] of order.entries()) {
      db.geminiUsage = {day:day(),calls:count()+1};
      store.save();
      const response = await request(endpoint,{
        method:'POST',redirect:'error',signal:timeout,
        headers:{'content-type':'application/json','x-goog-api-key':keys[i]},
        body:payload,
      });
      if (response.ok) return {response};
      let error;
      try { error = (await response.json()).error; } catch {}
      const {invalid,limited,daily,denied,retry} = classifyFailure(response.status,error);
      if (invalid) {
        config.roles ??= Array(total).fill('daily');
        config.roles[i] = 'invalid';
        store.save();
        if (position+1 < order.length) continue;
      }
      if (daily) config.exhaustedDay = quotaDay(now());
      const wait = response.headers?.get?.('retry-after');
      const after = /^\d+$/.test(wait) ? Number(wait)*1000 : Date.parse(wait) - now();
      const delay = Math.max(0, after || 0, (parseFloat(retry) || 0)*1000);
      config.retryAt = now() + (delay || (limited || denied ? 900000 : 60000));
      config.keyError = invalid;
      store.save();
      return {note:limited ? 'Google đang giới hạn lượt Gemini.' :
        denied ? 'Gemini từ chối yêu cầu. Kiểm tra khóa và quyền truy cập.' : 'Gemini chưa sẵn sàng.'};
    }
  }
  async function pick(opts, allowRequest = true) {
    const {topic,tone} = opts;
    if (!Object.hasOwn(catalog,topic) || !Object.hasOwn(tones,tone)) fail('Chọn đúng sản phẩm và giọng viết.');
    const config = db.gemini;
    if (!config?.secret) return {note:'Chưa lưu khóa Gemini.'};
    const slot = topic + '-' + tone + (opts.dispatch?'-dispatch':'');
    const old = (config.cache[slot] || []).filter(row => checked(row,topic,tone,opts.dispatch));
    const choose = pool => caption({...opts,pool,history:db.history,jobs:db.jobs || []});
    const cached = choose(old);
    if (cached) return {text:cached,note:'Gemini · bản đã viết sẵn'};
    if (!allowRequest) return {note:'Đã giới hạn một lượt gọi cho ảnh này.'};
    if (running) return {note:'Gemini đang bận.'};
    if (config.exhaustedDay === quotaDay(now())) return {note:'Gemini đã hết hạn mức ngày của Google.'};
    if (config.retryAt > now()) return {note:'Gemini đang tạm ngưng. Kiểm tra khóa hoặc hạn mức.'};
    running = true;
    try {
      const result = await generate(opts,config);
      if (result.note) return result;
      const response = result.response;
      const candidate = (await response.json()).candidates?.[0];
      if (candidate?.finishReason !== 'STOP') return {note:'Gemini chưa trả đủ bài.'};
      const raw = candidate.content.parts.filter(p=>!p.thought).map(p=>p.text || '').join('');
      const rows = JSON.parse(raw);
      const fresh = [], seen = new Set(old.map(r=>same(r.body)));
      for (const row of Array.isArray(rows) ? rows.slice(0,batchSize) : []) {
        const copy = checked(row,topic,tone,opts.dispatch);
        if (!copy || seen.has(same(copy.body))) continue;
        fresh.push(copy);
        seen.add(same(copy.body));
      }
      const text = choose(fresh);
      if (!text) return {note:'Gemini chưa có bản mới đạt yêu cầu.'};
      config.cache[slot] = fresh.concat(old).slice(0,16);
      store.save();
      return {text,note:'Gemini · vừa viết',requested:true};
    } catch {
      return {note:'Chưa đọc được phản hồi Gemini. Kiểm tra kết nối và khóa.'};
    } finally {
      running = false;
    }
  }
  return {configure,view,pick};
}
module.exports = {createGemini,checked};
