'use strict';
const { catalog, family, specific } = require('../ui/sales.js');
const { knownProduct } = require('./recognize.cjs');
const { hash, fail } = require('./store.cjs');
const rotation = require('./rotation.cjs');

const dynamic = key => key === 'smart' || key === 'random';
const groupKey = key => Object.hasOwn(rotation.groups, key);
const exact = key => Object.hasOwn(catalog, key);
const matches = (key,topic,name) => groupKey(key)
  ? 'group.'+family(topic)===key : specific(topic,name)===key;

function compatible(plan,key) {
  if (!plan.stock || dynamic(key)) return true;
  const topic = groupKey(key) ? key.slice(6) : key;
  return rotation.otherProduct(plan,topic,'',exact(key));
}

// Persist only explicit overrides. The absence of a mapping keeps the old
// rotation, including for schedules saved before per-time choices existed.
function configure(plan,input) {
  if (input === undefined) return;
  if (!input || typeof input !== 'object' || Array.isArray(input))
    fail('Chọn lại sản phẩm theo giờ.');
  const result={};
  for (const time of Object.keys(input).sort()) {
    const key=input[time];
    if (!plan.times.includes(time) || typeof key !== 'string' ||
        !(dynamic(key) || groupKey(key) || exact(key)))
      fail('Kiểm tra lại giờ và sản phẩm đã chọn.');
    if (!rotation.stockSlot(plan,time) && !compatible(plan,key))
      fail(time+' trùng mặt hàng tồn. Vào Sản phẩm theo giờ để chọn mặt hàng khác.');
    result[time]=key;
  }
  if (Object.keys(result).length) plan.slotProducts=result;
}

function lastSeen(history,grouped) {
  const ages=new Map();
  history.forEach((row,i)=>{
    if (row.mode!=='post' || !['posted','pending'].includes(row.status) || !row.filename) return;
    const topic=row.photoTopic || knownProduct({name:row.filename,key:row.photoKey},'auto')?.topic;
    if (!topic || !exact(topic)) return;
    const key=rotation.keyFor(topic,row.filename,grouped);
    if (!ages.has(key)) ages.set(key,i);
  });
  return ages;
}

// Give each eligible product one rank regardless of its number of photos.
// A slot-specific shuffle keeps preview and execution consistent across restarts.
function preference(plan,key,at,history) {
  const grouped=rotation.byGroup(plan.productOrder);
  const fixed=!dynamic(key);
  const blocksRepeat=(topic,name)=>plan.avoidRepeat &&
    rotation.keyFor(topic,name,grouped)===plan.lastProduct;
  const order=plan.productOrder?.length ? [...plan.productOrder] : Object.keys(rotation.groups);
  if (key==='random') {
    const seed=plan.profile+'|'+at+'|';
    const scores=new Map(order.map(id=>[id,hash(seed+id)]));
    order.sort((a,b)=>scores.get(a).localeCompare(scores.get(b)));
  } else {
    const seen=lastSeen(history,grouped);
    const age=id=>seen.get(id) ?? history.length;
    order.sort((a,b)=>age(b)-age(a));
  }
  return (topic,name,previous)=>{
    if (blocksRepeat(topic,name)) return Infinity;
    // lastUse is at most history.length. Reserve the entire first range for
    // the requested product, including its archive, before trying substitutes.
    const lastUse=previous?.lastUse || 0;
    if (fixed && matches(key,topic,name)) return lastUse;
    const index=order.indexOf(rotation.keyFor(topic,name,grouped));
    if (index<0) return Infinity;
    return (index+(fixed?1:0))*(history.length+1)+lastUse;
  };
}
module.exports={configure,preference,compatible,matches,dynamic};
