'use strict';
const slots=require('../ui/slots.js');
const daily=require('./daily.cjs');
const rotation=require('./rotation.cjs');
const { itemPage, itemPolicy }=require('./telegram-slot-products.cjs');
const { dynamic }=require('./slot-products.cjs');
const { commonPlaces }=require('./telegram-shortcuts.cjs');
const { policy }=require('./photo-reuse.cjs');
const { catalog }=require('../ui/sales.js');
const { filename }=require('./recognize.cjs');
const { hash, fail }=require('./store.cjs');
const { candidates, placesPage, validatePlaces }=require('./telegram-places.cjs');
const { photoShelf }=require('./inbox.cjs');
const { reserved }=require('./telegram-job.cjs');

const digits=n=>String(n).padStart(2,'0');
const week=[1,2,3,4,5,6,0];
const dayName=d=>d?'T'+(d+1):'CN';
const daysLabel=p=>p.days.length===7?'Hằng ngày':week.filter(d=>p.days.includes(d)).map(dayName).join(', ');
const back=[['‹ Về lịch','dailyHome']];
const split=(list,n)=>Array.from({length:Math.ceil(list.length/n)},(_,i)=>list.slice(i*n,i*n+n));
const short=(s,n=80)=>s.length<=n?s:s.slice(0,n-1)+'…';
const names=(s,ids)=>ids.map(id=>s.targets.find(g=>g.id===id)?.name || 'Nơi đã thay đổi').join(', ');
const hourButton=plan=>{
  const count=slots.stockCount(plan.times.length,plan.stock);
  if (!plan.times.length || (!plan.stock?.hours && (!count || count===plan.times.length))) return [];
  return [[['🕘 Chọn giờ hàng tồn','dailyStockHours']]];
};
const dailyVersion=db=>{
  const {nextAt,last,used,inFlight,daily:plan,...settings}=db.inbox || {};
  return hash(JSON.stringify([db.calendar,settings,plan && {...plan,cursor:0,productCursor:0,lastProduct:null}]));
};

