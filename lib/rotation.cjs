'use strict';
const { catalog, family, specific } = require('../ui/sales.js');
const slots = require('../ui/slots.js');
const { fail } = require('./store.cjs');

// Keep broad categories separate from exact labels. A generic door photo
// must never qualify for an order that explicitly requires inox 304.
const groups = {
  'group.door': 'Cửa kho lạnh',
  'group.sheet': 'Panel',
  'group.trim': 'Nẹp & thanh la',
  'group.parts': 'Phụ kiện cửa',
  'group.general': 'Vật tư tổng hợp',
};
const label = key => groups[key] || catalog[key]?.label;
const describe = order => order?.length ? order.map(label).join(' → ') : 'Theo thứ tự ảnh đến';
const byGroup = order => !order?.length || Object.hasOwn(groups, order[0]);
const keyFor = (topic, name, grouped) => grouped ? 'group.' + family(topic) : specific(topic, name);

function stockOrder(order, times) {
  const { product, remaining } = order || {};
  if (typeof product !== 'string' || !Object.hasOwn(catalog,product))
    fail('Chọn lại sản phẩm tồn kho.');
  let result;
  if (order.repeat === true && remaining === undefined) result={product,repeat:true};
  else if (order.repeat === undefined && Number.isInteger(remaining) && remaining>=1 && remaining<=30)
    result={product,remaining};
  else fail('Chọn lại sản phẩm tồn kho và số lượt ưu tiên.');
  if (order.ratio!==undefined) {
    const {count,total}=order.ratio || {};
    if (!Number.isInteger(total) || total<1 || total>1440 ||
        !Number.isInteger(count) || count<0 || count>total || (!result.repeat && !count))
      fail('Tỷ lệ hàng tồn không hợp lệ. Chọn lại tỷ lệ theo số giờ đăng.');
    result.ratio={count,total};
  }
  if (order.hours!==undefined) {
    const hours=order.hours;
    if (!Array.isArray(times) || !Array.isArray(hours) || !hours.length ||
        hours.length!==slots.stockCount(times.length,result) ||
        new Set(hours).size!==hours.length || hours.some(t=>!times.includes(t)))
      fail('Giờ hàng tồn chưa khớp với lịch và tỷ lệ. Bấm Chọn giờ hàng tồn để chọn lại hoặc Tự chia đều.');
    result.hours=hours.slice().sort();
  }
  return result;
}
// Anchor the pattern to the Vietnam clock, not to a counter of successful
// posts. A skipped slot, a private booking or a restart cannot shift it.
function stockSlot(plan, time) {
  if (!plan?.stock) return false;
  if (!plan.times.includes(time)) fail('Giờ đăng đã đổi. Kiểm tra lại lịch xen kẽ.');
  return slots.isStockTime(plan,time);
}
function slotLabel(plan,time) {
  if (stockSlot(plan,time)) return '📦 '+label(plan.stock.product);
  const key=plan?.slotProducts?.[time];
  if (key==='smart') return '💡 Tự chọn theo lịch sử';
  if (key==='random') return '🎲 Ngẫu nhiên';
  if (key) return '🏷 '+label(key);
  return plan?.stock?'🔄 Sản phẩm khác':'';
}
function splitLabel(times,stock={}) {
  const count=slots.stockCount(times.length,stock);
  return count+' tồn / '+(times.length-count)+' khác';
}
function stockLabel(plan) {
  if (!plan?.stock) return '';
  const mode=plan.stock.repeat ? 'Lặp theo ngày' : 'Còn '+plan.stock.remaining+' lượt';
  const prefix=plan.stock.ratio?.count===0?'⏸ Tạm loại ':'📦 Ưu tiên ';
  return prefix+label(plan.stock.product)+' · '+mode+
    (plan.times.length>1 || plan.stock.ratio?' · '+splitLabel(plan.times,plan.stock):'')+
    (plan.stock.hours?'\n🕘 Giờ hàng tồn · '+(plan.stock.hours.join(', ')||'Cần chọn lại'):'');
}
function promoted(plan, topic, name, time) {
  if (!plan?.stock || specific(topic,name) !== plan.stock.product) return false;
  // The last stock slot yesterday must not suppress a new day's first slot.
  if (plan.stock.repeat && plan.times.length>1 && time===plan.times[0]) return true;
  return !plan.avoidRepeat || keyFor(topic,name,byGroup(plan.productOrder)) !== plan.lastProduct;
}
function consumeStock(plan) {
  if (!plan.stock.repeat && --plan.stock.remaining === 0) delete plan.stock;
}
function onlyStock(plan) {
  const ratio=plan?.stock?.ratio;
  return !!ratio && ratio.count===ratio.total;
}
function stockPolicy(plan) {
  if (onlyStock(plan)) return 'Chỉ đăng mặt hàng đã chọn. Thiếu ảnh thì bỏ qua khung đó.';
  if (plan.stock.ratio?.count===0) return 'Chỉ chọn sản phẩm khác. Dừng ưu tiên để trở lại vòng thường.';
  return 'Thiếu ảnh hàng tồn thì dùng vòng thường. Thiếu ảnh sản phẩm khác thì bỏ qua khung đó.';
}
function otherProduct(plan, topic, name, exact=false) {
  if (onlyStock(plan)) return false;
  const product=plan.stock.product;
  const actual=specific(topic,name);
  if (family(actual)!==family(product)) return true;
  // In category mode another door still counts as a door. In exact mode
  // only an explicitly selected, known variant can stand in as another item.
  return (exact || !byGroup(plan.productOrder)) && actual!==product &&
    actual!==family(actual) && product!==family(product);
}

