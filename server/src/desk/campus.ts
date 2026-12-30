import {
  check,
  choice,
  date,
  find,
  insert,
  notify,
  rows,
  text,
  update,
  type Context,
  type Input,
} from './core.js';

export function duties(c: Context, b?: Input) {
  const grants = rows('duty');
  const staff = c
    .employees()
    .filter((u) => u.role === 'STAFF')
    .map(({ id, name }) => ({ id, name, duties: grants.find((d) => d.staff === id)?.duties || [] }));
  if (!b) return { staff };
  choice(b.action, ['grant']);
  const person = find(staff, b.staff);
  const duties = ['admissions', 'resources', 'visitors', 'bus'].filter((key) => b[key] === 'on');
  const prior = grants.find((d) => d.staff === person.id);
  return prior ? update('duty', prior, { duties }) : insert('duty', { staff: person.id, duties });
}

export function shifts(c: Context, b?: Input) {
  const shifts = rows('shift').filter((s) => c.admin || s.owner === c.account.id);
  if (!b) return { shifts, geofenced: Boolean(process.env.SCHOOL_CHECKIN_ZONE) };
  const current = shifts.find((s) => s.day === c.today && s.owner === c.account.id);
  if (b.action === 'in') {
    if (process.env.SCHOOL_CHECKIN_ZONE) {
      const [lat, lng, radius] = process.env.SCHOOL_CHECKIN_ZONE.split(',').map(Number);
      check(
        Math.abs(lat) <= 90 && Math.abs(lng) <= 180 && radius > 0 && radius <= 5000,
        'Ask the office to check the campus location settings.',
        503,
      );
      const { latitude, longitude } = coordinates(b);
      const rad = Math.PI / 180;
      const h =
        Math.sin(((latitude - lat) * rad) / 2) ** 2 +
        Math.cos(lat * rad) * Math.cos(latitude * rad) * Math.sin(((longitude - lng) * rad) / 2) ** 2;
      check(
        12742000 * Math.asin(Math.sqrt(Math.min(1, h))) <= radius,
        'Check in from within the campus boundary.',
        403,
      );
    }
    check(!current, 'You have already checked in today.', 409);
    return insert('shift', { owner: c.account.id, name: c.account.fullName, day: c.today });
  }
  choice(b.action, ['out']);
  check(current && !current.out, 'You have no open shift today.', 409);
  return update('shift', current, { out: new Date().toISOString() });
}

export function visitors(c: Context, b?: Input) {
  const visits = rows('visit').filter((v) => c.gate || v.host === c.account.id);
  const hosts = c.gate ? c.employees().map(({ name, id }) => ({ id, name })) : [];
  if (!b) return { visits, hosts, gate: c.gate };
  if (b.action === 'request') {
    check(c.gate);
    const host = find(hosts, b.host);
    check(host.id !== c.account.id, 'The host and gate operator must be different people.', 400);
    const visit = insert('visit', {
      name: text(b.name, 'visitor name'),
      purpose: text(b.purpose, 'purpose', 200),
      host: host.id,
      hostName: host.name,
      status: 'Pending',
      date: c.today,
    });
    notify(host.id, 'visitors', 'Visitor awaiting approval', 'Review the request at the gate.');
    return visit;
  }
  const item = find(visits, b.id);
  const action = choice(b.action, ['Approved', 'Declined', 'On site', 'Departed']);
  if (action === 'Approved' || action === 'Declined') {
    check(item.host === c.account.id);
    check(item.status === 'Pending' && item.date === c.today, 'This request is no longer pending.', 409);
    return update('visit', item, { status: action });
  }
  check(c.gate);
  const entering = action === 'On site';
  check(
    entering ? item.status === 'Approved' && item.date === c.today : item.status === 'On site',
    'This pass is expired or has changed. Refresh and try again.',
    409,
  );
  return update('visit', item, {
    status: action,
    [entering ? 'entry' : 'exit']: new Date().toISOString(),
  });
}

export function resources(c: Context, b?: Input) {
  const loans = rows('loan').filter((l) => !c.family || c.ids.has(l.student));
  if (!b) return { loans };
  check(!c.family);
  if (b.action === 'return') {
    const loan = find(loans, b.id);
    check(!loan.returned, 'This item was already returned.', 409);
    return update('loan', loan, { returned: c.today });
  }
  choice(b.action, ['issue']);
  const student = find(c.pupils, b.student).id,
    category = choice(b.category, ['Book', 'Equipment', 'Uniform', 'Hostel bed']);
  const code = text(b.code, 'asset or bed number', 60).toUpperCase(),
    due = date(b.due);
  check(!loans.some((l) => !l.returned && l.code === code), 'This asset is already allocated.', 409);
  check(due >= c.today, 'Choose a return date from today onwards.', 400);
  check(
    category !== 'Hostel bed' ||
      !loans.some((l) => !l.returned && l.student === student && l.category === category),
    'Release the student’s current bed first.',
    409,
  );
  const loan = insert('loan', { category, item: text(b.item, 'item name or room'), student, code, due });
  c.informFamily(student, 'resources', 'New resource allocation');
  return loan;
}

