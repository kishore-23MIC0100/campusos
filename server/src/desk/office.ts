import { randomUUID } from 'node:crypto';
import {
  check,
  choice,
  date,
  DeskError,
  find,
  insert,
  rows,
  stamp,
  text,
  update,
  type Context,
  type Input,
} from './core.js';
import type { Invoice } from './types.js';

export function admissions(c: Context, b?: Input) {
  const enquiries = rows('enquiry');
  if (!b) return { enquiries };
  const stage = choice(b.stage, ['Enquiry', 'Contacted', 'Applied', 'Offered', 'Enrolled', 'Closed']);
  const next = {
    name: text(b.name, 'student name'),
    guardian: text(b.guardian, 'guardian name'),
    phone: text(b.phone, 'contact number', 24),
    grade: text(b.grade, 'grade', 40),
    branch: text(b.branch, 'branch', 60),
    followUp: date(b.followUp),
    note: text(b.note, 'note', 600, true),
    stage,
  };
  check(
    /^[+0-9() -]{7,24}$/.test(next.phone) && next.phone.replace(/\D/g, '').length >= 7,
    'Check the guardian phone number.',
    400,
  );
  if (b.action === 'create') {
    check(stage === 'Enquiry', 'New records start at enquiry.', 400);
    check(
      !enquiries.some(
        (e) =>
          e.stage !== 'Closed' &&
          e.phone === next.phone &&
          e.name.toLowerCase() === next.name.toLowerCase(),
      ),
      'This student already has an enquiry.',
      409,
    );
    return insert('enquiry', next);
  }
  choice(b.action, ['edit']);
  const item = find(enquiries, b.id);
  check(!item.enrolled, 'This enquiry is already linked to a student.', 409);
  if (stage !== 'Enrolled') return update('enquiry', item, next);
  check(c.admin);
  check(item.stage === 'Offered', 'Record an offer before enrolling the student.', 409);
  const section = text(b.section, 'section', 12).toUpperCase(),
    code = text(b.admission, 'unique admission number', 40).toUpperCase();
  check(
    !c.db
      .prepare('SELECT * FROM students')
      .all()
      .some((s) =>
        [s.admission_no, s.student_id].some(
          (id) => id?.toUpperCase() === code || id?.toUpperCase() === 'STU-' + code,
        ),
      ),
    'This admission number already exists in the directory.',
    409,
  );
  const [first, ...last] = next.name.split(/\s+/),
    id = 'stu_' + randomUUID();
  c.db
    .prepare(
      'INSERT INTO students (id, student_id, admission_no, first_name, last_name, grade, section, parent_name, parent_phone, academic_year, status, branch) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
    )
    .run(
      id,
      'STU-' + code,
      code,
      first,
      last.join(' '),
      next.grade,
      section,
      next.guardian,
      next.phone,
      c.year,
      'ACTIVE',
      next.branch,
    );
  return update('enquiry', item, { ...next, enrolled: id });
}

// Store money as integer paise. Accept plain rupee strings without float rounding.
export function paise(value: unknown) {
  const amount = text(value, 'rupee amount', 12);
  check(
    /^\d{1,8}(\.\d{1,2})?$/.test(amount),
    'Enter a positive amount with up to two decimal places.',
    400,
  );
  const [whole, part = ''] = amount.split('.');
  const cents = Number(whole) * 100 + Number(part.padEnd(2, '0'));
  check(cents > 0, 'Enter a positive amount.', 400);
  return cents;
}
export const balance = (i: Invoice) => i.amount - i.payments.reduce((total, p) => total + p.amount, 0);
export function invoices(c: Context) {
  return rows('invoice').filter((i) => c.admin || c.ids.has(i.student));
}
export function fees(c: Context, b?: Input) {
  const list = invoices(c);
  if (!b) return { invoices: list };
  check(c.admin);
  if (b.action === 'issue') {
    const student = find(c.pupils, b.student).id,
      title = text(b.title, 'fee description'),
      amount = paise(b.amount),
      due = date(b.due),
      branch = text(b.branch, 'branch', 60);
    check(
      !list.some(
        (i) => i.student === student && i.title.toLowerCase() === title.toLowerCase() && i.due === due,
      ),
      'This student already has the same charge on this due date.',
      409,
    );
    const invoice = insert('invoice', { student, title, amount, due, branch, payments: [] });
    c.informFamily(student, 'fees', 'New fee statement');
    return invoice;
  }
  if (b.action === 'match') {
    const lines = text(b.statement, 'bank statement', 30000).split(/\r?\n/);
    check(lines.length <= 500, 'Match up to 500 transactions at a time.', 400);
    const entries = new Map<string, number>();
    for (const line of lines) {
      const parts = line.split(','),
        ref = text(parts[0], 'reference', 80).toUpperCase();
      check(
        parts.length === 2 && !entries.has(ref),
        'Use one unique reference and amount per line, separated by a comma.',
        400,
      );
      entries.set(ref, paise(parts[1]));
    }
    let count = 0;
    for (const invoice of list) {
      const payments = invoice.payments.map((p) => {
        if (!p.matched && p.method !== 'Cash' && entries.get(p.reference) === p.amount) {
          count++;
          return { ...p, matched: true };
        }
        return p;
      });
      if (payments.some((p, n) => p !== invoice.payments[n])) update('invoice', invoice, { payments });
    }
    check(count, 'No new matches. Check references and amounts against unreconciled receipts.', 409);
    return { id: 'statement', message: count + ' of ' + lines.length + ' transactions newly matched.' };
  }
  const item = find(list, b.id);
  check(balance(item) > 0, 'This invoice is fully paid.', 409);
  if (b.action === 'remind') {
    check(item.reminded !== c.today, 'A reminder has already been issued today.', 409);
    check(
      c.informFamily(item.student, 'fees', 'Fee balance reminder') > 0,
      'Link a family or student account before sending a reminder.',
      409,
    );
    return update('invoice', item, { reminded: c.today });
  }
  choice(b.action, ['payment']);
  const method = choice(b.method, ['UPI', 'Bank transfer', 'Net banking', 'Card', 'Cash']);
  const reference = text(b.reference, 'transaction or voucher number', 80).toUpperCase();
  check(
    !list.some((i) => i.payments.some((p) => p.reference === reference)),
    'This payment reference is already recorded.',
    409,
  );
  const amount = paise(b.amount);
  if (amount > balance(item)) throw new DeskError('The payment exceeds the outstanding balance.');
  const payment = { ...stamp(), amount, date: c.today, reference, method, matched: method === 'Cash' };
  c.informFamily(item.student, 'fees', 'Fee receipt available');
  return update('invoice', item, { payments: [...item.payments, payment] });
}
