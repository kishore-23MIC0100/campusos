import { date, group, rows, zone, type Context } from './core.js';
import { visibleLessons } from './learning.js';
import { balance, invoices } from './office.js';

export interface PlanItem {
  day: string;
  kind: 'class' | 'homework' | 'event' | 'fees' | 'admissions' | 'lessons' | 'visitors' | 'leave';
  title: string;
  detail: string;
  start?: string;
  end?: string;
  event?: { id: string; open: boolean; joined: boolean; description: string };
  assignment?: string;
}
export type Week = { start: string; zone: string; items: PlanItem[] };

// One scoped read for all seven days. Never expose event rosters, application details
// or the underlying enrolment/fee records through the mobile calendar.
export function planner(c: Context, from: unknown): Week {
  const start = date(from);
  const days = Array.from({ length: 7 }, (_, i) =>
    new Date(Date.parse(start) + i * 86400000).toISOString().slice(0, 10),
  );
  const items: PlanItem[] = [];
  const dow = new Map(
    days.map((d) => [
      new Date(d).toLocaleDateString('en-US', { weekday: 'long', timeZone: 'UTC' }),
      d,
    ]),
  );
  for (const e of c.db.prepare('SELECT * FROM events').all()) {
    if (!days.includes(e.date)) continue;
    items.push({
      kind: 'event',
      day: e.date,
      title: e.title,
      detail: e.venue,
      start: e.start_time,
      end: e.end_time,
      event: {
        id: e.id,
        description: e.description,
        joined: Array.isArray(e.registered_users) && e.registered_users.includes(c.account.id),
        open:
          e.date >= c.today &&
          Boolean(e.registration_open) &&
          (!e.max_capacity || Number(e.participants_count || 0) < Number(e.max_capacity)),
      },
    });
  }
  if (c.teacher || c.family) {
    const linked = (r: { grade: string; section: string }) =>
      c.students.some((s) => s.grade === r.grade && s.section === r.section);
    for (const slot of c.db.prepare('SELECT * FROM timetables').all()) {
      const day = dow.get(slot.day_of_week);
      if (!day) continue;
      if (
        c.family
          ? !linked(slot)
          : String(slot.teacher_name).trim().toLowerCase() !==
            c.account.fullName.trim().toLowerCase()
      )
        continue;
      items.push({
        day,
        kind: 'class',
        title: slot.subject,
        detail: [group(slot), slot.room_number].filter(Boolean).join(' · '),
        start: slot.start_time,
        end: slot.end_time,
      });
    }
    if (c.family) {
      const submitted = new Set(
        c.role === 'STUDENT'
          ? c.db
              .prepare('SELECT * FROM homework_submissions WHERE student_id = ?')
              .all(c.account.studentId || c.account.id)
              .map((s) => s.homework_id)
          : [],
      );
      for (const hw of c.db.prepare('SELECT * FROM homework').all()) {
        if (!days.includes(hw.due_date) || !linked(hw) || submitted.has(hw.id)) continue;
        items.push({
          day: hw.due_date,
          kind: 'homework',
          title: hw.title,
          detail: 'Homework due · ' + group(hw),
          assignment: hw.id,
        });
      }
    }
    for (const l of visibleLessons(c)) {
      if (days.includes(l.date) && !l.covered)
        items.push({
          day: l.date,
          kind: 'lessons',
          title: l.topic,
          detail: l.subject + ' · ' + l.group,
        });
    }
  }
  if (c.family)
    for (const i of invoices(c)) {
      if (days.includes(i.due) && balance(i) > 0)
        items.push({ day: i.due, kind: 'fees', title: i.title, detail: 'Fee due' });
    }
  if (c.sections.includes('admissions')) {
    const live = rows('enquiry').filter((e) => !['Closed', 'Enrolled'].includes(e.stage));
    for (const day of days) {
      const n = live.filter((e) => e.followUp === day).length;
      if (n)
        items.push({
          kind: 'admissions',
          day,
          title: 'Admissions',
          detail: n + ' follow-up' + (n === 1 ? '' : 's'),
        });
    }
  }
  if (c.sections.includes('visitors')) {
    for (const v of rows('visit')) {
      if (
        v.host === c.account.id &&
        days.includes(v.date) &&
        ['Pending', 'Approved'].includes(v.status)
      )
        items.push({
          kind: 'visitors',
          day: v.date,
          title: 'Visitor appointment',
          detail: v.status,
        });
    }
  }
  const own = c.db.prepare('SELECT * FROM leave_requests WHERE applicant_id = ?').all(c.account.id);
  for (const l of own)
    if (l.status === 'APPROVED')
      for (const day of days) {
        if (day >= l.from_date && day <= l.to_date)
          items.push({ kind: 'leave', day, title: 'On leave', detail: 'Approved' });
      }
  items.sort(
    (a, b) => a.day.localeCompare(b.day) || (a.start || '99').localeCompare(b.start || '99'),
  );
  return { start, zone: zone(), items };
}
