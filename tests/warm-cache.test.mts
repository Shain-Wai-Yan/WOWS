/**
 * Tests for the warm bar cache's decision logic.
 *
 * Two things are being pinned here, and they fail in opposite directions.
 *
 * `sliceWindow` failing means wrong bars on a chart — loud, and caught quickly.
 * The freshness gate failing is silent: too strict and the cache quietly stops
 * answering, every request falls back to the provider, and the only symptom is
 * that the feature stopped helping. Nothing throws, nothing logs, the charts
 * still work. So the calendar cases below are the ones that matter most, and
 * they are written against frozen clocks rather than `Date.now()`.
 */
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';

import {
  expectedLastSession,
  isValidPayload,
  isWarmUsable,
  sliceWindow,
  type WarmPayload,
} from '../lib/warm-cache/window.ts';

const DAY = 24 * 3600;

/** A UTC instant, spelled out so each test reads as a calendar case. */
const at = (iso: string) => Date.parse(`${iso}Z`);

/** Midnight UTC on a given date, in seconds — the form a session date takes. */
const session = (date: string) => Date.parse(`${date}T00:00:00Z`) / 1000;

/** `count` daily bars ending on `lastDate`, weekdays only. */
function series(lastDate: string, count: number): WarmPayload {
  const times: number[] = [];
  let cursor = session(lastDate);
  while (times.length < count) {
    const day = new Date(cursor * 1000).getUTCDay();
    if (day !== 0 && day !== 6) times.unshift(cursor);
    cursor -= DAY;
  }
  return {
    t: times,
    o: times.map(() => 10),
    h: times.map(() => 11),
    l: times.map(() => 9),
    c: times.map((_, i) => 10 + i),
    v: times.map(() => 1000),
  };
}

describe('expectedLastSession', () => {
  // 2026-08-03 is a Monday; 2026-08-07 a Friday; 2026-08-08 a Saturday.

  test('Monday morning expects Friday, not Sunday', () => {
    // The case this whole function exists for. Friday's close to Monday 09:00
    // is ~63 hours, so any "older than 48h is stale" rule rejects perfectly
    // current data every Monday and sends the whole grid back to the provider.
    assert.equal(expectedLastSession(at('2026-08-10T09:00:00')), session('2026-08-07'));
  });

  test('the weekend expects Friday', () => {
    assert.equal(expectedLastSession(at('2026-08-08T12:00:00')), session('2026-08-07'));
    assert.equal(expectedLastSession(at('2026-08-09T12:00:00')), session('2026-08-07'));
  });

  test("today's own bar is never the expected one", () => {
    // Wednesday, all day: Wednesday's session has not closed (early) or has not
    // settled (late), so the newest bar anyone could have published is
    // Tuesday's. Expecting Wednesday here is the mistake that makes the gate
    // reject every symbol, every day, and silently disable the whole cache.
    assert.equal(expectedLastSession(at('2026-08-05T06:00:00')), session('2026-08-04'));
    assert.equal(expectedLastSession(at('2026-08-05T23:00:00')), session('2026-08-04'));
  });

  test('before the settle hour, it steps back another session', () => {
    // 02:00 UTC Wednesday is Tuesday evening in New York — Tuesday's bar is
    // still settling, so the newest finished session is Monday's.
    assert.equal(expectedLastSession(at('2026-08-05T02:00:00')), session('2026-08-03'));
  });

  test('early Monday, before settle, still reaches back to Friday', () => {
    // Sunday 22:00 ET is Monday 02:00 UTC — a moment that is "Monday" in UTC
    // while no market has opened. Walking back one day lands on Sunday, so the
    // weekend skip has to run here too.
    assert.equal(expectedLastSession(at('2026-08-10T02:00:00')), session('2026-08-07'));
  });

  test('early Saturday, before settle, reaches back to Thursday', () => {
    // Saturday 02:00 UTC is Friday evening in New York — Friday's bar is not
    // settled yet, and Friday is the previous weekday, so the answer is
    // Thursday. A naive "if weekend, use Friday" would wrongly say Friday.
    assert.equal(expectedLastSession(at('2026-08-08T02:00:00')), session('2026-08-06'));
  });

  test('always lands on a weekday', () => {
    for (let d = 0; d < 30; d++) {
      for (const hour of [0, 3, 5, 12, 23]) {
        const now = at('2026-08-01T00:00:00') + d * DAY * 1000 + hour * 3600 * 1000;
        const day = new Date(expectedLastSession(now) * 1000).getUTCDay();
        assert.ok(day >= 1 && day <= 5, `weekend session for ${new Date(now).toISOString()}`);
      }
    }
  });
});