function quickHome(s,env,notice) {
  const p=s.daily, active=env.db.inbox?.enabled;
  const lines=['⚡ LỊCH NHANH · '+daysLabel(p)+' · Giờ Việt Nam',
    notice,active?'Lịch cũ vẫn chạy đến khi lưu.':'Bản nháp · Chưa bật tự đăng.',
    'Nơi chung · '+(short(names(s,p.common),240)||'Chạm tên để chọn')+(p.rotate?' · Luân phiên':''),
    ...p.times.filter(t=>p.routes[t]).slice(0,6).map(t=>t+' riêng · '+short(names(s,p.routes[t]),92)),
    'Chạm giờ để đổi hàng. Tùy chỉnh để sửa giờ, tỷ lệ hoặc nơi riêng.'];
  s.quickPlaces??=commonPlaces(s,env.db);
  const rows=s.quickPlaces.filter(id=>s.targets.some(g=>g.id===id)).map(id=>[[(p.common.includes(id)?'✅ ':'◻️ ')+
    short(names(s,[id]),44),'dailyQuickPlace',id]]);
  rows.push([['📍 Tất cả nơi đăng','dailyPick',''],['⚙️ Tùy chỉnh','dailyFull']]);
  const times=p.times.slice(0,6).map(t=>[t+' '+(rotation.slotLabel(p,t)||'Vòng chung'),
    rotation.stockSlot(p,t)?'dailyStock':'dailyItemPick',t]);
  rows.push(...split(times,2));
  if(p.times.length>6) rows.push([['Xem đủ '+p.times.length+' giờ','dailyFull']]);
  if(p.times.some(t=>!rotation.stockSlot(p,t))) rows.push([
    ['🎲 Ngẫu nhiên giờ thường','dailyItemAll','random'],['💡 Theo lịch sử giờ thường','dailyItemAll','smart']]);
  rows.push([[active?'👁 Xem lại thay đổi':'👁 Xem trước khi bật','dailyReview',true]],
    [...(active?[]:[['💾 Lưu, chưa bật','dailyReview',false]]),['Hủy','abort']]);
  return {text:lines.filter(Boolean).join('\n'),rows};
}
function home(s,env,notice='') {
  const p=s.daily;
  s.scope=null;
  s.ids.clear();
  s.wait=null;
  s.approval=null;
  s.stockHours=null;
  if (p.stock?.hours && p.times.length) {
    p.stock.hours=p.stock.hours.filter(t=>p.times.includes(t)).sort();
    if (p.stock.hours.length!==slots.stockCount(p.times.length,p.stock))
      notice='⚠️ Lịch vừa đổi. Bấm Chọn giờ hàng tồn để chọn đủ giờ hoặc Tự chia đều trước khi lưu.';
  }
  if (s.quickDaily) return quickHome(s,env,notice);
  const page=s.dailyPage=Math.max(0,Math.min(s.dailyPage||0,Math.ceil(p.times.length/6)-1));
  const times=p.times.slice(page*6,page*6+6);
  const active=env.db.inbox?.enabled;
  const lines=['🔁 LỊCH HẰNG NGÀY · Giờ Việt Nam',
    active?(env.db.paused?'Đang tạm dừng':'Đang bật · Lịch cũ chạy đến khi bạn lưu'):'Đang tắt · Chưa tự đăng',
    notice,'',daysLabel(p)+' · '+p.times.length+' khung giờ',
    'Sản phẩm · '+rotation.describe(p.productOrder)+(p.avoidRepeat?' · Không lặp hai lượt liền':''),
    ...(p.stock?[rotation.stockLabel(p)]:[]),
    policy(p),
    'Nơi chung · '+(p.common.length?short(names(s,p.common),250):'Chưa chọn') +
    (p.rotate?' · Luân phiên mỗi lượt 1 nơi':''),''];
  const rows=[];
  for (const t of times) {
    const ids=daily.recipients(p,t);
    const hint=p.routes[t]?'Riêng':p.rotate?'Luân phiên':'Chung';
    const product=rotation.slotLabel(p,t);
    lines.push(t+' · '+(product?product+' · ':'')+
      (p.routes[t]?short(names(s,ids),150):ids.length?hint:'Chưa chọn nơi'));
    rows.push([['🕒 '+t,'dailyTime',t],['📍 '+t+' · '+hint+' ('+ids.length+')','dailyPick',t]]);
  }
  lines.push('','Chạm giờ để đổi hoặc bỏ. Chạm 📍 để chọn riêng cho giờ đó.');
  if(p.times.length>6) rows.push([...(page?[['‹ Trước','dailyPage',page-1]]:[]),
    ...((page+1)*6<p.times.length?[['Sau ›','dailyPage',page+1]]:[])]);
  rows.push([['📍 Chọn nơi chung','dailyPick',''],['📆 Chọn thứ','dailyDays']],
    [['➕ Thêm giờ','dailyHours',''],['🕗 Mẫu 5 giờ','dailyPreset']],
    [['🔄 Xoay sản phẩm','dailyProducts'],['🌅 Chỉ 08:00','dailyMorning']],
    [['🛍 Sản phẩm theo giờ','dailyItemList']],
    [['📦 Ưu tiên hàng tồn'+(p.stock?.remaining?' · '+p.stock.remaining+' lượt':''),'dailyStock']],
    ...(p.stock && p.times.length>1?[[['⚖️ Đổi tỷ lệ · '+rotation.splitLabel(p.times,p.stock),'dailyStockItem',p.stock.product]]]:[]),
    ...hourButton(p),
    [[(p.reusePhotos?'✅ ':'◻️ ')+'Dùng lại ảnh cũ khi hết ảnh mới','dailyReuse']]);
  if (p.common.length>1) rows.push([[p.rotate?'Đổi sang gửi tất cả nơi chung':'Đổi sang luân phiên 1 nơi','dailyRotate']]);
  rows.push([[active?'👁 Xem lại thay đổi':'👁 Xem trước khi bật','dailyReview',true]]);
  if (!active) rows.push([['💾 Lưu, chưa bật','dailyReview',false]]);
  else rows.push([['⏹ Tắt lịch lặp','dailyOff']]);
  rows.push([['Thoát không lưu','abort']]);
  return {text:lines.join('\n'),rows};
}
function startDaily(s,env,quick=false) {
  s.daily=daily.draft(env.db);
  s.version=dailyVersion(env.db);
  s.quickDaily=quick;
  // The five-slot example is a draft only for a new schedule. Existing
  // calendars, destinations and photo preferences always open as saved.
  if (quick && !env.db.calendar && !env.db.inbox?.daily && !env.db.inbox?.enabled) {
    s.daily.stock={product:'door430',repeat:true,ratio:{count:2,total:5},hours:['08:00','19:00']};
    s.daily.slotProducts={'10:00':'group.sheet','13:00':'group.trim','15:00':'group.parts'};
  }
}
function productCounts(plan,env) {
  const {db}=env;
  const shelf=photoShelf(env.directory,env.now,db.inbox?.used||[],undefined,reserved(db),db.history,db.inbox);
  const counts=new Map();
  // Counts are a hint from names. Sending still verifies each actual image.
  for (const {name,used,booked,reusable,hidden,skipNext} of shelf.rows) {
    if (hidden || skipNext || booked || (used && !(plan.reusePhotos && reusable))) continue;
    const topic=filename(name);
    if (!topic || topic==='conflict') continue;
    for (const grouped of [true,false]) {
      const key=rotation.keyFor(topic,name,grouped);
      counts.set(key,(counts.get(key)||0)+1);
    }
  }
  return {counts,waiting:shelf.waiting,reusable:shelf.reusable};
}
function stockPage(s,env) {
  const {counts}=productCounts(s.daily,env);
  const items=Object.keys(catalog).map(id=>[rotation.label(id)+' · '+(counts.get(id)||0),'dailyStockItem',id]);
  const text=['📦 ƯU TIÊN HÀNG TỒN',rotation.stockLabel(s.daily)||'Đang xoay bình thường.',
    'Chọn một mặt hàng để đăng xen kẽ. Số cạnh tên là số ảnh ước tính từ tên file.',
    'Chọn tỷ lệ theo số giờ đăng. Ví dụ, 2 tồn / 3 khác là hai khung cho mặt hàng này và ba khung cho sản phẩm khác.',
    'Sau khi chọn tỷ lệ, bấm 🕘 Chọn giờ hàng tồn nếu muốn tự ấn định giờ.',
    'Thiếu ảnh hàng tồn thì dùng vòng thường. Thiếu ảnh sản phẩm khác thì bỏ qua khung đó.',
    'Không tự ghi giảm giá hoặc xả kho vào bài.'];
  return {text:text.join('\n\n'),rows:[
    ...(s.daily.stock && s.daily.times.length>1?[[['⚖️ Đổi tỷ lệ','dailyStockItem',s.daily.stock.product]]]:[]),
    ...hourButton(s.daily),
    ...(s.daily.stock?[[['Dừng ưu tiên','dailyStockStop']]]:[]),
    ...split(items,2),back,
  ]};
}
function stockDuration(product,plan,page=0) {
  const times=plan.times, total=times.length;
  const stock=plan.stock?.product===product?plan.stock:{product,repeat:true};
  const current=slots.stockCount(total,stock);
  const lines=['⚖️ TỶ LỆ · '+rotation.label(product),'',
    'Mỗi ngày · '+rotation.splitLabel(times,stock),
    ...times.slice(0,12).map(t=>t+' · '+rotation.slotLabel({stock,times,slotProducts:plan.slotProducts},t)),
    ...(total>12?['… và '+(total-12)+' khung nữa.']:[]),'',
    total>1?'Số đầu là bài hàng tồn, số sau là bài sản phẩm khác. Sau khi chọn tỷ lệ, bấm Chọn giờ hàng tồn hoặc giữ cách chia đều.':
      'Lịch chỉ có một giờ. Thêm giờ để chọn tỷ lệ.',
    stock.repeat?'Tỷ lệ lặp mỗi ngày đã chọn.':'Đổi tỷ lệ vẫn giữ '+stock.remaining+' lượt ưu tiên còn lại.'];
  const rows=[];
  if (total>1) {
    const counts=Array.from({length:total-1},(_,i)=>i+1);
    if (stock.repeat) counts.push(0);
    counts.push(total);
    const size=7;
    for (const count of counts.slice(page*size,(page+1)*size)) {
      const selected={product,ratio:{count,total},...(stock.repeat?{repeat:true}:{remaining:stock.remaining})};
      const prefix=count===0?'Tạm loại · ':count===total?'Chỉ hàng tồn · ':'Xen kẽ ';
      rows.push([[(current===count?'✅ ':'')+prefix+rotation.splitLabel(times,selected),'dailyStockSet',selected]]);
    }
    if (counts.length>size) rows.push([
      ...(page?[['‹ Tỷ lệ trước','dailyStockPage',{product,page:page-1}]]:[]),
      ...((page+1)*size<counts.length?[['Tỷ lệ sau ›','dailyStockPage',{product,page:page+1}]]:[])]);
  }
  if (!stock.repeat || total===1)
    rows.push([['🔁 Ưu tiên mỗi ngày','dailyStockSet',{product,repeat:true,...(current && stock.ratio?{ratio:stock.ratio}:{})}]]);
  if (current>0) {
    lines.push('Các nút “lượt” đặt tổng số lần ưu tiên rồi tự dừng. Mỗi khung tính một lượt dù đăng nhiều nhóm.');
    const items=[1,2,3,5,7,10,15,20,30].map(remaining=>[remaining+' lượt','dailyStockSet',
      {product,remaining,...(stock.ratio?{ratio:stock.ratio}:{})}]);
    rows.push(...split(items,3));
  }
  return {text:lines.join('\n'),rows:[...rows,[['‹ Chọn mặt hàng khác','dailyStock']],back]};
}
function chooseStockHours(s,env,op,value) {
  const plan=s.daily, {times,stock}=plan;
  const count=slots.stockCount(times.length,stock);
  if (op==='dailyStockHours') {
    // The default spread is only a suggestion. Start empty on first manual edit.
    s.stockHours={selected:new Set(stock.hours || []),page:0};
  }
  const {selected}=s.stockHours;
  let notice='';
  if (op==='dailyStockHoursAuto') {
    delete stock.hours;
    return home(s,env,'Đã chọn tự chia đều trong bản nháp. Xem lại giờ rồi lưu.');
  }
  if (op==='dailyStockHoursClear') selected.clear();
  if (op==='dailyStockHoursPage') s.stockHours.page=value;
  if (op==='dailyStockHoursToggle') {
    if (selected.has(value)) selected.delete(value);
    else if (selected.size<count) selected.add(value);
    else notice='Đã đủ giờ. Chạm một giờ đã tích để bỏ trước khi chọn giờ khác.';
  }
  if (op==='dailyStockHoursUse') {
    plan.stock=rotation.stockOrder({...stock,hours:[...selected]},times);
    return home(s,env,'Đã chọn giờ trong bản nháp. Xem lại rồi lưu để áp dụng.');
  }
  const size=12, page=s.stockHours.page;
  const shown=times.slice(page*size,(page+1)*size);
  const buttons=shown.map(t=>[(selected.has(t)?'✅ ':'◻️ ')+t,'dailyStockHoursToggle',t]);
  const lines=['🕘 GIỜ HÀNG TỒN · '+rotation.label(stock.product),
    'Chọn đúng '+count+' trong '+times.length+' khung theo giờ Việt Nam. Các giờ còn lại dành cho sản phẩm khác.',
    'Đã chọn '+selected.size+'/'+count+' · '+(short([...selected].sort().join(', '),480)||'Chưa chọn giờ'),
    notice || 'Chạm giờ để chọn hoặc bỏ. Giữ nguyên nơi đăng và tỷ lệ.'];
  const rows=split(buttons,3);
  if (times.length>size) rows.push([
    ...(page?[['‹ Trước','dailyStockHoursPage',page-1]]:[]),
    ...((page+1)*size<times.length?[['Sau ›','dailyStockHoursPage',page+1]]:[])]);
  if (selected.size===count && count) rows.push([['✅ Dùng '+count+' giờ này','dailyStockHoursUse']]);
  rows.push([['Chọn lại từ đầu','dailyStockHoursClear'],['Tự chia đều','dailyStockHoursAuto']],
    [['‹ Quay lại không đổi','dailyHome']]);
  return {text:lines.join('\n\n'),rows};
}
function productPage(s,env,op,value) {
  if (op==='dailyProducts') {
    s.selection={
      order:[...s.daily.productOrder],
      avoidRepeat:s.daily.avoidRepeat,
      grouped:rotation.byGroup(s.daily.productOrder),
      ...productCounts(s.daily,env),
    };
  }
  const draft=s.selection;
  if (op==='dailyProductsMode') {
    draft.grouped=!draft.grouped;
    draft.order=[];
  }
  const keys=Object.keys(draft.grouped?rotation.groups:catalog);
  if (op==='dailyProductsAll') draft.order=keys.slice();
  if (op==='dailyProductsClear') draft.order=[];
  if (op==='dailyProductsRepeat') draft.avoidRepeat=!draft.avoidRepeat;
  if (op==='dailyProductsToggle') draft.order=draft.order.includes(value)?
    draft.order.filter(k=>k!==value):[...draft.order,value];
  const { order, grouped, counts, waiting }=draft;
  const buttons=keys.map(k=>{
    const i=order.indexOf(k);
    return [(i<0?'◻️ ':i+1+'. ')+rotation.label(k)+' · '+(counts.get(k)||0),'dailyProductsToggle',k];
  });
  const text=['🔄 XOAY SẢN PHẨM · '+(grouped?'Theo nhóm hàng':'Từng loại riêng'),
    'Chạm theo thứ tự muốn đăng. Chạm lại để bỏ. Đổi chế độ sẽ xóa lựa chọn đang sửa.',
    grouped?'Cửa gồm cả 304 và 430. Panel gồm cả EPS.':'Chọn đúng loại. Ví dụ, cửa chưa rõ mác sẽ không dùng cho lượt 304.',
    '',order.length?order.map(rotation.label).join(' → '):'Chưa chọn mặt hàng.',
    policy(s.daily),
    ...(order.length>1?[draft.avoidRepeat?'Nếu chỉ còn ảnh của mặt hàng vừa đăng, bot sẽ chờ đến khung sau.':
      'Nếu chỉ còn một mặt hàng, bot có thể đăng liên tiếp mặt hàng đó.']:[]),
    '', 'Có '+waiting+' ảnh chờ'+(s.daily.reusePhotos?' · '+draft.reusable+' ảnh cũ có thể xoay':'')+'.',
    waiting || (draft.reusable && s.daily.reusePhotos)?'Số trên nút ước tính theo tên ảnh.':'Vào 📷 Gửi ảnh để thêm hàng.'];
  return {text:text.join('\n'),rows:[
    [[grouped?'Chọn từng loại ›':'Chọn theo nhóm hàng ›','dailyProductsMode']],
    ...split(buttons,2),
    [['Chọn tất cả','dailyProductsAll'],['Bỏ chọn hết','dailyProductsClear']],
    ...(order.length>1?[[[(draft.avoidRepeat?'✅ ':'◻️ ')+'Không lặp hai lượt liền','dailyProductsRepeat']]]:[]),
    ...(order.length?[[['✅ Dùng thứ tự này','dailyUseProducts']]]:[]),
    [['Tắt xoay · Theo thứ tự ảnh đến','dailyFifo']],
    [['‹ Quay lại không đổi','dailyHome']],
  ]};
}
function selectDays(s) {
  const buttons=week.map(d=>[(s.daily.days.includes(d)?'✅ ':'◻️ ')+dayName(d),'dailyDay',d]);
  return {text:'📆 NGÀY ĐĂNG\nChọn các thứ trong tuần. Giờ tính theo Việt Nam.',
    rows:[...split(buttons,4),[['Cả tuần','dailyWeek',7],['T2 đến T6','dailyWeek',5]],back]};
}
function clock(s, hour) {
  const mins=hour!==undefined;
  const choices=Array.from({length:mins?60:24},(_,n)=>mins?
    [digits(n),'dailySet',hour+':'+digits(n)]:[digits(n)+' giờ','dailyMinutes',digits(n)]);
  return {text:(s.edit?'Đổi '+s.edit:'Thêm giờ')+' · '+(mins?'Chọn phút cho '+hour+' giờ':'Chọn giờ')+' · Giờ Việt Nam',
    rows:[...split(choices,mins?6:4),...(mins?[[['‹ Đổi giờ','dailyHours',s.edit]]]:[]),back]};
}
function commitData(s,env,enabled) {
  const db=env.db;
  if (s.version!==dailyVersion(db) || env.directory!==s.directory)
    fail('Cài đặt đã đổi. Mở lại Lịch hằng ngày.');
  const all=new Set([...s.daily.common,...daily.selectedIds(s.daily)]);
  validatePlaces({...s,ids:all},db);
  const additions=candidates(s,db).filter(g=>all.has(g.id) && !db.groups.some(x=>x.id===g.id));
  const groups=db.groups.concat(additions);
  const plan=daily.build(s.daily,groups,s.profile,enabled,db.inbox?.daily);
  return {plan,groups,profile:s.profile,path:s.directory,enabled};
}
function review(s,env,inbox,enabled) {
  const {plan:p}=commitData(s,env,enabled);
  const count=p.times.reduce((n,t)=>n+(!p.routes[t]&&p.rotate?1:daily.recipients(p,t).length),0);
  const opts=inbox.view();
  const shelf=productCounts(p,env);
  const next=slots.next(p,env.db.jobs,env.now)[0];
  const lines=[enabled?'🔁 XÁC NHẬN TỰ ĐĂNG':'💾 LƯU LỊCH CHƯA BẬT',daysLabel(p)+' · Giờ Việt Nam',
    rotation.summary(p)||'Sản phẩm · Theo thứ tự ảnh đến',
    'Nơi chung · '+(p.common.length?names(s,p.common):'Không chọn')+(p.rotate?' · Luân phiên 1 nơi mỗi lượt':''),
    ...p.times.map(t=>t+(p.stock || p.slotProducts?.[t]?' · '+rotation.slotLabel(p,t):'')+' → '+
      (p.routes[t]?names(s,p.routes[t]):p.common.length?'Theo nơi chung':'Chưa chọn')),
    '',p.times.length+' lượt/ngày · Tối đa '+count+' bài/ngày đăng',
    policy(p),
    ...(p.times.some(t=>p.slotProducts?.[t] && !dynamic(p.slotProducts[t]) && !rotation.stockSlot(p,t))
      ? [itemPolicy(p),'Chỉ đổi sản phẩm cho lượt đó. Giữ nguyên nơi đăng và các giờ hàng tồn.'] : []),
    ...(p.stock?[rotation.stockPolicy(p),
      ...(p.stock.hours?['Giữ giờ hàng tồn đã chọn. Bài hẹn riêng trùng giờ không làm dời hàng tồn sang giờ khác.']:
        p.stock.ratio?['Thay đổi áp dụng cho các giờ chưa chạy. Đổi số khung sẽ tính lại số bài theo tỷ lệ đã chọn.']:[]),
      ...(p.avoidRepeat?['Chống lặp đang bật. Nếu hai khung liền nhau trùng sản phẩm, số bài thực tế có thể ít hơn.']:[]),
      ...(slots.stockCount(p.times.length,p.stock) && !shelf.counts.get(p.stock.product)?
        ['⚠️ Chưa thấy ảnh phù hợp theo tên file. Kiểm tra Ảnh chờ.']:[])]:[]),
    'Ảnh mới · '+shelf.waiting+(p.reusePhotos?' · Ảnh cũ có thể xoay · '+shelf.reusable:'')+' · Zalo '+opts.contact,
    'Chọn ảnh đúng mặt hàng, chèn logo và viết bài. Lịch hẹn riêng trùng phút được ưu tiên.'];
  if (p.reusePhotos && !p.stock && shelf.reusable+shelf.waiting===1)
    lines.push(p.avoidRepeat?'Chỉ có 1 ảnh. Chống lặp sẽ chờ mặt hàng khác sau lượt đầu.':
      'Chỉ có 1 ảnh. Khi hết ảnh mới, các lượt sau có thể dùng lại chính ảnh đó.');
  if (p.targets.some(g=>g.id.startsWith('profile:'))) lines.push('Trang cá nhân dùng đối tượng xem hiện có trên Facebook.');
  if (enabled) lines.push(env.db.paused?'Giữ tạm dừng cho đến khi bạn tiếp tục lịch.':
    'Lượt kế tiếp · '+slots.label(next),'Khi bật, máy sẽ tự đăng mỗi ngày đã chọn, không hỏi lại.');
  if (lines.join('\n').length>3900) fail('Danh sách quá dài để xem lại trong một tin. Hãy chọn ít nơi hơn.');
  s.approval={enabled,signature:hash(JSON.stringify(p.targets))};
  return {text:lines.join('\n'),rows:[[[enabled?(env.db.inbox?.enabled?'✅ Lưu thay đổi':'✅ Bật tự đăng'):'💾 Xác nhận lưu, chưa bật','dailySave']],back,[['Hủy','abort']]]};
}
function dailyPage(s,env,inbox,op,value) {
  const p=s.daily;
  if (op==='dailyFull') s.quickDaily=false;
  if (op==='dailyQuickPlace') {
    p.common=p.common.includes(value)?p.common.filter(id=>id!==value):[...p.common,value];
    if (p.common.length<2) p.rotate=false;
  }
  if (op.startsWith('dailyItem')) {
    const page=itemPage(s,env,op,value,productCounts);
    return s.quickDaily && ['dailyItemSet','dailyItemList','dailyItemAll'].includes(op)?home(s,env):page;
  }
  if (op==='dailyReuse') p.reusePhotos=!p.reusePhotos;
  if (op==='dailyStock') return stockPage(s,env);
  if (op.startsWith('dailyStockHours')) return chooseStockHours(s,env,op,value);
  if (op==='dailyStockItem') return p.times.length?stockDuration(value,p):home(s,env,'Chọn ít nhất một giờ trước.');
  if (op==='dailyStockPage') return stockDuration(value.product,p,value.page);
  if (op==='dailyStockSet') {
    const previous=p.stock;
    p.stock=rotation.stockOrder(value,p.times);
    const count=slots.stockCount(p.times.length,p.stock);
    if (previous?.hours?.length===count && previous.product===p.stock.product && count)
      p.stock.hours=previous.hours.slice();
    if (count && count<p.times.length && !p.stock.hours)
      return home(s,env,'Đang chia đều. Bấm 🕘 Chọn giờ hàng tồn để tự chọn '+count+' giờ.');
  }
  if (op==='dailyStockStop') delete p.stock;
  if (op.startsWith('dailyProducts')) return productPage(s,env,op,value);
  if (op==='dailyUseProducts') {
    p.productOrder=s.selection.order.slice();
    p.avoidRepeat=p.productOrder.length>1 && s.selection.avoidRepeat;
  }
  if (op==='dailyFifo') { p.productOrder=[]; p.avoidRepeat=false; }
  if (op==='dailyPage') s.dailyPage=value;
  if (op==='dailyPick') {
    s.scope=value;
    s.ids=new Set(value?daily.recipients(p,value):p.common);
    s.filter={};
    return placesPage(s,env.db);
  }
  if (op==='dailyClear') {
    s.ids.clear();
    s.filter={};
    return placesPage(s,env.db);
  }
  if (op==='dailyUse') {
    if (s.scope) p.routes[s.scope]=[...s.ids];
    else { p.common=[...s.ids]; if (p.common.length<2) p.rotate=false; }
  }
  if (op==='dailyInherit') delete p.routes[s.scope];
  if (op==='dailyRotate') p.rotate=!p.rotate;
  if (op==='dailyDays') return selectDays(s);
  if (op==='dailyDay') {
    p.days=p.days.includes(value)?p.days.filter(d=>d!==value):[...p.days,value];
    return selectDays(s);
  }
  if (op==='dailyWeek') p.days=week.slice(0,value);
  if (op==='dailyPreset' || op==='dailyMorning') {
    const preset=slots.daily();
    p.days=preset.days;
    p.times=op==='dailyMorning'?['08:00']:preset.times;
    p.routes=Object.fromEntries(Object.entries(p.routes).filter(([t])=>p.times.includes(t)));
    p.slotProducts=Object.fromEntries(Object.entries(p.slotProducts).filter(([t])=>p.times.includes(t)));
    s.dailyPage=0;
  }
  if (op==='dailyTime') return {text:'🕒 '+value+' · '+(names(s,daily.recipients(p,value))||'Chưa chọn nơi'),
    rows:[[['Đổi giờ','dailyHours',value],['Chọn nơi riêng','dailyPick',value]],
      [['🛍 Chọn sản phẩm giờ này','dailyItemPick',value]],
      [['Bỏ giờ này','dailyRemove',value]],back]};
  if (op==='dailyRemove') {
    p.times=p.times.filter(t=>t!==value);
    delete p.routes[value];
    delete p.slotProducts[value];
  }
  if (op==='dailyHours') {s.edit=value;return clock(s);}
  if (op==='dailyMinutes') return clock(s,value);
  if (op==='dailySet') {
    if (p.times.includes(value)) return home(s,env,'Đã có '+value+'. Giữ nguyên lịch.');
    if (s.edit) {
      p.times=p.times.filter(t=>t!==s.edit);
      if (p.stock?.hours) p.stock.hours=p.stock.hours.map(t=>t===s.edit?value:t);
      if (p.slotProducts[s.edit]) p.slotProducts[value]=p.slotProducts[s.edit];
      delete p.slotProducts[s.edit];
      if (p.routes[s.edit]) p.routes[value]=p.routes[s.edit];
      delete p.routes[s.edit];
    }
    p.times.push(value);
    p.times.sort();
    s.dailyPage=Math.floor(p.times.indexOf(value)/6);
  }
  if (op==='dailyReview') {
    try {return review(s,env,inbox,value);}
    catch(error) {if (error.code) throw error;return home(s,env,'⚠️ '+error.message);}
  }
  if (op==='dailyOff') {
    s.approval={off:true};
    return {text:'Tắt lịch đăng lặp lại? Giữ các lịch hẹn riêng, ảnh và cấu hình đã lưu.',
      rows:[[['Xác nhận tắt lịch lặp','dailySave']],back]};
  }
  return home(s,env);
}
function saveDaily(s,env,inbox) {
  const approval=s.approval;
  if (!approval || s.version!==dailyVersion(env.db)) fail('Lịch đã đổi, vui lòng mở lại.');
  if (approval.off) {
    inbox.configure({enabled:false});
    return '⏹ Đã tắt lịch lặp. Các bài hẹn riêng giữ nguyên.';
  }
  const data=commitData(s,env,approval.enabled);
  if (hash(JSON.stringify(data.plan.targets))!==approval.signature) fail('Nơi đăng đã thay đổi, vui lòng chọn lại.');
  inbox.configureDaily({...data,confirm:true});
  const p=data.plan;
  return (data.enabled?(env.db.paused?'⏸ Đã lưu, lịch vẫn tạm dừng.':'✅ Đã bật lịch tự đăng.'):'💾 Đã lưu, chưa bật đăng.')+
    '\n'+daysLabel(p)+' · '+p.times.join(', ')+' · Giờ Việt Nam'+
    (p.productOrder||p.stock?'\n'+rotation.summary(p):'')+
    (p.slotProducts?'\n'+short(p.times.map(t=>t+' · '+(rotation.slotLabel(p,t)||'Theo vòng chung')).join('\n'),1200):'')+
    '\n'+policy(p)+
    (data.enabled&&!env.db.paused?'\nLượt tới · '+slots.label(slots.next(p,env.db.jobs,env.now)[0]):'')+
    '\nVào Lịch đăng → Lịch hằng ngày để chỉnh sửa.';
}
module.exports={startDaily,dailyPage,saveDaily};