export function help(c: Context, b?: Input) {
  const tickets = rows('ticket').filter((t) => c.admin || t.author === c.account.id);
  if (!b) return { tickets };
  if (b.action === 'ask') {
    const ticket = insert('ticket', {
      author: c.account.id,
      name: c.account.fullName,
      topic: text(b.topic, 'topic'),
      message: text(b.message, 'message', 1200),
    });
    for (const user of c.employees().filter((u) => u.role.endsWith('_ADMIN')))
      notify(user.id, 'help', 'New help request', 'Review the question in the help desk.');
    return ticket;
  }
  check(c.admin);
  choice(b.action, ['reply']);
  const ticket = find(tickets, b.id);
  check(!ticket.answered, 'A reply has already been sent.', 409);
  const reply = text(b.reply, 'reply', 1200);
  notify(ticket.author, 'help', 'The school replied', 'Read the response in the help desk.');
  return update('ticket', ticket, { reply, answered: c.today });
}

function coordinates(b: Input) {
  const { latitude, longitude } = b;
  check(
    typeof latitude === 'number' &&
      Math.abs(latitude) <= 90 &&
      typeof longitude === 'number' &&
      Math.abs(longitude) <= 180,
    'A valid device position is required.',
    400,
  );
  return { latitude, longitude };
}
export function bus(c: Context, b?: Input) {
  const byId = new Map<string, (typeof c.pupils)[number]>();
  c.students.forEach((s, i) => {
    for (const id of [s.id, s.student_id, s.user_id]) if (id) byId.set(id, c.pupils[i]);
  });
  const riders = c.db
    .prepare('SELECT * FROM transport_allocations')
    .all()
    .flatMap((a) => {
      const s = byId.get(a.student_id);
      // Ignore legacy allocations with mismatched names until the office re-links them.
      if (!s || s.name.toLowerCase() !== String(a.student_name).trim().toLowerCase()) return [];
      return [{ id: s.id, name: s.name, route: String(a.route_id), stop: String(a.stop_name) }];
    });
  const allowed = new Set(riders.map((r) => r.route));
  const routes = c.db
    .prepare('SELECT * FROM transport_routes')
    .all()
    .filter((r) => !c.family || allowed.has(r.id))
    .map((r) => ({ id: String(r.id), name: r.route_number + ' · ' + r.route_name }));
  const events = rows('journey').filter(
    (e) => e.day === c.today && c.ids.has(e.student) && (!c.family || allowed.has(e.route)),
  );
  const enabled = process.env.SCHOOL_BUS_LOCATION_ENABLED === 'true';
  const points = rows('location');
  const fresh = (seen: string) => Date.now() - Date.parse(seen) < 120000;
  const locations = enabled
    ? points
        .filter((p) => fresh(p.seen) && routes.some((r) => r.id === p.route))
        .map(({ owner, ...point }) => point)
    : [];
  if (!b) return { routes, riders, events, locations, enabled, operator: !c.family };
  check(!c.family);
  const route = find(routes, b.route).id;
  if (b.action === 'locate' || b.action === 'stop') {
    const old = points.find((p) => p.route === route);
    check(
      !old || old.owner === c.account.id || !fresh(old.seen) || (c.admin && b.action === 'stop'),
      'Another operator is sharing this route.',
      409,
    );
    if (b.action === 'stop') {
      if (old)
        c.db.prepare('DELETE FROM desk_records WHERE kind = ? AND id = ?').run('location', old.id);
      return { id: route };
    }
    check(enabled);
    const fields = { route, ...coordinates(b), owner: c.account.id, seen: new Date().toISOString() };
    return old ? update('location', old, fields) : insert('location', fields);
  }
  const event = choice(b.action, ['Picked up', 'Dropped off']);
  const rider = find(
    riders.filter((r) => r.route === route),
    b.student,
  );
  const latest = events.find((e) => e.student === rider.id && e.route === route);
  check(
    (latest?.event === 'Picked up') === (event === 'Dropped off'),
    'This ride status has changed. Refresh the register.',
    409,
  );
  c.informFamily(rider.id, 'bus', 'School bus · ' + event);
  return insert('journey', { student: rider.id, route, day: c.today, event });
}
