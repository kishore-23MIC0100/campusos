import assert from "node:assert/strict";
import test from "node:test";
import {
  freshClock,
  restoreClock,
  tick,
  toggleClock,
  digits,
  monday,
  weekDates,
} from "../client/src/mobile/time.ts";

test("weekly planning spans leap days, Sundays and calendar years", () => {
  assert.equal(monday("2027-01-03"), "2026-12-28");
  assert.equal(monday("2027-01-04"), "2027-01-04");
  assert.deepEqual(weekDates("2024-03-01"), [
    "2024-02-26",
    "2024-02-27",
    "2024-02-28",
    "2024-02-29",
    "2024-03-01",
    "2024-03-02",
    "2024-03-03",
  ]);
});
test("focus uses wall time through suspension and counts each completion once", () => {
  const started = toggleClock(freshClock(5), 1000);
  const paused = toggleClock(started, 32100);
  assert.equal(digits(paused.remaining), "04:29");
  assert.deepEqual(restoreClock(paused, 600000), paused);
  const resumed = toggleClock(paused, 610000);
  assert.equal(tick(resumed, 619000).remaining, 260);
  const done = restoreClock(resumed, 900000);
  assert.deepEqual(done, { length: 300, remaining: 0, end: 0, completed: 1 });
  assert.equal(tick(done, 910000).completed, 1);
  assert.equal(toggleClock(done, 910000).end, 1210000);
});
test("invalid local clock data cannot produce broken timer controls", () => {
  for (const value of [
    undefined,
    null,
    [],
    { ...freshClock(), remaining: -1 },
    { ...freshClock(), end: "1000" },
    { ...freshClock(), completed: NaN },
  ])
    assert.deepEqual(restoreClock(value, 5), freshClock());
});
