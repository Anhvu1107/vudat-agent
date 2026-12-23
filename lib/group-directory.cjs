'use strict';
const { browserGroup, fail } = require('./store.cjs');
const { requireProfile, personalDestination } = require('./profile.cjs');
const { readProfileIdentity } = require('./guard.cjs');
const { joinedGroups, kind } = require('./joined-groups.cjs');

const maxAge = 24 * 60 * 60 * 1000;
const directoryOf = db => db.profile && db.groupDirectory?.profile === db.profile ? db.groupDirectory : null;
const favoritesOf = db => db.profile && db.groupFavorites?.profile === db.profile ? db.groupFavorites.ids : [];

// Discovery never changes the saved destinations or a pending schedule.
function availableGroups(db) {
  const all = new Map(db.groups.map(g => [g.id,g]));
  for (const g of directoryOf(db)?.groups || []) {
    if (all.has(g.id)) continue;
    const target = browserGroup(g.url);
    if (target.id !== g.id || !kind(g.name)) continue;
    all.set(g.id,{...target,name:g.name});
  }
  return [...all.values()];
}

async function readJoined(page, profile) {
  const own = personalDestination(profile);
  await page.goto(own.url, {waitUntil:'domcontentloaded',timeout:30000});
  await page.getByRole('button',{name:/^(Chỉnh sửa trang cá nhân|Edit profile)$/i}).first()
    .waitFor({state:'visible',timeout:12000}).catch(()=>{});
  await readProfileIdentity(page,profile);
  return joinedGroups(page);
}

function createDirectory({store,scan,busy=()=>false,now=Date.now}) {
  const {db} = store;
  let pending, retryAt=0;
  function sync() {
    if (pending) return pending;
    const profile = requireProfile(db.profile);
    if (busy()) fail('Máy đang bận, hãy cập nhật lại sau.');
    const task = async()=>{
      retryAt = now() + 30*60000;
      const data = await scan(profile);
      if (db.profile !== profile) fail('Tài khoản đã đổi, chưa lưu danh sách nhóm.');
      if (!data?.count || !data.labeled) fail('Chưa đọc được tên nhóm. Kiểm tra đăng nhập Facebook.');
      const groups = data.groups.flatMap(item=>{
        const g = browserGroup(item.url);
        const name = item.name.replace(/[\p{C}]+/gu,' ').replace(/\s+/g,' ').trim();
        return g.id===item.id && kind(name) ? [{...g,name}] : [];
      });
      const old=directoryOf(db);
      if (data.partial && old && old.count>data.count)
        fail('Facebook chỉ tải được một phần. Đang giữ danh sách trước.');
      db.groupDirectory={profile,at:now(),count:data.count,total:data.total,partial:!!data.partial,groups};
      try { store.save(); } catch(e) { db.groupDirectory=old; throw e; }
      return db.groupDirectory;
    };
    pending=task().finally(()=>{pending=null;});
    return pending;
  }
  async function tick() {
    if (!db.profile || !db.options?.telegram || busy() || pending || now()<retryAt) return;
    const previous=directoryOf(db);
    if (previous && now()-previous.at < (previous.partial ? 3600000 : maxAge)) return;
    try { await sync(); } catch { retryAt=now()+30*60000; }
  }
  return {sync,tick};
}
module.exports={createDirectory,readJoined,directoryOf,favoritesOf,availableGroups};
