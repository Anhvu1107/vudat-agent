'use strict';
// History is newest first. Only a verified non-send may re-enter the queue.
function deliveryProgress(groups, history, batchId) {
  const latest = new Map();
  for (const row of history) {
    if (row.batchId === batchId && !latest.has(row.groupId)) latest.set(row.groupId, row.status);
  }
  const targets = groups.map((g) => ({ ...g, status: latest.get(g.id) || 'waiting' }));
  const waiting = targets.filter((t) => ['waiting', 'stopped', 'cleared'].includes(t.status));
  const blocked = targets.some(
    (t) => !['waiting', 'stopped', 'cleared', 'posted', 'pending'].includes(t.status)
  );
  return { targets, waiting, blocked };
}
if (typeof module !== 'undefined') module.exports = { deliveryProgress };