describe('isWarmUsable', () => {
  // Wednesday midday. The newest settled session at this instant is Tuesday's.
  const now = at('2026-08-05T12:00:00');

  test('data reaching the expected session is usable', () => {
    assert.equal(isWarmUsable({ lastTime: session('2026-08-04'), updatedAt: now }, now), true);
  });

  test('one session behind is usable — that is the holiday allowance', () => {
    assert.equal(isWarmUsable({ lastTime: session('2026-08-03'), updatedAt: now }, now), true);
  });

  test('two sessions behind is still usable', () => {
    assert.equal(isWarmUsable({ lastTime: session('2026-07-31'), updatedAt: now }, now), true);
  });

  test('three sessions behind is stale', () => {
    // A job that has stopped falls one further behind every night, so it lands
    // here within about three days and every request goes back to the provider.
    assert.equal(isWarmUsable({ lastTime: session('2026-07-30'), updatedAt: now }, now), false);
  });

  test('a Monday morning read of Friday data is usable', () => {
    // The end-to-end version of the calendar case above: this is the assertion
    // that fails if anyone reintroduces an elapsed-hours rule.
    const monday = at('2026-08-10T09:00:00');
    assert.equal(isWarmUsable({ lastTime: session('2026-08-07'), updatedAt: monday }, monday), true);
  });

  test('a long holiday cluster still reads as usable', () => {
    // Christmas 2026 falls on a Friday; the 24th and 25th are closed, so the
    // newest real bar on the 28th is from the 23rd — two sessions back.
    const dec28 = at('2026-12-28T12:00:00');
    assert.equal(isWarmUsable({ lastTime: session('2026-12-23'), updatedAt: dec28 }, dec28), true);
  });

  test('a bar stamped mid-session counts as that session', () => {
    // Not every provider stamps a daily bar at midnight. The comparison is on
    // the session date, so an intraday stamp on an acceptable day still passes.
    const stamped = session('2026-07-31') + 14 * 3600;
    assert.equal(isWarmUsable({ lastTime: stamped, updatedAt: now }, now), true);
  });

  test('a missing or nonsense lastTime is never usable', () => {
    assert.equal(isWarmUsable({ lastTime: 0, updatedAt: now }, now), false);
    assert.equal(isWarmUsable({ lastTime: -1, updatedAt: now }, now), false);
    assert.equal(isWarmUsable({ lastTime: NaN, updatedAt: now }, now), false);
  });
});

describe('sliceWindow', () => {
  const payload = series('2026-08-07', 40); // 40 weekdays ending Friday 7 Aug

  test('returns the bars inside the window, inclusive at both ends', () => {
    const first = payload.t[10];
    const last = payload.t[20];
    const out = sliceWindow(payload, first, last);
    assert.equal(out.s, 'ok');
    assert.equal(out.t?.length, 11);
    assert.equal(out.t?.[0], first);
    assert.equal(out.t?.[out.t.length - 1], last);
  });

  test('every column is sliced to the same length', () => {
    // The columns are parallel arrays; slicing one differently would silently
    // misalign prices against times rather than fail.
    const out = sliceWindow(payload, payload.t[5], payload.t[9]);
    for (const column of [out.o, out.h, out.l, out.c, out.v]) {
      assert.equal(column?.length, out.t?.length);
    }
    assert.equal(out.c?.[0], payload.c[5], 'columns must stay aligned with their times');
  });

  test('a window covering everything returns everything', () => {
    const out = sliceWindow(payload, 0, payload.t[payload.t.length - 1] + DAY);
    assert.equal(out.t?.length, payload.t.length);
  });

  test('a window entirely before the held data has none', () => {
    const out = sliceWindow(payload, 0, payload.t[0] - DAY);
    assert.equal(out.s, 'no_data');
  });

  test('a window entirely after the held data has none', () => {
    const last = payload.t[payload.t.length - 1];
    assert.equal(sliceWindow(payload, last + DAY, last + 10 * DAY).s, 'no_data');
  });

  test('a window landing in a weekend gap has none', () => {
    // Real and routine: a viewport parked on a Saturday. The route decides what
    // to tell the library about it; this only reports that it is empty.
    const friday = payload.t[payload.t.length - 1];
    assert.equal(sliceWindow(payload, friday + 1, friday + DAY).s, 'no_data');
  });

  test('a single-bar window returns exactly that bar', () => {
    const out = sliceWindow(payload, payload.t[7], payload.t[7]);
    assert.equal(out.t?.length, 1);
    assert.equal(out.t?.[0], payload.t[7]);
  });

  test('an empty series has nothing to give', () => {
    const empty: WarmPayload = { t: [], o: [], h: [], l: [], c: [], v: [] };
    assert.equal(sliceWindow(empty, 0, Date.now() / 1000).s, 'no_data');
  });

  test('boundaries are inclusive, not off by one', () => {
    const exact = sliceWindow(payload, payload.t[0], payload.t[0]);
    assert.equal(exact.t?.length, 1, 'the first bar must be reachable by its own time');

    const last = payload.t[payload.t.length - 1];
    assert.equal(sliceWindow(payload, last, last).t?.length, 1, 'so must the last');
  });
});

describe('isValidPayload', () => {
  test('accepts a well-formed payload', () => {
    assert.equal(isValidPayload(series('2026-08-07', 5)), true);
  });

  test('rejects anything that is not an object of arrays', () => {
    // The payload crosses a process boundary as JSON, so it is whatever was in
    // the database — possibly written before a schema change, possibly by a
    // job that half-failed. A bad row must fall through to the live provider,
    // never throw inside a request.
    assert.equal(isValidPayload(null), false);
    assert.equal(isValidPayload('{}'), false);
    assert.equal(isValidPayload({}), false);
    assert.equal(isValidPayload({ t: [1], o: [1], h: [1], l: [1], c: [1] }), false);
  });

  test('rejects ragged columns', () => {
    assert.equal(
      isValidPayload({ t: [1, 2], o: [1], h: [1, 2], l: [1, 2], c: [1, 2], v: [1, 2] }),
      false,
    );
  });
});