function configure(result, { productOrder: order, avoidRepeat }, previous) {
  if (order === undefined) return;
  if (!Array.isArray(order)) fail('Chọn lại thứ tự sản phẩm.');
  if (!order.length) return;
  const choices = byGroup(order) ? groups : catalog;
  if (order.some(id => typeof id !== 'string' || !Object.hasOwn(choices, id)) ||
      new Set(order).size !== order.length) fail('Chọn lại thứ tự sản phẩm.');
  const keep = previous?.profile === result.profile &&
    JSON.stringify(previous.productOrder) === JSON.stringify(order);
  const cursor = keep ? previous.productCursor : 0;
  result.productOrder = order.slice();
  result.productCursor = Number.isInteger(cursor) && cursor >= 0 && cursor < order.length ? cursor : 0;
  if (order.length > 1 && avoidRepeat === true) result.avoidRepeat = true;
  if (keep && Object.hasOwn(choices, previous.lastProduct)) result.lastProduct = previous.lastProduct;
}

function priority(plan) {
  const order = plan?.productOrder;
  if (!order?.length) return;
  const grouped = byGroup(order);
  const start = plan.productCursor;
  return (topic, name) => {
    const key = keyFor(topic, name, grouped);
    if (plan.avoidRepeat && key === plan.lastProduct) return Infinity;
    const index = order.indexOf(key);
    return index < 0 ? Infinity : (index + order.length - start) % order.length;
  };
}
function advance(plan, topic, name, keepCursor=false) {
  const order = plan?.productOrder;
  if (!order?.length) return;
  const key = keyFor(topic, name, byGroup(order));
  const index = order.indexOf(key);
  if (!keepCursor && index >= 0) plan.productCursor = (index + 1) % order.length;
  // Fixed time slots and priority items may sit outside the regular rotation.
  plan.lastProduct = key;
}
function summary(plan) {
  const stock = stockLabel(plan);
  if (!plan?.productOrder?.length || onlyStock(plan)) return stock;
  if (stock) {
    const order=plan.productOrder;
    const others=order.slice(plan.productCursor).concat(order.slice(0,plan.productCursor))
      .filter(id=>otherProduct(plan,id.replace(/^group\./,''),''));
    return stock+'\n🔄 Sản phẩm khác · '+(others.length?describe(others):'Chưa chọn loại khác trong vòng');
  }
  return '🔄 ' + describe(plan.productOrder) +
    '\nƯu tiên lượt tới · ' + label(plan.productOrder[plan.productCursor]) +
    (plan.avoidRepeat ? ' · Không lặp hai lượt liền' : '');
}
module.exports = { groups, label, describe, byGroup, keyFor, configure, priority, advance, summary,
  stockOrder, stockLabel, stockSlot, slotLabel, splitLabel, stockPolicy, otherProduct, promoted, consumeStock };
