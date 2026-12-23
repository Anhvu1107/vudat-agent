'use strict';
const {fold,kind} = require('./joined-groups.cjs');
const {availableGroups, directoryOf, favoritesOf} = require('./group-directory.cjs');
const {snapshot,reserved} = require('./telegram-job.cjs');
const {parseGroups,fail,removeGroup} = require('./store.cjs');
const {photoShelf} = require('./inbox.cjs');
const slots = require('../ui/slots.js');
const { personalDestination } = require('./profile.cjs');

const categories = ['Kho lạnh và vật tư','Thiết bị và thi công','Khách dùng kho lạnh'];
const zones = [
  ['TP.HCM · Sài Gòn', /\b(hcm|tphcm|tp hcm|sai gon|saigon|ho chi minh|hochiminh)\b/],
  ['Miền Nam', /\b(hcm|tphcm|sai gon|saigon|ho chi minh|mien nam|mien tay|dong nam bo|dbscl|binh duong|dong nai|tay ninh|long an|vung tau|can tho|ca mau|ben tre|an giang|dong thap|vinh long|kien giang|tien giang|soc trang|tra vinh|bac lieu|hau giang|binh phuoc)\b/],
  ['Miền Trung · Tây Nguyên', /\b(mien trung|tay nguyen|da nang|quang nam|quang ngai|quang tri|quang binh|hue|nha trang|khanh hoa|nghe an|ha tinh|thanh hoa|binh dinh|phu yen|dak lak|lam dong|da lat|binh thuan|ninh thuan|gia lai|kon tum|dak nong)\b/],
  ['Miền Bắc', /\b(mien bac|ha noi|hanoi|hai phong|quang ninh|bac ninh|bac giang|hung yen|thai binh|nam dinh|hai duong|thai nguyen|son la|ninh binh|phu tho|lao cai|vinh phuc)\b/],
  ['Toàn quốc', /\b(toan quoc|ca nuoc|viet nam|vietnam)\b/],
];
const clean = s => String(s||'').replace(/[\p{C}\s]+/gu,' ').trim();
const size=5;
const back = s => [['‹ Danh sách','places',s.page]];
function candidates(s,db) {
  const groups=availableGroups(db);
  if (s.daily && db.profile && !groups.some(g=>g.kind==='profile')) groups.push(personalDestination(db.profile));
  return groups;
}
function loadPlaces(s,db) {
  s.base=snapshot(db.groups);
  const groups=candidates(s,db);
  // Keep the saved order. Surface direct cold-room matches before indirect leads.
  const extra=groups.slice(s.base.length).sort((a,b)=>
    categories.indexOf(kind(a.name))-categories.indexOf(kind(b.name)) || a.name.localeCompare(b.name,'vi'));
  s.targets=s.base.concat(snapshot(extra));
  if (s.daily) s.targets.sort((a,b)=>Number(b.id.startsWith('profile:'))-Number(a.id.startsWith('profile:')));
  const valid=new Set(s.targets.map(g=>g.id));
  for (const id of s.ids) if (!valid.has(id)) s.ids.delete(id);
}
function validatePlaces(s,db) {
  if (s.profile!==db.profile || JSON.stringify(snapshot(db.groups))!==JSON.stringify(s.base))
    fail('Tài khoản hoặc nơi đăng đã thay đổi. Hãy chọn lại.');
  const current=new Map(candidates(s,db).map(g=>[g.id,g]));
  for (const g of s.targets) if(s.ids.has(g.id)) {
    const x=current.get(g.id);
    if (!x || x.name!==g.name || x.url!==g.url) fail('Danh sách nhóm đã đổi. Chọn lại nơi đăng nhé.');
  }
}
function pageNav(page,total,op) {
  const nav=[];
  if (page) nav.push(['‹ Trước',op,page-1]);
  if ((page+1)*size<total) nav.push(['Sau ›',op,page+1]);
  return nav.length ? [nav] : [];
}
function matches(g,f,stars,s) {
  const name=fold(g.name);
  if (f.category && kind(g.name)!==f.category) return false;
  if (f.zone!=null && !zones[f.zone][1].test(name)) return false;
  if (f.query && !fold(f.query).split(' ').every(w=>name.includes(w))) return false;
  if (f.set==='star' && !stars.has(g.id)) return false;
  if (f.set==='selected' && !s.ids.has(g.id)) return false;
  if (f.set==='saved' && !s.base.some(x=>x.id===g.id)) return false;
  return true;
}
function placesPage(s,db,page=0,notice='') {
  const f=s.filter ||= {}, stars=new Set(favoritesOf(db)), cache=directoryOf(db);
  const list=s.targets.map((g,i)=>({g,i})).filter(({g})=>matches(g,f,stars,s));
  page=s.page=Math.max(0,Math.min(page,Math.ceil(list.length/size)-1));
  const filter=[f.category,zones[f.zone]?.[0],f.query,({star:'Yêu thích',selected:'Đã chọn',saved:'Đã lưu'})[f.set]].filter(Boolean);
  const lines=[s.manage?'📍 NHÓM FACEBOOK':'1/3 · CHỌN NƠI ĐĂNG', ...(notice?[notice]:[])];
  if (s.daily) lines[0]='📍 ' + (s.scope ? 'NƠI ĐĂNG RIÊNG · '+s.scope : 'NƠI ĐĂNG CHUNG');
  else if (!s.manage) lines.push(clean(s.name).slice(0,150)+(s.file.used?' · Ảnh đã dùng, sẽ tạo bài mới.':''));
  if (s.manage && cache) lines.push('Facebook · '+cache.groups.length+' nhóm liên quan · '+slots.label(cache.at)+
    (cache.partial?' · Chưa tải đủ nhóm':''));
  else if (s.manage) lines.push('Chưa đồng bộ Facebook. Bấm Cập nhật nhóm.');
  lines.push((filter.join(' · ')||'Tất cả')+' · '+list.length+' nơi · Trang '+(page+1)+'/'+Math.max(1,Math.ceil(list.length/size)),
    'Đã chọn '+s.ids.size+' nơi. '+(!s.manage && !s.daily && !s.ids.size?
      'Chạm ⚡ để xem bài hẹn 5 phút hoặc tích nhiều nơi.':'Bấm tên để tích hoặc bỏ chọn.'));
  const rows=[];
  if(!list.length) lines.push('Không có kết quả. Đổi bộ lọc hoặc cập nhật nhóm.');
  for(const {g,i} of list.slice(page*size,page*size+size)) {
    const label=clean(g.name),star=stars.has(g.id)?'⭐ ':'';
    const quick=!s.manage && !s.daily && !s.ids.size;
    const number=(rows.length+1)+'. ';
    const row=[[(s.ids.has(g.id)?'✅ ':'◻️ ')+(quick?number:'')+star+label.slice(0,49),'toggle',i]];
    if(s.manage && !g.id.startsWith('profile:')) row.push(['⋯','detail',i]);
    if (quick) row.push(['⚡ 5 phút','fastPlace',i]);
    rows.push(row);
    if(quick) lines.push(number+star+label.slice(0,130));
    else if(s.manage || s.ids.has(g.id)) lines.push(star+label.slice(0,130)+' · '+g.url);
  }
  rows.push(...pageNav(page,list.length,'places'));
  if (s.daily) {
    if (s.ids.size) rows.push([['✅ Dùng ' + s.ids.size + ' nơi','dailyUse'],['Bỏ chọn hết','dailyClear']]);
    if (s.scope) rows.push([['Dùng nơi chung','dailyInherit']]);
  } else if (s.ids.size) rows.push([[s.manage?'🖼 Chọn ảnh để hẹn ('+s.ids.size+')':'Tiếp · Chọn giờ ('+s.ids.size+')',s.manage?'shelf':'when',0]]);
  if(!s.manage && !s.daily && s.ids.size) rows.unshift([['⚡ Hẹn 5 phút','fastTime',5],['Hẹn 15 phút','fastTime',15]]);
  rows.push([['❄️ Lĩnh vực','categories'],['📍 Khu vực','zones'],['🔎 Tìm','search']],
    [['⭐ Yêu thích','set','star'],['Đã lưu','set','saved'],['Đã chọn','set','selected']]);
  if(filter.length) rows.push([['✕ Xóa bộ lọc','clear']]);
  if (s.daily) rows.push([['↻ Cập nhật nhóm','sync'],['‹ Về lịch','dailyHome']]);
  else rows.push([['↻ Cập nhật nhóm','sync'],s.manage?['➕ Thêm link','addlink']:['Đổi ảnh','photos']],
    [[s.manage?'Đóng danh sách':'Bỏ soạn','abort']]);
  if(s.manage) lines.push('\nBấm ⋯ để lưu, đánh dấu yêu thích hoặc bỏ nhóm đã lưu.');
  return {text:lines.join('\n'),rows};
}
function shelfPage(s,env,page) {
  const shelf=photoShelf(env.directory,env.now,env.db.inbox?.used||[],undefined,reserved(env.db));
  const files=shelf.rows.filter(x=>!x.booked);
  const rows=files.slice(page*size,page*size+size).map(x=>[
    [(x.used?'♻️ ':'🖼 ')+(x.dispatch?'🚚 ':'')+clean(x.name.replace(/-(?:Xuat-hang-|Anh-thuong-)?tg-[a-p]{24}/g,'')).slice(0,52),'pickfile',x.ref]]);
  return {text:'🖼 CHỌN ẢNH · '+s.ids.size+' nơi\n'+(files.length?'Chọn một ảnh. ♻️ là ảnh đã dùng.':'Chưa có ảnh trống. Mở Gửi ảnh để thêm ảnh mới.'),
    rows:[...rows,...pageNav(page,files.length,'shelf'),back(s)]};
}
function detailPage(s,db,i) {
  const g=s.targets[i], star=favoritesOf(db).includes(g.id),saved=s.base.some(x=>x.id===g.id);
  return {text:clean(g.name)+'\n'+g.url+'\n'+(kind(g.name)||'Nhóm đã lưu')+
    '\nBỏ nhóm đã lưu chỉ thay đổi danh sách trên máy. Bạn vẫn là thành viên Facebook.',
    rows:[[[star?'Bỏ yêu thích':'⭐ Thêm yêu thích','star',i]],
      [[saved?'🗑 Bỏ khỏi nhóm đã lưu':'💾 Lưu nhóm',saved?'askremove':'saveplace',i]],back(s)]};
}
function filterPage(s,op) {
  const region=op==='zones';
  return {text:region?'📍 KHU VỰC\nLọc theo địa danh trong tên nhóm.':'❄️ LĨNH VỰC\nGợi ý theo tên nhóm, chưa xác minh nội quy.',
    rows:[...(region?zones.map(x=>x[0]):categories).map((title,i)=>[[title,region?'zone':'category',i]]),
      [['Tất cả','clear']],back(s)]};
}
function placeAction(s,op,value,env,store,refresh) {
  const {db}=env;
  const list=(notice='')=>placesPage(s,db,s.page,notice);
  s.wait=null;
  if (op==='places') return placesPage(s,db,value);
  if (op==='toggle') {
    const id=s.targets[value].id;
    if(s.ids.has(id)) s.ids.delete(id); else s.ids.add(id);
    return list();
  }
  if (op==='categories'||op==='zones') return filterPage(s,op);
  if (op==='zone'||op==='category'||op==='set'||op==='clear') {
    if (op==='clear') s.filter={};
    else if (op==='set') s.filter={set:value};
    else s.filter[op]=op==='category'?categories[value]:value;
    return placesPage(s,db);
  }
  if (op==='search'||op==='addlink') {
    s.wait={op,until:env.now+120000};
    return {text:op==='search'?'🔎 Gửi tên nhóm hoặc từ khóa trong 2 phút, ví dụ “Sài Gòn”. Có thể gõ không dấu.':
      'Gửi một link trang chính của nhóm trong 2 phút. Có thể ghi Tên nhóm | link. Bước sau mới lưu.',rows:[back(s)]};
  }
  if (!s.manage) fail('Mở Nơi đăng để quản lý nhóm.');
  if (op==='shelf') return shelfPage(s,env,value);
  const g=s.targets[value];
  if (op==='detail') return detailPage(s,db,value);
  if (op==='askremove') return {text:'Bỏ “'+clean(g.name)+'” khỏi danh sách đã lưu?',rows:[[['Xác nhận bỏ','removeplace',value]],back(s)]};
  if (op==='star') {
    const ids=new Set(favoritesOf(db));
    if(ids.has(g.id)) ids.delete(g.id); else ids.add(g.id);
    db.groupFavorites={profile:s.profile,ids:[...ids]};
    store.save();
    return list('Đã cập nhật mục yêu thích.');
  }
  if (op==='removeplace') removeGroup(db,g.id);
  else if (op==='saveplace'||op==='savelink') {
    const target=op==='savelink'?s.link:g;
    if(!db.groups.some(x=>x.id===target.id)) db.groups.push(target);
    s.link=null;
  } else fail('Mở lại danh sách nhóm.');
  store.save();
  refresh();
  loadPlaces(s,db);
  return list(op==='removeplace'?'Đã bỏ khỏi nhóm đã lưu.':'Đã lưu nhóm.');
}
function placeText(s,text,db) {
  const {op}=s.wait;
  s.wait=null;
  if(op==='search') {
    const query=clean(text).slice(0,80);
    if(!fold(query)) return placesPage(s,db,0,'Hãy tìm bằng chữ hoặc số.');
    s.filter.query=query;
    return placesPage(s,db);
  }
  try {
    if(!s.manage || text.length>400 || /[\r\n]/.test(text.trim())) fail('link');
    const groups=parseGroups(text);
    if(groups.length!==1) fail('link');
    s.link=groups[0];
    const known=s.targets.find(g=>g.id===s.link.id);
    if (known) s.link=known;
    else if (s.link.name===s.link.id)
      return placesPage(s,db,s.page,'Nhóm chưa được đồng bộ. Hãy cập nhật nhóm hoặc thêm lại theo mẫu Tên chính xác trên Facebook | link.');
    return {text:'Lưu nhóm này?\n'+clean(s.link.name)+'\n'+s.link.url,rows:[[['💾 Xác nhận lưu nhóm','savelink']],back(s)]};
  } catch {return placesPage(s,db,s.page,'Link chưa đúng. Hãy gửi link trang chính của một nhóm Facebook.');}
}
module.exports={loadPlaces,validatePlaces,placesPage,placeAction,placeText,candidates};
