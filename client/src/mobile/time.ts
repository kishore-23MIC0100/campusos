export const isoShift = (date: string, by: number) =>
  new Date(Date.parse(date) + by * 86400000).toISOString().slice(0, 10);
export const monday = (date: string) => isoShift(date, -((new Date(date).getUTCDay() + 6) % 7));
export const weekDates = (date: string) =>
  Array.from({ length: 7 }, (_, i) => isoShift(monday(date), i));
export type Clock = { length: number; remaining: number; end: number; completed: number };
export function freshClock(minutes = 25, completed = 0): Clock {
  return { length: minutes * 60, remaining: minutes * 60, end: 0, completed };
}
export function restoreClock(value: unknown, now: number) {
  const c = value as Clock;
  if (
    !c ||
    ![300, 900, 1500, 2700].includes(c.length) ||
    !Number.isSafeInteger(c.remaining) ||
    c.remaining < 0 ||
    c.remaining > c.length ||
    !Number.isSafeInteger(c.end) ||
    c.end < 0 ||
    !Number.isSafeInteger(c.completed) ||
    c.completed < 0
  )
    return freshClock();
  return tick(c, now);
}
export function tick(c: Clock, now: number): Clock {
  if (!c.end) return c;
  const remaining = Math.max(0, Math.min(c.length, Math.ceil((c.end - now) / 1000)));
  return remaining
    ? { ...c, remaining }
    : { ...c, remaining: 0, end: 0, completed: c.completed + 1 };
}
export function toggleClock(c: Clock, now: number): Clock {
  if (c.end) return { ...tick(c, now), end: 0 };
  const remaining = c.remaining || c.length;
  return { ...c, remaining, end: now + remaining * 1000 };
}
export const digits = (seconds: number) =>
  [Math.floor(seconds / 60), seconds % 60].map((x) => String(x).padStart(2, "0")).join(":");
