'use strict';

// Only errors scoped to one destination can be skipped. Unknown exceptions
// (including disk errors, account checks and operator stops) stop the batch.
function groupError(message, transient = false) {
  return Object.assign(new Error(message), { groupOnly: true, transient });
}
function browserError(error) {
  return error.name === 'TimeoutError' ||
    /Target (?:page, context or browser|closed)|(?:page|browser|context) (?:has been )?(?:closed|crashed)|net::ERR_(?:TIMED_OUT|CONNECTION_|INTERNET_DISCONNECTED|NETWORK_CHANGED|NAME_NOT_RESOLVED|FAILED)|Execution context was destroyed/i
      .test(error.message);
}

// Expire the old attempt before releasing its tab. A late promise cannot pass
// the synchronous guard immediately before writing the send journal.
async function boundedAttempt(action, timeout) {
  let expired = false, timer;
  const guard = () => {
    if (expired) throw Error('Lần thử này đã kết thúc.');
  };
  const limit = new Promise((_, reject) => {
    timer = setTimeout(() => {
      expired = true;
      reject(Object.assign(Error('Trình duyệt không phản hồi.'), { name: 'TimeoutError' }));
    }, timeout);
  });
  try { return await Promise.race([action(guard), limit]); }
  finally { expired = true; clearTimeout(timer); }
}

async function sendWithRecovery({ action, marked, stopped, session, reset, retry, timeout = 150000 }) {
  for (let attempt = 1; ; attempt++) {
    try { return await boundedAttempt(action, timeout); }
    catch (error) {
      if (stopped()) throw Error('Đã dừng theo yêu cầu.');
      const issue = await session();
      if (issue) throw Error(issue === 'login' ? 'Facebook yêu cầu đăng nhập lại.' : 'Facebook yêu cầu xác minh.');
      if (stopped()) throw Error('Đã dừng theo yêu cầu.');
      const fault = browserError(error);
      if (!fault && !error.groupOnly) throw error;
      const again = !marked() && attempt === 1 && (fault || error.transient);
      if (again) retry(error);
      if (fault || again) await reset(fault);
      if (stopped()) throw Error('Đã dừng theo yêu cầu.');
      if (!again) {
        error.groupOnly = true;
        throw error;
      }
    }
  }
}
module.exports = { sendWithRecovery, groupError, browserError };
