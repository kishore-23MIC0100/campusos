import { randomUUID } from 'node:crypto';
import { getDb } from '../db.js';
import { accessibleStudents } from '../middleware/access.js';
import type { AuthenticatedUser } from '../middleware/auth.js';
import { getTeacherAllotments } from '../routes/auth.js';
import type {
  Entry,
  Section,
  Pupil,
  Invoice,
  Enquiry,
  Lesson,
  Question,
  Reflection,
  Visit,
  Shift,
  Loan,
  Ticket,
  Consent,
  Erasure,
  Identity,
  Cover,
  Journey,
  Position,
  Review,
} from './types.js';

type Tables = {
  review: Review;
  journey: Journey;
  location: Position & { owner: string };
  note: Entry & { student: string; author: string; cipher: string };
  invoice: Invoice;
  enquiry: Enquiry;
  lesson: Lesson;
  question: Question;
  reflection: Reflection;
  visit: Visit;
  shift: Shift;
  loan: Loan;
  ticket: Ticket;
  consent: Consent;
  erasure: Erasure;
  identity: Identity & { cipher: string };
  duty: Entry & { staff: string; duties: string[] };
  cover: Cover;
};
export function rows<K extends keyof Tables>(kind: K): Tables[K][] {
  return getDb()
    .prepare('SELECT payload FROM desk_records WHERE kind = ?')
    .all(kind)
    .map((row) => row.payload)
    .reverse();
}
export function stamp(): Entry {
  return { id: randomUUID(), created: new Date().toISOString() };
}
export function insert<K extends keyof Tables>(kind: K, data: Omit<Tables[K], keyof Entry>) {
  const item = { ...data, ...stamp() };
  getDb()
    .prepare('INSERT INTO desk_records (id, kind, payload) VALUES (?, ?, ?)')
    .run(item.id, kind, item);
  return item;
}
export function update<K extends keyof Tables>(kind: K, item: Tables[K], changes: Partial<Tables[K]>) {
  getDb()
    .prepare('UPDATE desk_records SET payload = ? WHERE id = ? AND kind = ?')
    .run({ ...item, ...changes }, item.id, kind);
  return item;
}
export class DeskError extends Error {
  status: number;
  constructor(message: string, status = 400) {
    super(message);
    this.status = status;
  }
}
export function check(
  condition: unknown,
  message = 'You do not have access to this action.',
  status = 403,
): asserts condition {
  if (!condition) throw new DeskError(message, status);
}
export function find<T extends { id: string }>(items: T[], id: unknown): T {
  const item = items.find((i) => i.id === id);
  check(item, 'This record is unavailable. Refresh and try again.', 404);
  return item;
}
export type Input = Record<string, unknown>;
export function text(value: unknown, label: string, max = 120, optional = false) {
  if (optional && (value == null || value === '')) return '';
  check(
    typeof value === 'string' &&
      (optional || value.trim()) &&
      value.trim().length <= max &&
      !/[\x00-\x08\x0B\x0C\x0E-\x1F]/.test(value),
    'Enter a valid ' + label + ' (up to ' + max + ' characters).',
    400,
  );
  return value.trim();
}
export function choice(value: unknown, allowed: string[]) {
  check(
    typeof value === 'string' && allowed.includes(value),
    'Choose one of the available options.',
    400,
  );
  return value;
}
export function date(value: unknown) {
  check(
    typeof value === 'string' &&
      /^\d{4}-\d\d-\d\d$/.test(value) &&
      Number.isFinite(Date.parse(value)) &&
      new Date(value).toISOString().slice(0, 10) === value,
    'Enter a valid date.',
    400,
  );
  return value;
}
export const zone = () => process.env.SCHOOL_TIMEZONE || 'Asia/Kolkata';
export const schoolDay = () => new Date().toLocaleDateString('en-CA', { timeZone: zone() });
export function notify(
  user: string,
  section: Section,
  title: string,
  message: string,
  link = '/desk/' + section,
) {
  if (!user) return;
  getDb()
    .prepare(
      'INSERT INTO notifications (id, user_id, title, message, type, is_read, link_url) VALUES (?, ?, ?, ?, ?, ?, ?)',
    )
    .run(randomUUID(), user, title, message, 'CAMPUS', 0, link);
}
export const group = (s: { grade: string; section: string }) => [s.grade, s.section].join(' ').trim();
export function context(user: AuthenticatedUser) {
  const db = getDb(),
    role = user.role,
    admin = ['SUPER_ADMIN', 'SCHOOL_ADMIN'].includes(role),
    family = ['PARENT', 'STUDENT'].includes(role),
    teacher = role === 'TEACHER';
  const duties = role === 'STAFF' ? rows('duty').find((d) => d.staff === user.id)?.duties || [] : [];
  const sections: Section[] = [];
  const counsellor =
    role === 'STAFF' &&
    (process.env.SCHOOL_COUNSELLOR_IDS || '')
      .split(',')
      .map((id) => id.trim())
      .includes(user.id);
  if (counsellor) sections.push('wellbeing');
  if (admin || duties.includes('admissions')) sections.push('admissions');
  if (admin || family) sections.push('fees');
  if (admin || teacher || family) sections.push('progress', 'lessons');
  if (admin || teacher) sections.push('papers', 'grading', 'cover');
  if (admin || teacher || role === 'STAFF') sections.push('attendance', 'visitors');
  if (admin || family || duties.includes('resources')) sections.push('resources');
  if (admin || family || duties.includes('bus')) sections.push('bus');
  if (admin || role === 'PARENT') sections.push('privacy');
  if (admin) sections.push('families', 'duties');
  if (admin || teacher || role === 'STAFF') sections.push('reviews');
  sections.push('help');
  const assignment = teacher ? getTeacherAllotments(user.id, db) : null;
  const classes = assignment?.allottedClasses.map(group) || [];
  const subjects: string[] = assignment?.allottedSubjects || [];
  const students = family
    ? accessibleStudents(user, db) || []
    : admin || teacher || counsellor || duties.includes('bus') || duties.includes('resources')
      ? db
          .prepare('SELECT * FROM students')
          .all()
          .filter((s) => admin || !teacher || classes.includes(group(s)))
      : [];
  const pupils: Pupil[] = students.map((s) => ({
    id: s.id,
    name: [s.first_name, s.last_name].join(' ').trim(),
    group: group(s),
    code: s.student_id || s.admission_no || '',
  }));
  const ids = new Set(pupils.map((s) => s.id));
  const groups: string[] = Array.from(
    new Set<string>([
      ...pupils.map((s) => s.group),
      ...classes,
      ...(admin ? db.prepare('SELECT * FROM classes').all().map(group) : []),
    ]),
  ).sort((a, b) => a.localeCompare(b, 'en', { numeric: true }));
  const profile = db.prepare('SELECT * FROM school_profile').get();
  const employees = () =>
    db
      .prepare('SELECT id, full_name, role FROM users WHERE status = ?')
      .all('APPROVED')
      .filter((u) => ['TEACHER', 'STAFF', 'SUPER_ADMIN', 'SCHOOL_ADMIN'].includes(u.role))
      .map((u) => ({ id: u.id as string, name: u.full_name as string, role: u.role as string }));
  const recipients = new Map<string, Set<string>>();
  let indexed = false;
  function informFamily(student: string, section: Section, title: string, link?: string) {
    if (!indexed) {
      const byCode = new Map<string, string>();
      for (const s of students) {
        recipients.set(s.id, new Set([s.user_id, s.parent_id].filter(Boolean)));
        if (s.student_id) byCode.set(s.student_id, s.id);
      }
      for (const p of db.prepare('SELECT user_id, children_ids FROM parents').all()) {
        if (!p.user_id) continue;
        try {
          const links = JSON.parse(p.children_ids);
          if (Array.isArray(links))
            for (const id of links) recipients.get(byCode.get(id) || id)?.add(p.user_id);
        } catch {
          /* Ignore malformed links. */
        }
      }
      indexed = true;
    }
    const users = recipients.get(student);
    if (!users) return 0;
    for (const id of users) notify(id, section, title, 'Open your workspace for details.', link);
    return users.size;
  }
  return {
    db,
    subjects,
    account: user,
    admin,
    teacher,
    family,
    role,
    sections,
    gate: admin || duties.includes('visitors'),
    students,
    pupils,
    ids,
    groups,
    employees,
    informFamily,
    today: schoolDay(),
    school: profile?.name || 'Scholaxys',
    year: profile?.current_academic_year || '',
  };
}
export type Context = ReturnType<typeof context>;
