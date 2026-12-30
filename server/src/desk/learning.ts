import {
  check,
  choice,
  date,
  find,
  insert,
  rows,
  text,
  update,
  notify,
  group,
  type Context,
  type Input,
} from './core.js';
import type { Score, Assignment } from './types.js';

function url(value: unknown) {
  const link = text(value, 'class link', 500, true);
  if (!link) return '';
  check(
    URL.canParse(link) &&
      new URL(link).protocol === 'https:' &&
      !new URL(link).username &&
      !new URL(link).password,
    'Use an HTTPS class link without credentials.',
    400,
  );
  return new URL(link).href;
}
export function visibleLessons(c: Context) {
  return rows('lesson').filter((l) => c.admin || c.groups.includes(l.group));
}
export function lessons(c: Context, b?: Input) {
  const lessons = visibleLessons(c);
  if (!b) return { lessons, groups: c.groups };
  check(c.teacher || c.admin);
  if (b.action === 'plan') {
    return insert('lesson', {
      group: choice(b.group, c.groups),
      subject: text(b.subject, 'subject', 60),
      topic: text(b.topic, 'lesson topic', 250),
      date: date(b.date),
      link: url(b.link),
      author: c.account.id,
      teacher: c.account.fullName,
    });
  }
  choice(b.action, ['complete']);
  const item = find(lessons, b.id);
  check(c.admin || item.author === c.account.id);
  check(!item.covered, 'This lesson is already covered.', 409);
  return update('lesson', item, {
    covered: c.today,
    recap: text(b.recap, 'lesson summary', 800),
    link: url(b.link),
  });
}

export function progress(c: Context, b?: Input) {
  const reflections = rows('reflection').filter((r) => c.ids.has(r.student));
  const terms = new Set(['TERM_1', 'TERM_2', 'TERM_3']);
  const byId = new Map<string, string>();
  for (const s of c.students)
    for (const id of [s.id, s.student_id, s.user_id]) if (id) byId.set(id, s.id);
  const scores: Score[] = [];
  for (const r of c.db.prepare('SELECT * FROM performance_records').all()) {
    const student = byId.get(r.student_id);
    if (
      !student ||
      !(r.max_marks > 0) ||
      r.marks_obtained == null ||
      !Number.isFinite(Number(r.marks_obtained))
    )
      continue;
    const term = String(r.term || 'TERM_1');
    terms.add(term);
    scores.push({
      student,
      term,
      subject: r.subject,
      percent: Math.round((r.marks_obtained / r.max_marks) * 1000) / 10,
    });
  }
  if (!b) return { reflections, scores, terms: [...terms] };
  choice(b.action, ['reflect']);
  const student = find(c.pupils, b.student).id,
    term = choice(b.term, [...terms]);
  const educator = c.teacher || c.admin;
  const voice = educator ? 'Teacher' : c.role === 'PARENT' ? 'Parent' : 'Self';
  const ratings = ['Emerging', 'Developing', 'Independent', 'Leading'];
  const fields = educator
    ? {
        peer: text(b.peer, 'peer feedback', 500, true),
        practice: text(b.practice, 'practice goal', 500),
        skills: [b.team, b.communication, b.initiative].map((s) => choice(s, ratings)),
      }
    : {};
  const patch = {
    student,
    term,
    voice,
    author: c.account.id,
    text: text(b.text, 'reflection', 1000),
    ...fields,
  };
  const existing = reflections.find(
    (r) => r.author === c.account.id && r.term === term && r.student === student,
  );
  if (educator) c.informFamily(student, 'progress', 'Updated progress card');
  return existing ? update('reflection', existing, patch) : insert('reflection', patch);
}

