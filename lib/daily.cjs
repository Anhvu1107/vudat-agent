'use strict';
const slots = require('../ui/slots.js');
const rotation = require('./rotation.cjs');
const slotProducts = require('./slot-products.cjs');
const { fail, group } = require('./store.cjs');
const { snapshot } = require('./telegram-job.cjs');
const { personalDestination, requireProfile } = require('./profile.cjs');

const unique = ids => [...new Set(ids)];
function recipients(plan, time) {
  return plan.routes[time] || plan.common;
}
function selectedIds(plan) {
  return unique(plan.times.flatMap(t => recipients(plan,t)));
}
function atTime(opts, at) {
  const plan = opts.daily;
  if (!plan) return opts.ids;
  const time = slots.local(at).slice(11);
  if (!plan.times.includes(time)) fail('Khung giờ đã đổi. Kiểm tra lại lịch hằng ngày.');
  if (plan.routes[time]) return plan.routes[time];
  if (plan.rotate && plan.common.length) return [plan.common[plan.cursor % plan.common.length]];
  return plan.common;
}
function newScheduleUsesArchive(db) {
  return !db.inbox?.daily && !db.inbox?.enabled && !db.calendar;
}
function draft(db) {
  const current = db.inbox, saved = current?.daily;
  const calendar = db.calendar ? slots.validate(db.calendar) : slots.daily();
  const match = saved && saved.profile === db.profile;
  const common = match ? saved.common.slice() : current?.enabled && !saved ? [...current.ids] : [];
  const routes = {};
  if (match) for (const t of calendar.times) if (saved.routes[t]) routes[t]=saved.routes[t].slice();
  const productOrder = match && saved.productOrder ? saved.productOrder.slice() : [];
  // Default only for a new draft. Do not migrate existing schedules to reuse.
  const reusePhotos = match ? saved.reusePhotos === true : newScheduleUsesArchive(db);
  return {...calendar, common, routes, rotate:!!(match && saved.rotate), productOrder, reusePhotos,
    slotProducts:match && saved.slotProducts ? {...saved.slotProducts} : {},
    ...(match && saved.stock ? {stock:rotation.stockOrder(saved.stock,saved.times)} : {}),
    avoidRepeat:!!(match && saved.avoidRepeat)};
}
function build(plan, groups, profile, enabled, previous) {
  const calendar = slots.validate(plan);
  const checked = ids => {
    if (!Array.isArray(ids) || ids.some(id=>typeof id !== 'string')) fail('Chọn lại nơi đăng.');
    return unique(ids);
  };
  const common=checked(plan.common);
  const routes={};
  for (const t of calendar.times) {
    if (Object.hasOwn(plan.routes,t)) routes[t]=checked(plan.routes[t]);
    if (enabled && !(routes[t] || common).length) fail('Chưa chọn nơi đăng cho ' + t + '.');
  }
  const rotate=!!plan.rotate && common.length>1;
  const same=previous && previous.profile===profile &&
    JSON.stringify(common)===JSON.stringify(previous.common);
  const cursor=rotate && same && previous.rotate && Number.isInteger(previous.cursor) &&
    previous.cursor>=0 && previous.cursor<common.length ? previous.cursor : 0;
  const result={...calendar,common,routes,rotate,cursor,profile:requireProfile(profile)};
  const all=unique([...common,...selectedIds(result)]);
  result.targets=snapshot(all.map(id=>{
    const g=groups.find(x=>x.id===id);
    if (!g) fail('Nơi đăng không còn trong danh sách.');
    if (g.kind==='profile') {
      const owner=personalDestination(profile);
      if (owner.id!==id || owner.url!==g.url) fail('Trang cá nhân không khớp.');
    } else if (group(g.url).id!==id) fail('Địa chỉ nhóm đã thay đổi.');
    return g;
  }));
  if (plan.reusePhotos === true) result.reusePhotos = true;
  if (plan.stock !== undefined) result.stock = rotation.stockOrder(plan.stock,calendar.times);
  slotProducts.configure(result,plan.slotProducts);
  rotation.configure(result,plan,previous);
  return result;
}
function verifyDaily(opts, db, at) {
  const plan=opts.daily;
  const rebuilt=build(plan,db.groups,db.profile,true,plan);
  if (JSON.stringify(rebuilt)!==JSON.stringify(plan) ||
      JSON.stringify(slots.validate(plan))!==JSON.stringify(slots.validate(db.calendar)) ||
      JSON.stringify(selectedIds(plan))!==JSON.stringify(opts.ids))
    fail('Tài khoản, lịch hoặc nơi đăng đã đổi. Kiểm tra lại lịch hằng ngày.');
  const ids=atTime(opts,at);
  return {ids,targets:ids.map(id=>plan.targets.find(g=>g.id===id))};
}
function advance(plan,at,topic,name,isStock=false) {
  if (plan?.rotate && !plan.routes[slots.local(at).slice(11)])
    plan.cursor=(plan.cursor+1)%plan.common.length;
  rotation.advance(plan,topic,name,isStock || !!plan?.slotProducts?.[slots.local(at).slice(11)]);
}
module.exports={draft,build,verifyDaily,selectedIds,atTime,recipients,advance,newScheduleUsesArchive};
