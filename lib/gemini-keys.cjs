'use strict';

// One turn per Google quota day. A rate limit never advances the turn.
const pacific = new Intl.DateTimeFormat('sv-SE', {timeZone:'America/Los_Angeles'});
const quotaDay = ms => Date.parse(pacific.format(ms) + 'T00:00:00Z') / 86400000;

// Slots follow the encrypted vault order. Never expose key strings in status or logs.
function keyPlan(config, ms) {
  const total = config?.secret ? 1 + (config.backups || 0) : 0;
  const daily = [], standby = [];
  for (let i=0; i<total; i++) {
    const role = config.roles?.[i] ?? 'daily';
    if (role === 'daily') daily.push(i);
    if (role === 'standby') standby.push(i);
  }
  const rotate = Number.isInteger(config?.rotateFrom);
  const shift = rotate && daily.length ? Math.max(0,quotaDay(ms)-config.rotateFrom) % daily.length : 0;
  const order = [...daily.slice(shift), ...daily.slice(0,shift), ...standby];
  const rotating = rotate ? daily.length : Math.min(1,daily.length);
  return {order,total,rotate,rotating,standby:order.length-rotating,paused:total-order.length};
}

function classifyFailure(status, error) {
  const details = Array.isArray(error?.details) ? error.details : [];
  const violations = details.flatMap(d => Array.isArray(d?.violations) ? d.violations : []);
  const limited = status === 429 || error?.status === 'RESOURCE_EXHAUSTED' ||
    violations.some(v => v?.quotaMetric || v?.quotaId);
  const daily = limited && /per[ _-]?day|\bRPD\b/i.test(
    [error?.message,...violations.map(v => v?.quotaId)].join(' '));
  const denied = [400,401,403].includes(status);
  const invalid = !limited && denied && (
    details.some(d => ['API_KEY_EXPIRED','API_KEY_INVALID','API_KEY_REVOKED'].includes(d?.reason)) ||
    /API key (?:not valid|expired|has expired|has been revoked|was reported as leaked)/i.test(error?.message || ''));
  const retry = details.find(d => typeof d?.retryDelay === 'string')?.retryDelay;
  return {limited,daily,denied,invalid,retry};
}

module.exports = {keyPlan,quotaDay,classifyFailure};
