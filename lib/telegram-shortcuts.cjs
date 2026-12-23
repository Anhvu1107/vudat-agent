'use strict';
const { hash } = require('./store.cjs');
const { favoritesOf } = require('./group-directory.cjs');

// Reuse only an entire previously confirmed set, never a partial match.
// The shortcut opens a review. It carries no editable destination IDs.
function recent(db) {
  if (!db.profile || db.paused || db.delivery) return;
  const job=(db.jobs || []).find(j=>j.mode==='post' && j.photoKey && j.ids?.length &&
    ['done','queued'].includes(j.status));
  if (!job) return;
  const places=job.ids.map(id=>db.groups.find(g=>g.id===id));
  if (places.some((g,i)=>!g || g.name!==job.groups?.[i])) return;
  const code=hash(JSON.stringify([db.profile,places.map(g=>[g.id,g.name,g.url])])).slice(0,14);
  const label=places.length===1 ? places[0].name : places.length+' nơi lần trước';
  return {code,label,ids:job.ids.slice()};
}
function commonPlaces(s,db) {
  const keys=[...s.daily.common,...(recent(db)?.ids || []),...favoritesOf(db),
    ...s.targets.filter(g=>g.id.startsWith('profile:')).map(g=>g.id),...s.base.map(g=>g.id)];
  const valid=new Set(s.targets.map(g=>g.id));
  return [...new Set(keys)].filter(id=>valid.has(id)).slice(0,4);
}
module.exports={recent,commonPlaces};
