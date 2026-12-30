import { randomUUID } from 'node:crypto';
import { accessibleStudents } from '../middleware/access.js';
import {
  check,
  choice,
  find,
  insert,
  notify,
  rows,
  text,
  update,
  type Context,
  type Input,
} from './core.js';

export function families(c: Context, b?: Input) {
  const db = c.db;
  const users = db
    .prepare('SELECT id, full_name, email, role, status, student_id FROM users')
    .all()
    .filter(
      (u) =>
        (u.role === 'PARENT' && u.status === 'APPROVED') ||
        (u.role === 'STUDENT' && ['APPROVED', 'PENDING'].includes(u.status)),
    );
  if (!b) {
    const attached = new Map<string, string[]>();
    const byCode = new Map<string, string>();
    for (const s of c.students) {
      if (s.student_id) byCode.set(s.student_id, s.id);
      for (const account of [s.user_id, s.parent_id])
        if (account) {
          const ids = attached.get(account) || [];
          ids.push(s.id);
          attached.set(account, ids);
        }
    }
    const parents = db.prepare('SELECT * FROM parents').all();
    const byUser = new Map(parents.filter((p) => p.user_id).map((p) => [p.user_id, p]));
    const unlinked = new Map(parents.filter((p) => !p.user_id).map((p) => [p.email, p]));
    const accounts = users.map((u) => {
      const linked = new Set(attached.get(u.id) || []);
      if (u.role === 'PARENT') {
        const profile = byUser.get(u.id) || unlinked.get(u.email);
        try {
          const codes = JSON.parse(profile?.children_ids || '[]');
          if (Array.isArray(codes)) for (const code of codes) linked.add(byCode.get(code) || code);
        } catch {
          /* Ignore malformed links. */
        }
      }
      return {
        id: u.id,
        name: u.full_name + ' · ' + u.email,
        role: u.role,
        status: u.status,
        linked: [...linked],
      };
    });
    return { accounts };
  }
  const action = choice(b.action, ['link', 'unlink']);
  const account = find(users, b.account),
    student = find(c.students, b.student);
  check(
    b.confirm === 'on',
    'Confirm that the account identity and family relationship have been verified.',
    400,
  );
  if (account.role === 'STUDENT') {
    check(
      action === 'link' && !student.user_id && !c.students.some((s) => s.user_id === account.id),
      'Existing student accounts cannot be reassigned here.',
      409,
    );
    check(
      student.student_id &&
        !users.some(
          (u) =>
            u.id !== account.id &&
            u.role === 'STUDENT' &&
            u.status === 'APPROVED' &&
            u.student_id === student.student_id,
        ),
      'This student code is already in use.',
      409,
    );
    db.prepare('UPDATE students SET user_id = ? WHERE id = ?').run(account.id, student.id);
    db.prepare('UPDATE users SET student_id = ?, admission_no = ?, grade_section = ? WHERE id = ?').run(
      student.student_id,
      student.admission_no,
      student.grade + student.section,
      account.id,
    );
  } else {
    const profile =
      db.prepare('SELECT * FROM parents WHERE user_id = ?').get(account.id) ||
      db
        .prepare('SELECT * FROM parents WHERE email = ?')
        .all(account.email)
        .find((p) => !p.user_id);
    const children = new Set((accessibleStudents(account, db) || []).map((s) => s.id));
    if (action === 'link') children.add(student.id);
    else {
      check(children.has(student.id), 'This account is not linked to the student.', 409);
      children.delete(student.id);
      if (student.parent_id === account.id)
        db.prepare('UPDATE students SET parent_id = ? WHERE id = ?').run(null, student.id);
    }
    const links = JSON.stringify([...children]);
    if (profile)
      db.prepare('UPDATE parents SET user_id = ?, children_ids = ? WHERE id = ?').run(
        account.id,
        links,
        profile.id,
      );
    else {
      const [first, ...last] = String(account.full_name).split(' ');
      db.prepare(
        'INSERT INTO parents (id, user_id, first_name, last_name, email, children_ids) VALUES (?, ?, ?, ?, ?, ?)',
      ).run(randomUUID(), account.id, first, last.join(' '), account.email, links);
    }
  }
  return { id: student.id + '/' + account.id };
}
export function reviews(c: Context, b?: Input) {
  const employees = c.admin
    ? c
        .employees()
        .filter((e) => ['STAFF', 'TEACHER'].includes(e.role))
        .map(({ id, name }) => ({ id, name }))
    : [];
  const reviews = rows('review').filter((r) => c.admin || r.employee === c.account.id);
  if (!b) return { employees, reviews };
  if (b.action === 'acknowledge') {
    const review = find(reviews, b.id);
    check(c.account.id === review.employee && !review.acknowledged);
    return update('review', review, { acknowledged: c.today });
  }
  check(c.admin);
  choice(b.action, ['publish']);
  const person = find(employees, b.employee);
  const period = text(b.period, 'review period', 60);
  check(
    !reviews.some((r) => r.employee === person.id && r.period === period),
    'This period has already been reviewed.',
    409,
  );
  const review = insert('review', {
    employee: person.id,
    name: person.name,
    period,
    feedback: text(b.feedback, 'feedback', 1000),
    goal: text(b.goal, 'goal', 600),
  });
  notify(person.id, 'reviews', 'New staff appraisal', 'A review is available for your acknowledgement.');
  return review;
}
