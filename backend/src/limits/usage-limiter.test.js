import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { createUsageLimiter } from './usage-limiter.js';

const small = {
  chatCallsPerMinute: 3,
  embedCallsPerMinute: 2,
  chatCallsPerDay: 5,
  embedTextsPerDay: 10,
};

describe('usage limiter', () => {
  it('allows calls up to the per-minute limit and then answers 429', () => {
    let time = 1_000_000;
    const limiter = createUsageLimiter({ limits: small, now: () => time });

    for (let call = 0; call < 3; call++) {
      assert.equal(limiter.use('u1', 'chat').ok, true);
    }

    const blocked = limiter.use('u1', 'chat');
    assert.equal(blocked.ok, false);
    assert.equal(blocked.status, 429);
    assert.equal(blocked.code, 'rate_limited');
    assert.ok(blocked.retryAfterSeconds >= 1 && blocked.retryAfterSeconds <= 60);
  });

  it('lets the person continue once a minute has passed', () => {
    let time = 1_000_000;
    const limiter = createUsageLimiter({ limits: small, now: () => time });
    for (let call = 0; call < 3; call++) limiter.use('u1', 'chat');

    time += 61_000;

    assert.equal(limiter.use('u1', 'chat').ok, true);
  });

  it('counts each person and each kind separately', () => {
    const limiter = createUsageLimiter({ limits: small, now: () => 1_000_000 });
    for (let call = 0; call < 3; call++) limiter.use('u1', 'chat');

    assert.equal(limiter.use('u2', 'chat').ok, true);
    assert.equal(limiter.use('u1', 'embed').ok, true);
  });

  it('stops at the daily cap and says why', () => {
    let time = Date.parse('2026-12-16T08:00:00Z');
    const limiter = createUsageLimiter({ limits: { ...small, chatCallsPerMinute: 100 }, now: () => time });

    for (let call = 0; call < 5; call++) {
      assert.equal(limiter.use('u1', 'chat').ok, true);
    }

    const blocked = limiter.use('u1', 'chat');
    assert.equal(blocked.ok, false);
    assert.equal(blocked.code, 'daily_cap');
    assert.match(blocked.error, /daily limit of 5 chat calls/);
  });

  it('starts a new day with a fresh allowance', () => {
    let time = Date.parse('2026-12-16T08:00:00Z');
    const limiter = createUsageLimiter({ limits: { ...small, chatCallsPerMinute: 100 }, now: () => time });
    for (let call = 0; call < 5; call++) limiter.use('u1', 'chat');

    time = Date.parse('2026-12-17T08:00:00Z');

    assert.equal(limiter.use('u1', 'chat').ok, true);
  });

  it('counts embedded texts against the daily cap, not just calls', () => {
    const limiter = createUsageLimiter({ limits: { ...small, embedCallsPerMinute: 100 }, now: () => Date.parse('2026-12-16T08:00:00Z') });

    assert.equal(limiter.use('u1', 'embed', 6).ok, true);
    const blocked = limiter.use('u1', 'embed', 6);

    assert.equal(blocked.ok, false);
    assert.equal(blocked.code, 'daily_cap');
    assert.equal(limiter.use('u1', 'embed', 4).ok, true);
  });
});
