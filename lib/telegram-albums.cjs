'use strict';
const { randomBytes }=require('node:crypto');
const { attachment, receivePhoto }=require('./telegram-photos.cjs');
const { reserved }=require('./telegram-job.cjs');
const { products, btn }=require('./telegram-menu.cjs');
const { family }=require('../ui/sales.js');

const pairs=items=>Array.from({length:Math.ceil(items.length/2)},(_,i)=>items.slice(i*2,i*2+2));
function label(row) {
  return row.blocked || (row.skipped?'Bỏ qua':(row.dispatch?'🚚 ':'')+(products[row.topic]||'❓ Chọn loại'));
}
function options(batch) {
  const rows=batch.rows, choices=[],id=randomBytes(9).toString('hex');
  const button=(title,op,value)=>{
    choices.push({op,value});
    return btn(title,'batch.'+id+'.'+(choices.length-1));
  };
  const title='📷 '+rows.length+' ảnh · '+batch.count+' mẫu trong kho';
  const lines=[title],keys=[];
  if(batch.edit!==undefined) {
    const row=rows[batch.edit];
    lines.push(row?'Ảnh '+(batch.edit+1)+' · '+label(row):batch.edit===-2?
      'Chỉ chọn nếu tất cả ảnh cửa chưa rõ mác cùng loại.':'Chọn một loại cho các ảnh chưa có nhãn.');
    if(row?.hint) lines.push('Giống mẫu '+products[row.hint]+'. Chỉ chọn nếu bạn biết đúng loại.');
    const ids=batch.edit===-2?['door304','door430']:Object.keys(products);
    keys.push(...pairs(ids.map(k=>button((k===row?.hint?'💡 ':'')+products[k],'set',k))));
    if(row) keys.unshift([button(row.dispatch?'Bỏ dấu 🚚 Xuất hàng':'🚚 Đánh dấu xuất hàng','scene')]);
    if(row) keys.push([button('Bỏ ảnh này','set','')]);
    keys.push([button('‹ Về bảng ảnh','back')]);
  } else {
    const ready=rows.filter(r=>r.topic&&!r.blocked).length;
    const pending=rows.filter(r=>!r.topic&&!r.skipped&&!r.blocked).length;
    lines.push('Chạm số để sửa. Dấu ❓ là ảnh cần chọn loại. Duyệt trong 15 phút.');
    lines.push('🚚 Xuất hàng · Chạm số để bật hoặc tắt cho từng ảnh.');
    if(rows.some(r=>r.color)) lines.push('Theo màu cửa Vũ Đạt · 🟦 304 · ⬜ 430. Kiểm tra lại nếu ảnh bị phản sáng.');
    const tips=rows.flatMap((row,i)=>row.hint?[(i+1)+' giống '+products[row.hint]]:[]);
    if(tips.length) lines.push('💡 '+tips.join(' · ')+'. Chưa dùng thông số dự đoán để viết bài.');
    for(const [i,row] of rows.entries()) if(row.blocked) lines.push((i+1)+' · '+row.blocked);
    keys.push(...pairs(rows.flatMap((row,i)=>row.blocked?[]:[button((i+1)+' · '+label(row),'edit',i)])));
    if(pending>1) keys.push([button('Chọn chung '+pending+' ảnh chưa rõ','edit',-1)]);
    const doors=rows.filter(r=>r.topic==='door').length;
    if(doors>1) keys.push([button('Đặt mác cho '+doors+' ảnh cửa chưa rõ','edit',-2)]);
    if(ready) keys.push([button('✅ Nhận '+ready+' ảnh'+(pending?' · bỏ '+pending+' chưa rõ':''),'save')]);
    keys.push([button('Hủy cả lô','cancel')]);
  }
  return {id,choices,caption:lines.join('\n'),keyboard:{inline_keyboard:keys}};
}

