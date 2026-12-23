'use strict';
const { group } = require('./store.cjs');
const { confirmedLink } = require('./group-receipt.cjs');
const { deliveryProgress } = require('./progress.js');
const { browserError } = require('./post-recovery.cjs');

const labels = { posted:'✅ Đã đăng', pending:'🕓 Chờ duyệt', uncertain:'🔎 Chưa rõ kết quả',
  stopped:'⏹ Chưa gửi', waiting:'Chưa chạy', cleared:'Chưa gửi', sending:'Đang gửi' };
function batchReport(db, batch) {
  const rows = deliveryProgress(batch.groups,db.history,batch.id).targets;
  return rows.map((g,i)=>(i+1) + '/' + rows.length + ' · ' + g.name + '\n' +
    (labels[g.status] || 'Cần kiểm tra')).join('\n\n');
}
function reviewResult(facts, target) {
  const link = confirmedLink(facts,target);
  if (link) return {status:'posted',note:'Đã xác minh bài và liên kết trực tiếp. ' + link};
  const pending = facts.find(f => f.found && f.exact && f.photo && f.recent && f.owner &&
    (f.pending || (f.label==='my_pending_content' &&
      f.states?.some(s=>/^(đang chờ|chờ (?:phê |xét )?duyệt|pending)(?:$|[\s(])/i.test(s)))));
  if (pending && !facts.some(f=>f.found && f.exact && (f.declined || f.publishedControls && !f.pending)))
    return {status:'pending',note:'Đã thấy bài khớp trong mục chờ duyệt của nhóm.'};
  return null;
}

// Read only. No access to a composer, send function or scheduler.
function createPostReview({store,delivery,inspect,notify,now=Date.now}) {
  const {db}=store;
  async function check() {
    const batch=db.delivery;
    if (!batch || !db.paused || db.remotePaused || batch.profile!==db.profile ||
        ['login','verify'].includes(db.fbHealth?.status)) return false;
    const due=review=>!review || (review.state==='error' && review.retryable!==false &&
      (review.attempts || 1)<2 && now()-review.at>=90000);
    const row=db.history.find(r=>r.batchId===batch.id && r.mode==='post' &&
      r.status==='uncertain' && due(r.receiptReview) && r.caption &&
      r.note?.includes('Chưa có thông báo xác nhận rõ ràng') &&
      now()-Date.parse(r.date)>=90000 && now()-Date.parse(r.date)<1800000);
    if (!row || !batch.groups.some(g=>g.id===row.groupId && g.name===row.group)) return false;
    const job=db.jobs.find(j=>j.mode==='post' && j.status==='stopped' &&
      j.keys?.[row.groupId]===row.key && j.at<=Date.parse(row.date) &&
      JSON.stringify(j.ids)===JSON.stringify(batch.groups.map(g=>g.id)));
    const target=db.groups.find(g=>g.id===row.groupId && g.name===row.group);
    if (!job || !target || target.kind==='profile' || group(target.url).url!==target.url ||
        group(target.url).id!==target.id) return false;
    const attempts=row.receiptReview ? 2 : 1;
    const review=row.receiptReview={at:now(),state:'checking',attempts};
    store.save();
    let facts=[];
    try { facts=await inspect(target,row); }
    catch (error) {
      review.state='error';
      review.retryable=browserError(error);
      review.phase=error.reviewPhase || 'kết nối trình duyệt';
    }
    if (batch!==db.delivery || db.profile!==batch.profile || row.status!=='uncertain') return true;
    const result=reviewResult(facts,target);
    if (review.state!=='error') review.state=result?.status || 'unconfirmed';
    review.pages=facts.map(({label,found,exact,owner,photo,recent,pending,moderated})=>
      ({label,found,exact,owner,photo,recent,pending,moderated}));
    if (result) Object.assign(row,result);
    const report=batchReport(db,batch);
    const done=delivery.status().targets.every(t=>['posted','pending'].includes(t.status));
    if (done) {
      job.status='done';
      if (!db.inbox?.enabled && !db.remotePaused && !db.jobs.some(j=>['queued','working'].includes(j.status)))
        db.paused=false;
    }
    job.note=report;
    store.save();
    delivery.finish();
    notify('📋 Đối chiếu lại · Không gửi thêm bài\n\n' + report + '\n\n' +
      (result?.note || (review.phase ? 'Không hoàn tất bước ' + review.phase + '. ' : '') +
       'Vẫn chưa đủ bằng chứng cho ' + target.name + '. Giữ tạm dừng để tránh đăng trùng.'),true);
    return true;
  }
  return { check };
}
module.exports={createPostReview,reviewResult,batchReport};
