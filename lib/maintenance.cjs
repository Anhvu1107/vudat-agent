'use strict';
const fs = require('node:fs');
const path = require('node:path');
const { hash } = require('./store.cjs');
const { catalog } = require('../ui/sales.js');

const DAY = 86400000;
const codes = new Set(Object.values(catalog).map(p => p.code));
const regular = file => {
  const stat = fs.lstatSync(file, {throwIfNoEntry:false});
  return stat?.isFile() && stat.nlink === 1 ? stat : null;
};
function cleanup({ db, folder, photos, now }) {
  let removed = 0, failed = 0;
  const attempt = fn => { try { fn(); } catch { failed++; } };
  // No recursive traversal. Ignore originals, unknown files and all active jobs.
  function removeOld(file, checksum) {
    const stat = regular(file);
    if (!stat || now - stat.mtimeMs < DAY || stat.size > 90*1024*1024) return;
    if (checksum && hash(fs.readFileSync(file)) !== checksum) return;
    fs.unlinkSync(file);
    removed++;
  }
  attempt(() => {
    if (!fs.lstatSync(photos, {throwIfNoEntry:false})?.isDirectory()) return;
    for (const name of fs.readdirSync(photos)) {
      const match = /^~([A-Za-z0-9-]+)-tg-[a-p]{24}\.(?:jpg|webp|png)\.part$/.exec(name);
      if (match && codes.has(match[1])) attempt(() => removeOld(path.join(photos,name)));
    }
  });
  attempt(() => {
    const dir = path.join(folder,'Lich');
    if (!fs.lstatSync(dir, {throwIfNoEntry:false})?.isDirectory()) return;
    const jobs = new Map((db.jobs || []).map(job=>[job.id,job]));
    for (const name of fs.readdirSync(dir)) {
      if (!/^[a-f0-9-]{36}\.json$/.test(name)) continue;
      const job = jobs.get(name.slice(0,-5));
      if (job?.checksum && ['done','cancelled','missed'].includes(job.status))
        attempt(() => removeOld(path.join(dir,name),job.checksum));
    }
  });
  return { at:now, removed, failed };
}

// Only prune backups written and fingerprinted by this installation, after a
// new encrypted backup was successfully flushed. Manual exports never enter this list.
function trackBackup(db, file, keep) {
  const dir = path.dirname(file);
  const rows = [...(db.backupFiles || []), { name:path.basename(file), checksum:hash(fs.readFileSync(file)) }];
  if (keep && fs.lstatSync(dir).isDirectory()) {
    const expired = rows.splice(0,Math.max(0,rows.length-keep));
    for (const entry of expired) {
      if (!/^VuDat-\d{4}-\d\d-\d\d-[0-9a-f]{8}\.vudat$/.test(entry.name)) continue;
      const old = path.join(dir,entry.name);
      try {
        const stat=regular(old);
        if (stat && stat.size<=90*1024*1024 && hash(fs.readFileSync(old))===entry.checksum)
          fs.unlinkSync(old);
      } catch { /* Preserve unreadable or externally modified files. */ }
    }
  }
  db.backupFiles = rows.slice(-365);
}
module.exports = {cleanup,trackBackup};
