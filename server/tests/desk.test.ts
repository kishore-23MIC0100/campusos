import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import type { Server } from 'node:http';
const directory = mkdtempSync(path.join(tmpdir(), 'campusos-api-test-'));
process.env.CAMPUSOS_DATA_DIR = directory;
process.env.JWT_SECRET = 'test-secret-do-not-use-in-production-0123456789';
process.env.NODE_ENV = 'test';
delete process.env.DATABASE_URL;
const { default: app } = await import('../src/index.js');
const { seedDatabase } = await import('../src/seed.js');
const { getDb } = await import('../src/db.js');
const { generateToken } = await import('../src/middleware/auth.js');
let server: Server;
let base: string;
const tokens: Record<string, string> = {};
async function call(endpoint: string, token?: string, method = 'GET', body?: unknown) {
  const response = await fetch(`${base}/api${endpoint}`, {
    method,
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  return { status: response.status, body: await response.json() };
}
before(async () => {
  await seedDatabase();
  for (const role of ['SUPER_ADMIN', 'SCHOOL_ADMIN', 'TEACHER', 'STAFF', 'STUDENT', 'PARENT']) {
    const user = getDb()
      .prepare('SELECT * FROM users WHERE role = ? AND status = ?')
      .get(role, 'APPROVED');
    tokens[role] = generateToken(user);
  }
  await new Promise<void>((resolve) => {
    server = app.listen(0, '127.0.0.1', resolve);
  });
  base = `http://127.0.0.1:${(server.address() as any).port}`;
});
after(async () => {
  await new Promise<void>((resolve) => server.close(() => resolve()));
  await getDb().close();
  rmSync(directory, { recursive: true, force: true });
});

const admin = 'SCHOOL_ADMIN',
  parent = 'PARENT',
  teacher = 'TEACHER',
  student = 'STUDENT',
  staff = 'STAFF';
async function desk(role: string, section: string, body?: object, expected = 200) {
  const result = await call('/desk/' + section, tokens[role], body ? 'POST' : 'GET', body);
  assert.equal(
    result.status,
    expected,
    role + ' ' + section + ' ' + JSON.stringify(result.body).slice(0, 200),
  );
  return result.body;
}
test('desk permissions and limited student projections for each role', async () => {
  assert.equal((await call('/desk/overview')).status, 401);
  for (const role of Object.keys(tokens)) {
    const summary = await desk(role, 'overview');
    for (const section of summary.sections) {
      const result = await desk(role, section);
      assert.ok(result.school);
      assert.ok(!JSON.stringify(result.pupils).includes('phone'));
    }
  }
  await desk(teacher, 'fees', undefined, 403);
  await desk(staff, 'resources', undefined, 403);
  await desk(student, 'admissions', undefined, 403);
  await desk(parent, 'attendance', { action: 'in' }, 403);
  await desk(parent, 'duties', { action: 'grant' }, 403);
  await desk('SUPER_ADMIN', 'wellbeing', undefined, 403);
  await desk(admin, 'fees', { action: 'unknown' }, 404);
});

test('fees store exact paise, reject duplicate/oversized payments and reconcile only matching credits', async () => {
  const issue = {
    action: 'issue',
    student: 'stu_1',
    branch: 'West',
    title: 'Tuition',
    amount: '120.25',
    due: '2026-01-10',
  };
  await desk(parent, 'fees', issue, 403);
  await desk(admin, 'fees', { ...issue, amount: '0.001' }, 400);
  await desk(admin, 'fees', { ...issue, due: '2026-02-29' }, 400);
  const { id } = await desk(admin, 'fees', issue);
  await desk(admin, 'fees', issue, 409);
  await desk(admin, 'fees', { ...issue, student: 'stu_3' });
  const payment = { action: 'payment', id, method: 'UPI', reference: 'Transfer01', amount: '20.15' };
  await desk(admin, 'fees', payment);
  await desk(admin, 'fees', { ...payment, reference: 'transfer01' }, 409);
  await desk(admin, 'fees', { ...payment, amount: '100.11', reference: 'Another' }, 400);
  await desk(admin, 'fees', { action: 'match', statement: 'TRANSFER01,20.00' }, 409);
  await desk(admin, 'fees', { action: 'match', statement: 'TRANSFER01,20.15' });
  for (const role of [student, parent]) {
    const { invoices } = await desk(role, 'fees');
    assert.equal(invoices.length, 1);
    assert.equal(invoices[0].amount, 12025);
    assert.equal(invoices[0].payments[0].matched, true);
    assert.equal(invoices[0].payments[0].amount, 2015);
    assert.equal(
      (await desk(role, 'overview')).alerts.filter((a: any) => a.detail.includes('Tuition')).length,
      1,
    );
  }
  await desk(admin, 'fees', { action: 'remind', id });
  await desk(admin, 'fees', { action: 'remind', id }, 409);
  await desk(admin, 'fees', { ...payment, amount: '100.10', reference: 'Another' });
  assert.equal((await desk(parent, 'overview')).metrics.fees, '₹0 outstanding');
});

test('admissions creates exactly one directory record after an offer', async () => {
  const lead = {
    action: 'create',
    stage: 'Enquiry',
    name: 'Kiran Rao',
    guardian: 'Test guardian',
    phone: '9999999999',
    branch: 'East',
    grade: 'Grade 8',
    followUp: '2026-12-12',
  };
  const { id } = await desk(admin, 'admissions', lead);
  const accept = { ...lead, action: 'edit', id, stage: 'Enrolled', section: 'A', admission: '2027-A01' };
  await desk(admin, 'admissions', accept, 409);
  await desk(admin, 'admissions', { ...accept, stage: 'Offered' });
  await desk(admin, 'admissions', accept);
  await desk(admin, 'admissions', accept, 409);
  assert.equal(
    getDb().prepare('SELECT * FROM students WHERE admission_no = ?').all(accept.admission).length,
    1,
  );
});
test('teachers see assigned classes, families see linked lesson summaries and can only write their own voice', async () => {
  const plan = {
    action: 'plan',
    group: 'Grade 10 A',
    topic: 'Ratios',
    subject: 'Mathematics',
    date: '2026-01-02',
  };
  await desk(teacher, 'lessons', { ...plan, group: 'Grade 7 A' }, 400);
  await desk(teacher, 'lessons', { ...plan, link: 'javascript:alert()' }, 400);
  const { id } = await desk(teacher, 'lessons', plan);
  await desk(student, 'lessons', { action: 'complete', id }, 403);
  await desk(teacher, 'lessons', {
    action: 'complete',
    id,
    recap: 'Examples',
    link: 'https://example.org/lesson',
  });
  assert.equal((await desk(student, 'lessons')).lessons[0].recap, 'Examples');
  const note = {
    action: 'reflect',
    student: 'stu_1',
    term: 'TERM_1',
    text: 'Great',
    team: 'Leading',
    initiative: 'Developing',
    communication: 'Leading',
    practice: 'Do three sums',
    peer: 'Very helpful',
  };
  await desk(teacher, 'progress', { ...note, student: 'stu_2' }, 404);
  await desk(parent, 'progress', { ...note, student: 'stu_3' }, 404);
  await desk(student, 'progress', { ...note, student: 'stu_2' }, 404);
  for (const role of [teacher, parent, student]) await desk(role, 'progress', note);
  await desk(student, 'progress', { ...note, text: 'A revision' });
  const card = await desk(student, 'progress');
  assert.equal(card.reflections.length, 3);
  assert.ok(card.scores.some((s: any) => s.percent === 98));
  assert.equal(card.reflections.filter((r: any) => r.skills).length, 1);
  assert.equal(card.reflections.find((r: any) => r.voice === 'Self').text, 'A revision');
  await desk(student, 'papers', undefined, 403);
  await desk(teacher, 'papers', {
    action: 'add',
    grade: 'Grade 10',
    subject: 'Math',
    topic: 'Ratios',
    marks: '5',
    prompt: 'Simplify 5:20',
    difficulty: 'Easy',
    bloom: 'Apply',
  });
  assert.equal((await desk(admin, 'papers')).questions.length, 0);
});
test('staff duties can be revoked, gate needs a separate host, and resources cannot be double allocated', async () => {
  const id = 'usr_demo_staff';
  await desk(admin, 'duties', { action: 'grant', staff: id, resources: 'on', visitors: 'on' });
  const issue = {
    action: 'issue',
    item: 'Introduction to maths',
    code: 'LIB01',
    category: 'Book',
    student: 'stu_1',
    due: '2099-01-01',
  };
  const loan = await desk(staff, 'resources', issue);
  await desk(staff, 'resources', { ...issue, student: 'stu_2' }, 409);
  assert.equal((await desk(parent, 'resources')).loans[0].id, loan.id);
  await desk(student, 'resources', { action: 'return', id: loan.id }, 403);
  await desk(staff, 'resources', { action: 'return', id: loan.id });
  const visit = await desk(staff, 'visitors', {
    action: 'request',
    name: 'Visitor',
    host: 'usr_teacher_1',
    purpose: 'Meeting',
  });
  const enter = { id: visit.id, action: 'On site' };
  await desk(staff, 'visitors', enter, 409);
  await desk(staff, 'visitors', { ...enter, action: 'Approved' }, 403);
  await desk(teacher, 'visitors', { ...enter, action: 'Approved' });
  await desk(teacher, 'visitors', enter, 403);
  await desk(staff, 'visitors', enter);
  await desk(staff, 'visitors', { ...enter, action: 'Departed' });
  await desk(admin, 'duties', { action: 'grant', staff: id });
  await desk(staff, 'resources', undefined, 403);
  assert.equal((await desk(staff, 'visitors')).visits.length, 0);
  await desk(staff, 'attendance', { action: 'in' });
  await desk(staff, 'attendance', { action: 'in' }, 409);
  await desk(staff, 'attendance', { action: 'out' });
  assert.ok((await desk(admin, 'attendance')).shifts[0].out);
});
test('identifiers need consent and key, withdrawals erase them and wellbeing data is restricted and encrypted', async () => {
  const identifier = { action: 'identity', student: 'stu_1', apaar: '123456789012' };
  const permission = { action: 'consent', student: 'stu_1', answer: 'Granted', purpose: 'APAAR ID' };
  delete process.env.SCHOOL_RECORD_KEY;
  await desk(admin, 'privacy', identifier, 403);
  await desk(parent, 'privacy', permission);
  await desk(admin, 'privacy', identifier, 503);
  process.env.SCHOOL_RECORD_KEY = 'ef'.repeat(32);
  process.env.SCHOOL_COUNSELLOR_IDS = 'usr_demo_staff';
  await desk(admin, 'privacy', identifier);
  await desk(parent, 'privacy', { action: 'export' }, 403);
  assert.equal((await desk(admin, 'privacy', { action: 'export' })).records[0].apaar, identifier.apaar);
  assert.equal((await desk(parent, 'privacy')).identities[0].mask, '•••• •••• 9012');
  await desk(staff, 'wellbeing', { action: 'note', student: 'stu_1', text: 'Confidential discussion' });
  assert.equal((await desk(staff, 'wellbeing?student=stu_1')).notes[0].text, 'Confidential discussion');
  assert.equal((await desk(staff, 'wellbeing')).notes.length, 0);
  for (const table of ['desk_records', 'audit_logs', 'notifications']) {
    const raw = JSON.stringify(
      getDb()
        .prepare('SELECT * FROM ' + table)
        .all(),
    );
    assert.ok(!raw.includes(identifier.apaar) && !raw.includes('Confidential discussion'));
  }
  await desk(parent, 'privacy', { ...permission, answer: 'Declined' });
  assert.equal((await desk(admin, 'privacy')).identities.length, 0);
  const request = await desk(parent, 'privacy', {
    action: 'erase',
    scope: 'Other student records',
    student: 'stu_1',
  });
  await desk(admin, 'privacy', {
    action: 'review',
    id: request.id,
    status: 'Retained',
    response: 'Reviewed',
  });
  assert.equal((await desk(parent, 'privacy')).requests[0].status, 'Retained');
  delete process.env.SCHOOL_COUNSELLOR_IDS;
  await desk(staff, 'wellbeing?student=stu_1', undefined, 403);
});
test('helpdesk replies are private and appear in the recipient inbox', async () => {
  const ticket = await desk(parent, 'help', {
    action: 'ask',
    topic: 'Term',
    message: 'What is the first day?',
  });
  assert.equal((await desk(student, 'help')).tickets.length, 0);
  await desk(admin, 'help', { id: ticket.id, action: 'reply', reply: 'Monday' });
  assert.equal((await desk(parent, 'help')).tickets[0].reply, 'Monday');
  const messages = (await call('/notifications', tokens[parent])).body.notifications;
  assert.ok(messages.some((m: any) => m.link_url === '/desk/help'));
});
test('bus events are scoped to confirmed riders and geolocation is opt-in', async () => {
  delete process.env.SCHOOL_BUS_LOCATION_ENABLED;
  const { riders, routes } = await desk(parent, 'bus');
  assert.equal(riders.length, 2);
  assert.deepEqual(
    routes.map((r: any) => r.id),
    ['rt_1'],
  );
  assert.equal((await desk(student, 'bus')).riders.length, 1);
  const event = { action: 'Picked up', student: 'stu_1', route: 'rt_1' };
  await desk(student, 'bus', event, 403);
  await desk(admin, 'bus', { ...event, action: 'Dropped off' }, 409);
  await desk(admin, 'bus', event);
  await desk(admin, 'bus', event, 409);
  await desk(admin, 'bus', { ...event, action: 'Dropped off' });
  assert.equal((await desk(parent, 'bus')).events[0].event, 'Dropped off');
  const pos = { action: 'locate', latitude: 13, longitude: 80, route: 'rt_1' };
  await desk(admin, 'bus', pos, 403);
  process.env.SCHOOL_BUS_LOCATION_ENABLED = 'true';
  await desk(admin, 'bus', { ...pos, longitude: 234 }, 400);
  await desk(admin, 'bus', pos);
  await desk(admin, 'bus', { ...pos, route: 'rt_2' });
  const { locations } = await desk(parent, 'bus');
  assert.equal(locations.length, 1);
  assert.equal(locations[0].owner, undefined);
  await desk(admin, 'bus', { route: 'rt_1', action: 'stop' });
  assert.equal((await desk(student, 'bus')).locations.length, 0);
  delete process.env.SCHOOL_BUS_LOCATION_ENABLED;
});
test('staff campus boundary validates coordinates without storing them', async () => {
  process.env.SCHOOL_CHECKIN_ZONE = '13,80,250';
  await desk(teacher, 'attendance', { action: 'in' }, 400);
  await desk(teacher, 'attendance', { action: 'in', latitude: 14, longitude: 80 }, 403);
  await desk(teacher, 'attendance', { action: 'in', latitude: 13.0001, longitude: 80 });
  assert.equal((await desk(teacher, 'attendance')).shifts[0].latitude, undefined);
  delete process.env.SCHOOL_CHECKIN_ZONE;
});
test('cover honours approved leave, name-only timetables and conflicting periods', async () => {
  const db = getDb();
  const day = '2099-01-05';
  assert.equal(new Date(day).getUTCDay(), 1);
  db.prepare(
    'INSERT INTO leave_requests (id, applicant_id, from_date, to_date, status) VALUES (?, ?, ?, ?, ?)',
  ).run('cover-leave', 'usr_teacher_1', day, day, 'APPROVED');
  db.prepare(
    'INSERT INTO timetables (id, day_of_week, start_time, end_time, teacher_name, subject, grade, section) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
  ).run('cover-test', 'Monday', '15:30', '16:15', 'Priya Nair', 'Maths', 'Grade 10', 'A');
  const section = 'cover?day=' + day;
  const slot = (await desk(admin, section)).assignments.find((p: any) => p.period === 'cover-test');
  assert.deepEqual(
    slot.candidates.map((t: any) => t.id),
    ['usr_teacher_2'],
  );
  const action = { action: 'assign', period: slot.period, teacher: 'usr_teacher_2' };
  await desk(teacher, section, action, 403);
  await desk(admin, section, action);
  await desk(admin, section, action, 409);
  assert.equal((await desk(admin, section)).covers.length, 1);
});
test('a verified parent link grants and revokes access, and a linked request reuses an enrolled profile', async () => {
  const link = { action: 'link', student: 'stu_3', account: 'usr_parent_1', confirm: 'on' };
  await desk(teacher, 'families', link, 403);
  await desk(admin, 'families', { ...link, confirm: '' }, 400);
  await desk(admin, 'families', link);
  assert.equal((await desk(parent, 'fees')).invoices.length, 2);
  await desk(admin, 'families', { ...link, action: 'unlink' });
  assert.equal((await desk(parent, 'fees')).invoices.length, 1);
  const pending = getDb()
    .prepare("SELECT * FROM users WHERE role = 'STUDENT' AND status = 'PENDING'")
    .get();
  const profile = getDb().prepare("SELECT * FROM students WHERE admission_no = '2027-A01'").get();
  await desk(admin, 'families', { ...link, account: pending.id, student: profile.id });
  const result = await call('/users/' + pending.id + '/approve', tokens[admin], 'PUT', {});
  assert.equal(result.status, 200);
  const records = getDb().prepare('SELECT * FROM students WHERE user_id = ?').all(pending.id);
  assert.equal(records.length, 1);
  assert.equal(records[0].id, profile.id);
});
test('appraisals are restricted to management and the employee', async () => {
  const review = await desk(admin, 'reviews', {
    action: 'publish',
    employee: 'usr_demo_staff',
    period: 'Term 1',
    feedback: 'Responsive',
    goal: 'Lead orientation',
  });
  assert.equal((await desk(teacher, 'reviews')).reviews.length, 0);
  await desk(parent, 'reviews', undefined, 403);
  await desk(admin, 'reviews', { id: review.id, action: 'acknowledge' }, 403);
  await desk(staff, 'reviews', { id: review.id, action: 'acknowledge' });
  assert.ok((await desk(admin, 'reviews')).reviews[0].acknowledged);
});
test('absence notifications reach linked families once and corrections follow a changed mark', async () => {
  const mark = (status: string) =>
    call('/attendance/bulk', tokens[teacher], 'POST', {
      date: '2026-04-20',
      grade: 'Grade 10',
      section: 'A',
      records: [{ studentId: 'stu_1', status }],
    });
  for (const status of ['ABSENT', 'ABSENT', 'PRESENT']) assert.equal((await mark(status)).status, 200);
  const result = await call('/notifications', tokens[parent]);
  const alerts = result.body.notifications.filter((n: any) => n.title.includes('2026-04-20'));
  assert.equal(alerts.length, 2);
  assert.ok(alerts.every((n: any) => n.link_url === '/attendance'));
});

test('week planner validates dates, protects family scope and hides event rosters', async () => {
  assert.equal((await call('/desk/planner')).status, 401);
  await desk(staff, 'planner?start=2026-02-31', undefined, 400);
  await desk(student, 'planner', { action: 'edit' }, 403);
  const when = '2030-01-07';
  const result = await call('/events', tokens[admin], 'POST', {
    title: 'Planner day',
    date: when,
    venue: 'Hall',
    description: 'At school',
    category: 'Academic',
  });
  assert.equal(result.status, 201);
  const event = (await desk(parent, 'planner?start=' + when)).items.find(
    (i: any) => i.title === 'Planner day',
  );
  assert.ok(event.event.open);
  assert.equal(
    (await call('/events/' + event.event.id + '/rsvp', tokens[parent], 'POST', {})).status,
    200,
  );
  for (const role of Object.keys(tokens)) {
    const week = await desk(role, 'planner?start=' + when);
    assert.ok(week.items.every((i: any) => i.day >= when && i.day <= '2030-01-13'));
    const item = week.items.find((i: any) => i.title === 'Planner day');
    assert.equal(item.event.joined, role === parent);
    assert.equal(JSON.stringify(week).includes('registered_users'), false);
    assert.equal(
      week.items.some((i: any) => i.kind === 'class'),
      [student, parent, teacher].includes(role),
    );
    if (role === teacher)
      assert.ok(
        week.items
          .filter((i: any) => i.kind === 'class')
          .every((i: any) => i.title === 'Mathematics'),
      );
  }
});
