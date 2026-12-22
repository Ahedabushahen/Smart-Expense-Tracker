import { limits as defaultLimits } from './limits.js';

const minute = 60_000;

/**
 * Counts what each signed-in person (uid) uses and says when they have used too much.
 * A per-minute limit stops bursts; a daily cap keeps the total cost predictable.
 * Counters live in memory, so they reset when the backend restarts.
 */
export function createUsageLimiter({ limits = defaultLimits, now = () => Date.now() } = {}) {
  const calls = new Map(); // `${kind}:${uid}` -> timestamps in the last minute
  const days = new Map(); // `${kind}:${uid}` -> { day, units }

  const perMinute = {
    chat: limits.chatCallsPerMinute,
    embed: limits.embedCallsPerMinute,
    scan: limits.scanCallsPerMinute,
    pdf: limits.pdfCallsPerMinute,
  };
  const perDay = {
    chat: limits.chatCallsPerDay,
    embed: limits.embedTextsPerDay,
    scan: limits.scanCallsPerDay,
    pdf: limits.pdfCallsPerDay,
  };
  const dayUnitName = { chat: 'chat calls', embed: 'embedded texts', scan: 'receipt photo scans', pdf: 'PDF scans' };

  /**
   * Records one call using `units` of the daily allowance (1 chat call, or N embedded texts).
   * Returns `{ ok: true }`, or `{ ok: false, status: 429, error, code }`.
   */
  function use(uid, kind, units = 1) {
    const key = `${kind}:${uid}`;
    const time = now();

    const recent = (calls.get(key) ?? []).filter((stamp) => time - stamp < minute);
    if (recent.length >= perMinute[kind]) {
      calls.set(key, recent);
      const retryAfterSeconds = Math.max(1, Math.ceil((recent[0] + minute - time) / 1000));
      return {
        ok: false,
        status: 429,
        code: 'rate_limited',
        retryAfterSeconds,
        error: `Too many requests. Please wait a minute and try again.`,
      };
    }

    const today = new Date(time).toISOString().slice(0, 10);
    const day = days.get(key)?.day === today ? days.get(key) : { day: today, units: 0 };
    if (day.units + units > perDay[kind]) {
      return {
        ok: false,
        status: 429,
        code: 'daily_cap',
        error: `The daily limit of ${perDay[kind]} ${dayUnitName[kind]} is reached. It resets tomorrow.`,
      };
    }

    recent.push(time);
    calls.set(key, recent);
    days.set(key, { day: today, units: day.units + units });
    return { ok: true };
  }

  return { use };
}
