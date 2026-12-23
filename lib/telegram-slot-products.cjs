'use strict';
const { catalog }=require('../ui/sales.js');
const rotation=require('./rotation.cjs');
const { compatible }=require('./slot-products.cjs');

const size=8;
const pairs=items=>Array.from({length:Math.ceil(items.length/2)},(_,i)=>items.slice(i*2,i*2+2));
const back=[['‹ Sản phẩm theo giờ','dailyItemList']];
const regular=(plan,time)=>!rotation.stockSlot(plan,time);
const description=(plan,time)=>rotation.slotLabel(plan,time)||'Theo vòng chung';
const itemPolicy=plan=>plan.reusePhotos
  ? '🏷 Giờ chọn sản phẩm · Ảnh mới đúng loại → ảnh cũ cùng loại với bài mới → chọn mặt hàng khác theo lịch sử.'
  : '🏷 Giờ chọn sản phẩm · Chỉ dùng ảnh mới. Thiếu ảnh đúng loại sẽ chọn mặt hàng khác theo lịch sử. Bật Dùng lại ảnh cũ để ưu tiên đúng loại trước.';

function overview(s,notice='') {
  const plan=s.daily;
  const page=s.itemPage=Math.max(0,Math.min(s.itemPage||0,Math.ceil(plan.times.length/size)-1));
  const times=plan.times.slice(page*size,(page+1)*size);
  const text=['🛍 SẢN PHẨM THEO GIỜ · Giờ Việt Nam',notice,
    'Chạm từng giờ để chọn mặt hàng hoặc cách chọn ảnh.',
    itemPolicy(plan),
    '🎲 Ngẫu nhiên · Bốc một loại có ảnh phù hợp cho khung đó.',
    '💡 Tự chọn theo lịch sử · Ưu tiên loại chưa đăng, rồi đến loại lâu nhất chưa đăng.',
    'Bot chọn hàng thay thế, ngẫu nhiên và theo lịch sử từ danh sách Xoay sản phẩm. Nếu chưa chọn danh sách, bot xét các nhóm hàng có ảnh.',
    plan.stock?'📦 Giờ hàng tồn được giữ riêng. Ưu tiên hàng tồn đang áp dụng trước lựa chọn từng giờ.':'',
    'Chỉ cập nhật lịch sau khi bạn lưu.'].filter(Boolean);
  const rows=times.map(t=>[[t+' · '+description(plan,t),'dailyItemPick',t]]);
  if (plan.times.length>size) rows.push([
    ...(page?[['‹ Trước','dailyItemPage',page-1]]:[]),
    ...((page+1)*size<plan.times.length?[['Sau ›','dailyItemPage',page+1]]:[])]);
  if (plan.times.some(t=>regular(plan,t))) rows.push(
    [['🎲 Ngẫu nhiên mọi giờ thường','dailyItemAll','random']],
    [['💡 Tự chọn mọi giờ thường','dailyItemAll','smart']],
    [['🔄 Theo vòng chung mọi giờ thường','dailyItemAll','']]);
  rows.push([['‹ Về lịch','dailyHome']]);
  return {text:text.join('\n\n'),rows};
}

function choose(s,time,detail,counts) {
  const p=s.daily, selected=p.slotProducts[time];
  if (!regular(p,time)) return overview(s,'📦 '+time+' đang dành cho hàng tồn. Về lịch để chỉnh trong Ưu tiên hàng tồn.');
  const button=(text,key)=>[(selected===key || (!selected && !key)?'✅ ':'')+text,'dailyItemSet',{time,key}];
  const options=Object.keys(detail?catalog:rotation.groups).filter(id=>compatible(p,id))
    .map(id=>button(rotation.label(id)+' · '+(counts.get(id)||0),id));
  const text=['🛍 '+time+' · '+description(p,time),
    itemPolicy(p),
    'Số cạnh tên ước tính từ tên ảnh. Bạn có thể ưu tiên mặt hàng ngoài vòng chung cho giờ này.',
    detail?'Bài viết luôn theo ảnh thực tế. Ảnh cửa chưa rõ mác sẽ không được ghi là 304 hoặc 430.':
      'Panel gồm cả EPS. Nẹp gồm nẹp U, nẹp V và thanh la. Phụ kiện gồm bản lề, tay khóa, gioăng và phụ kiện cửa trượt.'];
  return {text:text.join('\n\n'),rows:[
    [button('🎲 Ngẫu nhiên','random')],[button('💡 Tự chọn theo lịch sử','smart')],
    ...pairs(options),[[detail?'‹ Chọn theo nhóm hàng':'Chọn từng loại ›',detail?'dailyItemPick':'dailyItemDetail',time]],
    [button('🔄 Theo vòng chung','')],back,
  ]};
}

function itemPage(s,env,op,value,productCounts) {
  const plan=s.daily;
  if (op==='dailyItemPage') s.itemPage=value;
  if (op==='dailyItemPick' || op==='dailyItemDetail')
    return choose(s,value,op==='dailyItemDetail',productCounts(plan,env).counts);
  if (op==='dailyItemAll' || op==='dailyItemSet') {
    const all=op==='dailyItemAll';
    const key=all?value:value.key;
    const times=all?plan.times.filter(t=>regular(plan,t)):[value.time];
    for(const t of times) {
      if (key) plan.slotProducts[t]=key;
      else delete plan.slotProducts[t];
    }
    return overview(s,'Đã chọn trong bản nháp · '+(all?'Mọi giờ thường':value.time)+' · '+description(plan,times[0]));
  }
  return overview(s);
}
module.exports={itemPage,itemPolicy};