export function papers(c: Context, b?: Input) {
  const questions = rows('question').filter((q) => q.author === c.account.id);
  if (!b) return { questions };
  choice(b.action, ['add']);
  const marks = Number(b.marks);
  check(
    Number.isInteger(marks) && marks > 0 && marks <= 100,
    'Marks must be a whole number between 1 and 100.',
    400,
  );
  const prompt = text(b.prompt, 'question', 1500);
  const subject = text(b.subject, 'subject', 60),
    grade = text(b.grade, 'grade', 30);
  check(
    !questions.some((q) => q.grade === grade && q.subject === subject && q.prompt === prompt),
    'This question is already in your bank.',
    409,
  );
  return insert('question', {
    author: c.account.id,
    grade,
    subject,
    topic: text(b.topic, 'topic'),
    prompt,
    difficulty: choice(b.difficulty, ['Easy', 'Moderate', 'Challenging']),
    bloom: choice(b.bloom, ['Remember', 'Understand', 'Apply', 'Analyse', 'Evaluate', 'Create']),
    marks,
  });
}

export function cover(c: Context, b?: Input, day = c.today) {
  const weekday = new Date(date(day) + 'T12:00:00Z').toLocaleDateString('en-US', {
    weekday: 'long',
    timeZone: 'UTC',
  });
  // Older timetables only recorded names. Resolve a unique staff profile, never guess between namesakes.
  const faculty = c.db.prepare('SELECT * FROM teachers').all();
  const teacherUsers = c.employees().filter((u) => u.role === 'TEACHER');
  const timetable = c.db
    .prepare('SELECT * FROM timetables WHERE day_of_week = ?')
    .all(weekday)
    .map((slot) => {
      const name = String(slot.teacher_name).trim().toLowerCase();
      const candidates = new Set(
        [
          ...faculty
            .filter((p) =>
              [p.full_name, p.first_name + ' ' + p.last_name].some(
                (n) => n?.trim().toLowerCase() === name,
              ),
            )
            .map((p) => p.user_id),
          ...teacherUsers.filter((p) => p.name.toLowerCase() === name).map((p) => p.id),
        ].filter(Boolean),
      );
      return { ...slot, teacher_id: candidates.size === 1 ? [...candidates][0] : slot.teacher_id };
    });
  const away = new Set(
    c.db
      .prepare("SELECT * FROM leave_requests WHERE status = 'APPROVED'")
      .all()
      .filter((l) => l.from_date <= day && day <= l.to_date)
      .map((l) => l.applicant_id),
  );
  const covers = rows('cover').filter((s) => s.day === day);
  const teachers = c.employees().filter((p) => p.role === 'TEACHER' && !away.has(p.id));
  const overlaps = (a: any, b: any) =>
    a.start_time && b.start_time && a.end_time && b.end_time
      ? a.start_time < b.end_time && b.start_time < a.end_time
      : a.period_index === b.period_index;
  const assignments: Assignment[] = c.admin
    ? timetable
        .filter((p) => away.has(p.teacher_id) && !covers.some((s) => s.period === p.id))
        .map((p) => ({
          period: p.id,
          label: p.start_time + ' – ' + p.end_time,
          group: group(p),
          subject: p.subject,
          teacher: p.teacher_name,
          candidates: teachers
            .filter(
              (t) =>
                !timetable.some(
                  (slot) =>
                    overlaps(slot, p) &&
                    (slot.teacher_id === t.id ||
                      covers.some((s) => s.teacher === t.id && s.period === slot.id)),
                ),
            )
            .map(({ id, name }) => ({ id, name })),
        }))
    : [];
  if (!b)
    return { day, assignments, covers: covers.filter((s) => c.admin || s.teacher === c.account.id) };
  check(c.admin);
  choice(b.action, ['assign']);
  check(day >= c.today, 'Select today or a future date.', 400);
  const slot = assignments.find((p) => p.period === b.period);
  check(slot, 'That lesson is no longer awaiting cover.', 409);
  const teacher = find(slot.candidates, b.teacher);
  notify(teacher.id, 'cover', 'Cover assigned', day + ' · ' + slot.group + ' · ' + slot.label);
  return insert('cover', {
    day,
    period: slot.period,
    teacher: teacher.id,
    name: teacher.name,
    subject: slot.subject + ' · ' + slot.label,
    group: slot.group,
  });
}
