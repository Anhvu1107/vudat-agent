'use strict';
// All calendar arithmetic uses Vietnam local time, independent of host timezone.
const slots = (() => {
  const offset = 7 * 3600000,
    day = 86400000;
  const daily = () => ({
    days: [0,1,2,3,4,5,6],
    times: ['08:00','10:00','13:00','15:00','19:00'],
  });
  function validate(value) {
    if (!value || !Array.isArray(value.days) || !Array.isArray(value.times))
      throw Error('Chọn ngày trong tuần và giờ đăng.');
    const days = [...new Set(value.days)],
      times = [...new Set(value.times)];
    if (!days.length || !days.every((n) => Number.isInteger(n) && n >= 0 && n < 7))
      throw Error('Chọn ít nhất một ngày trong tuần.');
    if (
      !times.length ||
      !times.every((v) => typeof v === 'string' && /^(?:[01]\d|2[0-3]):[0-5]\d$/.test(v))
    )
      throw Error('Dùng giờ 24 tiếng như 08:00, 13:30, 18:00.');
    return { days: days.sort(), times: times.sort() };
  }
  function local(at) {
    return new Date(at + offset).toISOString().slice(0, 16);
  }
  function parse(s) {
    return /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(s) ? Date.parse(s + ':00+07:00') : NaN;
  }
  function label(at) {
    const [date, time] = local(at).split('T');
    return time + ' · ' + date.split('-').reverse().join('/');
  }
  function next(spec, jobs, now = Date.now(), count = 1) {
    if (!spec) return [];
    const { days, times } = validate(spec);
    const reserved = new Set(
      jobs
        .filter((j) => j.mode === 'post' && ['queued', 'working'].includes(j.status))
        .map((j) => local(j.at))
    );
    const result = [];
    const first = Math.floor((now + offset) / day) * day - offset;
    for (let i = 0; i <= (reserved.size + count + 1) * 7 && result.length < count; i++) {
      const base = first + i * day;
      if (!days.includes(new Date(base + offset).getUTCDay())) continue;
      for (const hm of times) {
        const at = base + (Number(hm.slice(0, 2)) * 60 + Number(hm.slice(3))) * 60000;
        if (at > now && !reserved.has(local(at))) result.push(at);
        if (result.length === count) break;
      }
    }
    return result;
  }
  // Keep old schedules on odd-numbered slots. A custom fraction scales with
  // the number of hours, keeping both types when at least two slots remain.
  function stockCount(total, stock) {
    if (!total || !stock) return 0;
    const ratio=stock.ratio;
    if (!ratio) return Math.ceil(total/2);
    if (ratio.count===0) return 0;
    if (ratio.count===ratio.total || total===1) return total;
    return Math.max(1,Math.min(total-1,Math.round(total*ratio.count/ratio.total)));
  }
  function isStockTime(plan,time) {
    const index=plan.times.indexOf(time);
    if (index<0 || !plan.stock) return false;
    if (plan.stock.hours) return plan.stock.hours.includes(time);
    const total=plan.times.length, count=stockCount(total,plan.stock);
    // Advance only where the rounded cumulative quota increases. This puts
    // 1/5 in the middle, 2/5 at positions 2 and 4, and 3/5 at 1, 3 and 5.
    return Math.round((index+1)*count/total)>Math.round(index*count/total);
  }
  return { validate, parse, local, label, next, daily, stockCount, isStockTime };
})();
if (typeof module !== 'undefined') module.exports = slots;