function createAlbums({db,now,vision,download,telegram,send,destination,refresh}) {
  const collecting=new Map(), reviews=new Map();
  function forget(id) {
    const batch=reviews.get(id);
    if(batch) clearTimeout(batch.timer);
    reviews.delete(id);
  }
  function reset() {
    collecting.clear();
    for(const id of reviews.keys()) forget(id);
  }
  function collect(m) {
    // A caption on an album can describe the whole batch. Only a file's own
    // name is trusted here. Never propagate a previous one-photo selection.
    const input=attachment({...m,caption:undefined,media_group_id:undefined});
    if(!input) return;
    const group=m.media_group_id;
    let batch=collecting.get(group);
    if(!batch) {
      batch={items:[],dir:destination(),profile:db.profile};
      collecting.set(group,batch);
    }
    if(batch.items.some(i=>i.messageId===m.message_id)) return;
    if(batch.items.length===10) {
      collecting.set(Symbol(),batch);
      batch={items:[],dir:destination(),profile:db.profile};
      collecting.set(group,batch);
    }
    batch.items.push({messageId:m.message_id,fileId:input.fileId||input.unlabelled,topic:input.topic,dispatch:input.dispatch,
      conflict:!!input.error&&!input.unlabelled});
    batch.last=now();
  }
  const valid=b=>db.options?.telegramPhotos && b.profile===db.profile && b.dir===destination();
  function remember(b,page) {
    Object.assign(b,{choices:page.choices,id:page.id});
    b.timer=setTimeout(()=>forget(page.id),Math.max(1,b.until-now()));
    b.timer.unref();
    reviews.set(page.id,b);
  }
  async function open(batch,current) {
    const live=()=>current() && valid(batch);
    if(!live()) return;
    batch.items.sort((a,b)=>a.messageId-b.messageId);
    for(const item of batch.items) {
      if(!live()) return;
      const photo=item.fileId && await download(item.fileId,live).catch(()=>null);
      if(photo?.key) item.photo=photo;
    }
    if(!live()) return;
    const result=await vision(batch.items,batch.dir,db,now());
    if(!live()) return;
    batch.count=result.count;
    const taken=new Set([...(db.inbox?.used||[]),...reserved(db)]);
    batch.rows=result.rows.map((r,i)=>{
      const item=batch.items[i],key=item.photo?.key;
      // Retain the digest, never the raw photo bytes, in an open review.
      delete item.photo;
      item.key=key;
      if(!key || taken.has(key)) return {blocked:key?'Trùng hoặc đã hẹn':'Lỗi ảnh'};
      taken.add(key);
      return r;
    });
    const page=options(batch);
    let sent;
    if(result.sheet) {
      const form=new FormData();
      form.set('chat_id',db.options.chatId);
      form.set('photo',new Blob([result.sheet],{type:'image/jpeg'}),'Bang-anh.jpg');
      form.set('caption',page.caption);
      form.set('reply_markup',JSON.stringify(page.keyboard));
      sent=await telegram('sendPhoto',form);
      batch.image=true;
    } else sent=await send(page.caption,page.keyboard,batch.items[0].messageId);
    if(!live() || !Number.isSafeInteger(sent?.message_id)) return;
    batch.messageId=sent.message_id;
    batch.until=now()+15*60000;
    if(reviews.size>=12) forget(reviews.keys().next().value);
    remember(batch,page);
  }
  async function flush(current) {
    for(const [key,batch] of collecting) {
      if(!current()) return;
      if(now()-batch.last<1000 && batch.items.length<10) continue;
      collecting.delete(key);
      try { await open(batch,current); }
      catch { if(current()) await send('Chưa phân loại được lô ảnh. Chưa thêm ảnh nào. Hãy gửi lại album.'); }
    }
  }
  async function edit(b,caption,keyboard) {
    await telegram(b.image?'editMessageCaption':'editMessageText',{
      chat_id:db.options.chatId,message_id:b.messageId,
      ...(b.image?{caption}:{text:caption}),reply_markup:keyboard});
  }
  async function save(b,current) {
    const live=()=>current() && valid(b);
    let count=0,dispatch=0;
    const counts=new Map();
    for(const [i,row] of b.rows.entries()) {
      if(!live()) return;
      if(!row.topic || row.blocked) continue;
      const item=b.items[i];
      try {
        const photo=await download(item.fileId,live);
        if(!live() || photo?.key!==item.key) continue;
        await receivePhoto({item:row,photo,destination,current:live,
          used:()=>[...(db.inbox?.used||[]),...reserved(db)],
          saved:()=>{count++;if(row.dispatch) dispatch++;counts.set(row.topic,(counts.get(row.topic)||0)+1);}});
      } catch { /* One unavailable file must not replace another item. */ }
    }
    if(!live()) return;
    refresh();
    const summary=[...counts].map(([k,n])=>products[k]+' × '+n).join(' · ');
    return ['Đã nhận '+count+'/'+b.rows.length+' ảnh vào hàng chờ.',summary,
      dispatch?'🚚 '+dispatch+' ảnh xuất hàng.':'',
      count<b.rows.length?'Các ảnh còn lại đã bỏ qua, bị trùng hoặc chưa tải được.':'',
      db.inbox?.enabled?'Lịch hiện tại sẽ dùng ảnh phù hợp.':'Chưa bật lịch tự đăng.'].filter(Boolean).join('\n');
  }
  async function handle(q,current) {
    const [, ,id,index]=q.data.split(/[:.]/);
    const b=reviews.get(id), choice=b?.choices[index];
    const ok=b && choice && /^\d+$/.test(index) && q.message.message_id===b.messageId &&
      now()<b.until && valid(b) && q.data==='vd1:batch.'+id+'.'+index;
    await telegram('answerCallbackQuery',{callback_query_id:q.id,
      ...(!ok?{text:'Nút cũ. Dùng bảng mới nhất hoặc gửi lại album.'}:choice.op==='save'?{text:'Đang nhận ảnh…'}:{})});
    if(!ok || !current() || !valid(b) || now()>=b.until || reviews.get(id)!==b) return;
    forget(id);
    const {op,value}=choice;
    if(op==='cancel'||op==='save') {
      const caption=op==='cancel'?'Đã hủy cả lô. Chưa thêm ảnh.':await save(b,current);
      if(!caption || !current()) return;
      const keyboard={inline_keyboard:[[btn('🗂 Ảnh chờ','queue'),btn('📅 Lịch đăng','schedule')]]};
      try {await edit(b,caption,keyboard);} catch {if(current()) await send(caption,keyboard);}
      return;
    }
    if(op==='scene') {
      const row=b.rows[b.edit];
      row.dispatch=!row.dispatch;
    }
    if(op==='set') {
      const targets=b.edit===-2 ? b.rows.filter(r=>r.topic==='door') :
        b.edit===-1 ? b.rows.filter(r=>!r.topic&&!r.blocked&&!r.skipped) : [b.rows[b.edit]];
      for(const row of targets) {
        if(value && row.exact && (family(row.exact)!==family(value) ||
            (row.exact!==family(row.exact) && value!==family(value) && row.exact!==value))) {
          await send('Nhãn này khác mẫu gốc của xưởng. Hãy kiểm tra lại hoặc bỏ ảnh.');
          continue;
        }
        row.topic=value;
        row.skipped=!value;
        delete row.hint;
        delete row.color;
      }
    }
    b.edit=op==='edit'?value:undefined;
    const page=options(b);
    await edit(b,page.caption,page.keyboard);
    if(current()) remember(b,page);
  }
  return {collect,flush,handle,reset,pending:()=>collecting.size>0};
}
module.exports={createAlbums};
