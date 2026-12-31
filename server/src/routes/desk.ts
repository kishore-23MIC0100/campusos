import { planner } from '../desk/planner.js';
import { Router, type RequestHandler } from 'express';
import { logAudit } from '../middleware/auth.js';
import { check, context, zone, DeskError, rows, type Context, type Input } from '../desk/core.js';
import { admissions, balance, fees, invoices } from '../desk/office.js';
import { cover, lessons, papers, progress, visibleLessons } from '../desk/learning.js';
import { families, reviews } from '../desk/people.js';
import { bus, duties, help, resources, shifts, visitors } from '../desk/campus.js';
import { privacy, wellbeing } from '../desk/privacy.js';
import type { Highlights, Section } from '../desk/types.js';

const router = Router();
const handlers = {
  families,
  reviews,
  bus,
  grading: (c: Context, b?: Input) => {
    check(!b);
    return { subjects: c.subjects };
  },
  admissions,
  fees,
  progress,
  lessons,
  papers,
  visitors,
  attendance: shifts,
  resources,
  help,
  privacy,
  duties,
  cover,
  wellbeing,
};
const money = (paise: number) =>
  '₹' + (paise / 100).toLocaleString('en-IN', { maximumFractionDigits: 2 });

function highlights(c: Context): Highlights {
  const metrics: Highlights['metrics'] = {},
    alerts: Highlights['alerts'] = [];
  if (c.sections.includes('fees')) {
    const bills = invoices(c);
    const paid = bills
      .flatMap((i) => i.payments)
      .filter((p) => p.date === c.today)
      .reduce((sum, p) => sum + p.amount, 0);
    const due = bills.reduce((sum, i) => sum + balance(i), 0);
    metrics.fees = c.admin ? money(paid) + ' collected today' : money(due) + ' outstanding';
    const names = new Map(c.pupils.map((s) => [s.id, s.name]));
    for (const i of bills)
      if (i.due < c.today && balance(i) > 0)
        alerts.push({
          student: i.student,
          name: names.get(i.student) || 'Student',
          detail: money(balance(i)) + ' overdue · ' + i.title,
        });
  }
  if (c.sections.includes('admissions')) {
    const active = rows('enquiry').filter((e) => !['Closed', 'Enrolled'].includes(e.stage));
    metrics.admissions = active.filter((e) => e.followUp <= c.today).length + ' due for follow-up';
  }
  if (c.sections.includes('lessons')) {
    const plans = visibleLessons(c).filter((l) => !l.covered);
    metrics.lessons = c.family
      ? plans.length + ' planned'
      : plans.filter((l) => l.date < c.today).length + ' behind schedule';
    const ids = new Map<string, string>(),
      attendance = new Map<string, boolean[]>();
    for (const s of c.students)
      for (const id of [s.user_id, s.student_id, s.id]) if (id) ids.set(id, s.id);
    for (const r of c.db
      .prepare('SELECT student_id, date, status FROM attendance_records ORDER BY date DESC')
      .all()) {
      const id = ids.get(r.student_id);
      if (!id || r.date > c.today || !['PRESENT', 'ABSENT', 'LATE'].includes(r.status)) continue;
      const marks = attendance.get(id) || [];
      if (marks.length < 20) marks.push(r.status !== 'ABSENT');
      attendance.set(id, marks);
    }
    for (const s of c.pupils) {
      const marks = attendance.get(s.id) || [],
        present = marks.filter(Boolean).length;
      if (marks.length >= 5 && present / marks.length < 0.75)
        alerts.push({
          student: s.id,
          name: s.name,
          detail: present + ' of ' + marks.length + ' recent classes attended',
        });
    }
    metrics.progress = c.family ? 'Results & reflections' : c.pupils.length + ' students';
  }
  if (c.sections.includes('attendance')) {
    const shifts = rows('shift').filter((s) => s.day === c.today && !s.out);
    metrics.attendance = c.admin
      ? shifts.length + ' checked in'
      : shifts.some((s) => s.owner === c.account.id)
        ? 'On duty'
        : 'View my register';
    metrics.visitors =
      rows('visit').filter(
        (v) => v.host === c.account.id && v.status === 'Pending' && v.date === c.today,
      ).length + ' to approve';
  }
  if (c.sections.includes('resources'))
    metrics.resources =
      rows('loan').filter((l) => (!c.family || c.ids.has(l.student)) && !l.returned && l.due < c.today)
        .length + ' returns overdue';
  metrics.help =
    rows('ticket').filter((t) => !t.answered && (c.admin || t.author === c.account.id)).length +
    ' open requests';
  return { today: c.today, sections: c.sections, metrics, alerts };
}

const handle: RequestHandler = (req, res, next) => {
  try {
    const c = context(req.user!),
      section = String(req.params.section) as Section;
    if (req.params.section === 'planner' && req.method !== 'POST')
      return res.json(planner(c, req.query.start ?? c.today));
    if (req.params.section === 'tools' && req.method !== 'POST')
      return res.json({ sections: c.sections });
    if (req.params.section === 'overview' && req.method !== 'POST') return res.json(highlights(c));
    check(c.sections.includes(section));
    const read = req.method !== 'POST';
    const body: Input | undefined = read ? undefined : req.body;
    if (!read)
      check(body && typeof body.action === 'string' && !Array.isArray(body), 'Choose an action.', 400);
    const filter =
      section === 'cover'
        ? String(req.query.day || c.today)
        : section === 'wellbeing'
          ? String(req.query.student || '')
          : undefined;
    const run = () => handlers[section](c, body, filter);
    if (read) {
      const pupils = [
        'families',
        'grading',
        'fees',
        'progress',
        'privacy',
        'resources',
        'wellbeing',
      ].includes(section)
        ? c.pupils
        : [];
      return res.json({
        zone: zone(),
        today: c.today,
        school: c.school,
        pupils,
        role: c.role,
        user: c.account.id,
        admin: c.admin,
        sections: c.sections,
        ...run(),
      });
    }
    const result = c.db.transaction(() => {
      const record = run();
      if (!('id' in record) || !record.id) throw new Error('Expected a saved record.');
      const action = String(body!.action).toUpperCase().replace(/ /g, '_');
      logAudit(
        c.account.id,
        c.account.fullName,
        c.role,
        'DESK_' + action,
        section.toUpperCase(),
        record.id,
        'School desk · ' + section + ' · ' + body!.action,
        req.ip,
      );
      // Never serialize the internal record or secret fields in a write response.
      return {
        id: record.id,
        message: 'message' in record ? record.message : 'Changes saved.',
        ...('records' in record ? { records: record.records } : {}),
      };
    })();
    res.json(result);
  } catch (error) {
    if (error instanceof DeskError) return res.status(error.status).json({ error: error.message });
    next(error);
  }
};
router.get('/:section', handle);
router.post('/:section', handle);
export default router;
