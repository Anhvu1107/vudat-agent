'use strict';
const { randomBytes } = require('node:crypto');
const { createBooking } = require('./telegram-schedule.cjs');
const slots = require('../ui/slots.js');
const { products, screen, welcome, btn, card, imageCard } = require('./telegram-menu.cjs');

// Only the paired owner can navigate a menu sent by this bot in that chat.
function ownCallback(q, chatId, botId) {
  const m = q?.message;
  return !!m && !!q.id && !q.inline_message_id && !q.from?.is_bot &&
    String(q.from?.id) === chatId && m.chat?.type === 'private' && String(m.chat.id) === chatId &&
    m.from?.is_bot === true && String(m.from.id) === botId && !m.forward_origin &&
    Number.isSafeInteger(m.message_id) && m.message_id > 0 && m.date > 0 &&
    typeof q.data === 'string' && /^vd1:[a-z0-9.]{1,60}$/.test(q.data);
}
const home = () => btn('🏠 Menu chính','home');
const back = () => [btn('📅 Lịch đăng','schedule'),home()];
const nonce = () => randomBytes(10).toString('hex');
const prompt = (text, rows) => card(text, rows || [back()]);

function createButtons({ environment, control, busy, inbox, planner, delivery, directory, store, refresh, telegram, sendCard, replied }) {
  const booking = createBooking({ environment, planner, directory, store, inbox, busy, sendCard, sendImage, telegram, replied, refresh });
  let selection, confirmation;
  const photoActions = new Map();
  function reset() { selection = confirmation = null; photoActions.clear(); booking.reset(); }
  function takeProduct(m) {
    const selected = selection;
    selection = null;
    if (!selected) return null;
    const now = environment().now;
    if (now > selected.until || m.date < Math.floor(selected.at / 1000) - 3 ||
        m.message_id <= selected.messageId) return null;
    return selected.topic;
  }
  function chooseProduct(topic, messageId, env) {
    if (!env.db.options.telegramPhotos || !Object.hasOwn(products, topic)) return screen('photo',env);
    selection = { topic, at: env.now, until: env.now + 300000, id: nonce(), messageId };
    const active = !env.preview && env.db.inbox?.enabled && !env.db.paused;
    return prompt('📷 ' + products[topic] + '\n\nChạm kẹp giấy để gửi 1 ảnh trong 5 phút. Không cần ghi chú thích.\n\n' +
      (active ? 'Lịch thư mục đang bật. Ảnh sẽ vào hàng chờ của lịch.' : 'Ảnh sẽ vào hàng chờ. Lịch thư mục đang tắt hoặc tạm dừng.'),
      [[btn('Đổi sản phẩm','photo'),btn('Hủy chọn','cancel.' + selection.id)]]);
  }
  function askControl(action, messageId, env) {
    const pause = action === 'pause';
    if (env.preview || busy() || (pause ? env.db.paused :
        !env.db.paused || !env.db.remotePaused || env.db.delivery || !env.db.profile))
      return prompt('Lịch đã thay đổi hoặc đang bận. Bấm Lịch đăng để kiểm tra.');
    confirmation = { id: nonce(), action, messageId, until: env.now + 60000 };
    return prompt(pause ? '⏸ Tạm dừng tất cả lịch?\n\nCác bài quá giờ trong lúc tạm dừng sẽ được bỏ qua.' :
      '▶️ Tiếp tục lịch?\n\nCác bài còn hạn sẽ được tự động đăng. Bài quá giờ sẽ được bỏ qua.',
      [[btn(pause ? 'Xác nhận tạm dừng' : 'Xác nhận tiếp tục','ok.' + confirmation.id)],
        [btn('Quay lại','schedule')]]);
  }
  function retry(action, messageId) {
    const pending = confirmation;
    confirmation = null;
    const env = environment();
    const batch = env.db.delivery;
    if (!delivery || !planner || env.preview || busy() || !batch)
      return prompt('Đang bận hoặc không còn lượt dở. Mở Lịch đăng để kiểm tra.');
    try {
      if (action === 'retry.' + batch.id.replace(/-/g,'')) {
        const plan = delivery.retryPlan(batch.id);
        const lines = ['🔁 HẸN LẠI · ' + plan.groups.length + ' nhóm', plan.name.replace(/-tg-[a-p]{24}/, ''),
          'Dùng đúng ảnh có logo và nội dung đã duyệt. Chỉ gửi các nhóm chưa đăng.'];
        const limit = Math.max(0, Math.floor(3400 / plan.groups.length) - 110);
        plan.groups.forEach(({name,text},i) => lines.push('', (i+1) + '. ' + name,
          text.length > limit ? text.slice(0,limit) + '…' : text));
        if (lines.join('\n').length > 3800) return prompt('Danh sách dài. Kiểm tra lượt dở trên máy.');
        confirmation = { id: nonce(), action: 'retry', batchId: batch.id, key: plan.key,
          messageId, until: env.now + 120000 };
        return prompt(lines.join('\n') + '\n\nTính từ lúc xác nhận · Giờ Việt Nam', [
          [btn('✅ Xác nhận hẹn sau 5 phút','again.' + confirmation.id + '.5')],
          [btn('Hẹn sau 15 phút','again.' + confirmation.id + '.15'),btn('Quay lại','schedule')] ]);
      }
      const [,token,minutes] = action.split('.');
      if (pending?.action !== 'retry' || pending.batchId !== batch.id || token !== pending.id ||
          messageId !== pending.messageId || env.now >= pending.until ||
          !/^again\.[a-f0-9]{20}\.(5|15)$/.test(action))
        return prompt('Nút đã hết hiệu lực. Mở Lịch đăng để kiểm tra.');
      const job = delivery.reschedule(planner, batch.id, pending.key, env.now + Number(minutes)*60000);
      refresh();
      const seconds = String(new Date(job.at).getUTCSeconds()).padStart(2,'0');
      return prompt('✅ Đã hẹn lại ' + slots.label(job.at).replace(' · ', ':' + seconds + ' · ') +
        ' · Giờ Việt Nam\n' + job.groups.length + ' nhóm\n' + job.groups.join('\n'));
    } catch (error) {
      return prompt(error.code ? 'Không đọc được lượt đã lưu. Kiểm tra trên máy.' : error.message.slice(0,260));
    }
  }
  function applyPhotoAction(action, messageId, env) {
    const [,mode,id]=action.split('.');
    const item=photoActions.get(id);
    const backToQueue=[[btn('🗂 Ảnh chờ','queue'),home()]];
    if (!item || item.messageId!==messageId || item.until<=env.now || env.preview ||
        item.directory!==env.directory || item.profile!==env.db.profile ||
        action!=='photoauto.'+mode+'.'+id || !item.modes.includes(mode))
      return prompt('Nút cũ hoặc ảnh đã đổi. Mở lại ảnh trong Ảnh chờ.',backToQueue);
    try {
      inbox.setPhotoRule(item.directory,item.ref,mode);
      for (const [token, entry] of photoActions) if (entry.ref===item.ref) photoActions.delete(token);
      refresh();
      const reply = mode==='hide'?'🙈 Đã ẩn ảnh khỏi tự đăng đến khi bạn bỏ ẩn.' :
        mode==='dispatch'?'🚚 Đã đánh dấu xuất hàng. Bài mới sẽ viết theo cảnh này.' :
        mode==='ordinary'?'✅ Đã bỏ dấu xuất hàng. Bài mới sẽ chào bán sản phẩm như thường.' :
        mode==='skip'?'⏭ Đã bỏ ảnh này khỏi lượt tự động kế tiếp. Nếu thiếu ảnh thay thế, bot sẽ bỏ qua khung đó.' :
        '✅ Ảnh đã được phép tham gia vòng tự đăng trở lại.';
      return prompt(reply+'\nẢnh gốc và lịch hẹn riêng được giữ nguyên.',
        [[btn('🖼 Xem lại ảnh','image.original.'+item.ref)],...backToQueue]);
    } catch (error) {
      return prompt(error.code?'Chưa lưu được. Mở lại Ảnh chờ.':error.message.slice(0,250),backToQueue);
    }
  }
  async function sendImage(url, env, current, caption, keyboard, row) {
    const image = /^data:image\/(jpeg|png|webp);base64,(.+)$/.exec(url);
    if (!image) throw Error('preview');
    const form = new FormData();
    form.set('chat_id', env.db.options.chatId);
    form.set('photo', new Blob([Buffer.from(image[2],'base64')], { type: 'image/' + image[1] }),
      'VuDat.' + image[1]);
    form.set('caption', caption);
    const id=nonce(), modes=[];
    if (row?.ref && inbox?.setPhotoRule && !env.preview) {
      const choice=(label,mode)=>{
        modes.push(mode);
        return btn(label,'photoauto.'+mode+'.'+id);
      };
      const controls=row.hidden ? [choice('👁 Bỏ ẩn khỏi lịch tự đăng','restore')] : [
        row.skipNext ? choice('↩️ Hoàn tác bỏ qua','restore') : choice('⏭ Bỏ qua 1 lượt','skip'),
        choice('🙈 Ẩn khỏi tự đăng','hide'),
      ];
      const scene=row.dispatch ? choice('Bỏ dấu 🚚 Xuất hàng','ordinary') : choice('🚚 Đánh dấu xuất hàng','dispatch');
      keyboard={inline_keyboard:[controls,[scene],...keyboard.inline_keyboard]};
    }
    if (keyboard.inline_keyboard.length) form.set('reply_markup', JSON.stringify(keyboard));
    const sent=await telegram('sendPhoto', form);
    if (current() && modes.length && Number.isSafeInteger(sent?.message_id)) {
      if (photoActions.size>=24) photoActions.delete(photoActions.keys().next().value);
      photoActions.set(id,{ref:row.ref,modes,messageId:sent.message_id,until:env.now+900000,
        directory:env.directory,profile:env.db.profile});
    }
    if (current()) replied();
    return sent;
  }
  async function viewPhoto(action, env, current) {
    const match = /^image\.(original|logo)\.([a-f0-9]{32})$/.exec(action);
    const retry = [[btn('🗂 Danh sách ảnh','queue'), home()]];
    if (!match || !inbox || env.preview || busy() || inbox.active)
      return prompt('Chưa mở được ảnh. Vào danh sách ảnh và thử lại.', retry);
    const logo = match[1] === 'logo';
    const photo = await inbox.viewPhoto(env.directory, match[2], logo);
    if (!current()) return;
    if (!photo || environment().directory !== env.directory)
      return prompt('Ảnh đã đổi hoặc không còn trong thư mục. Mở lại danh sách ảnh nhé.', retry);
    const details = imageCard(photo, logo);
    await sendImage(photo.url, env, current, details.text, details.reply_markup,photo.rows[photo.index]);
  }
  async function previewPhoto(env, current) {
    if (!inbox || env.preview || busy() || inbox.active)
      return prompt('Máy đang bận hoặc ở chế độ nháp. Thử lại sau.', [[btn('🗂 Ảnh chờ','queue'), home()]]);
    const opts = inbox.view();
    const ids = opts.enabled && opts.daily && opts.nextAt ?
      require('./daily.cjs').atTime(opts,slots.next(env.db.calendar,env.db.jobs,opts.nextAt-1)[0]) :
      opts.enabled ? opts.ids : [];
    const sample = await inbox.preview({ ...opts, path: env.directory, ids },
      { readOnly: true });
    if (!current()) return;
    if (sample.empty) return prompt(sample.empty, [[btn('↻ Ảnh chờ','queue'), home()]]);
    const source = Object.values(sample.sources || {})[0];
    const selection = sample.replacement || (sample.promoted ? '📦 Ưu tiên hàng tồn' : sample.slotLabel);
    const title = ['👁 XEM THỬ  ·  '+sample.topic, sample.dispatch && '🚚 Xuất hàng', sample.reused && '♻️ Ảnh cũ · Bài mới', source, selection,
      'Chỉ xem trước, chưa gửi Facebook.'].filter(Boolean).join('\n');
    const text = title + '\n\n' + sample.text;
    await sendImage(sample.url, env, current, text.length <= 1024 ? text : title, { inline_keyboard: [
      [btn('🗂 Ảnh chờ','queue'),btn('📅 Lịch đăng','schedule')],[home()]] },{ref:sample.key?.slice(0,32),dispatch:sample.dispatch});
    if (!current()) return;
    if (text.length > 1024) {
      for (let i = 0; i < sample.text.length && current(); i += 3800)
        await sendCard({ text: sample.text.slice(i, i + 3800) });
    }
  }
  async function handle(q, current) {
    const action = q.data.slice(4), env = environment();
    const messageId = q.message.message_id;
    const imageAction = action.startsWith('image.');
    const answer = action === 'preview' || imageAction ? { text: 'Đang tạo bản xem thử…' } : {};
    // An expired callback must not change the schedule or attach a product.
    await telegram('answerCallbackQuery', { callback_query_id: q.id, ...answer });
    if (!current()) return;
    if (action==='daily' || action==='fastdaily' || action==='groups' || /^(?:fast|book|plan|dropjob)\./.test(action)) {
      selection = confirmation = null;
      return booking.handle(action,q,current);
    }
    booking.reset();
    let response;
    if (action.startsWith('photoauto.')) {
      selection = confirmation = null;
      response=applyPhotoAction(action,messageId,env);
    } else if (/^(retry|again)\./.test(action)) {
      selection = null;
      response = retry(action, messageId);
    } else if (action.startsWith('ok.')) {
      const pending = confirmation;
      confirmation = null;
      if (!pending || !['pause','resume'].includes(pending.action) || pending.messageId !== messageId || action !== 'ok.' + pending.id ||
          environment().now > pending.until)
        response = prompt('Nút đã hết hiệu lực. Mở Lịch đăng để xem trạng thái hiện tại.');
      else response = prompt(control('/' + pending.action));
    } else {
      confirmation = null;
      if (action === 'home') {
        reset();
        return sendCard(welcome());
      }
      if (action === 'newplan') {
        selection = null;
        response = screen('queue',env);
      } else if (action === 'preview' || imageAction) {
        try { response = imageAction ? await viewPhoto(action, env, current) : await previewPhoto(env, current); }
        catch { response = prompt('Chưa tạo được bản xem thử. Kiểm tra ảnh và ứng dụng trên máy.',
          [[btn('🗂 Ảnh chờ','queue'), home()]]); }
      } else if (action.startsWith('pick.')) response = chooseProduct(action.slice(5), messageId, env);
      else if (action.startsWith('cancel.')) {
        if (selection?.id && action === 'cancel.' + selection.id) selection = null;
        response = prompt('Đã đóng lựa chọn này.', [[btn('📷 Chọn sản phẩm','photo'), home()]]);
      } else if (action === 'pause' || action === 'resume') response = askControl(action, messageId, env);
      else {
        if (/^(photo|samples?)(\.|$)/.test(action)) selection = null;
        response = screen(action,env);
      }
    }
    if (!response || !current()) return;
    if (q.message.photo || !q.message.text) return sendCard(response);
    try {
      await telegram('editMessageText', { chat_id: env.db.options.chatId, message_id: messageId,
        ...response, link_preview_options: { is_disabled: true } });
      if (current()) replied();
    } catch {
      if (current()) await sendCard(response);
    }
  }
  return { reset, takeProduct, handle, input:booking.input };
}
module.exports = { createButtons, ownCallback };
