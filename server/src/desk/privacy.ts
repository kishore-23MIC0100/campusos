import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto';
import { check, choice, find, insert, rows, text, update, type Context, type Input } from './core.js';
import { logAudit } from '../middleware/auth.js';

const secret = () => process.env.SCHOOL_RECORD_KEY || '';
function key() {
  check(
    /^[a-f\d]{64}$/i.test(secret()),
    'The school must configure a record encryption key first.',
    503,
  );
  return Buffer.from(secret(), 'hex');
}
function encrypt(value: string, scope: string) {
  const iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', key(), iv);
  cipher.setAAD(Buffer.from(scope));
  const content = Buffer.concat([cipher.update(value, 'utf8'), cipher.final()]);
  return Buffer.concat([iv, cipher.getAuthTag(), content]).toString('base64');
}
function decrypt(value: string, scope: string) {
  const data = Buffer.from(value, 'base64');
  const cipher = createDecipheriv('aes-256-gcm', key(), data.subarray(0, 12));
  cipher.setAuthTag(data.subarray(12, 28));
  cipher.setAAD(Buffer.from(scope));
  return Buffer.concat([cipher.update(data.subarray(28)), cipher.final()]).toString('utf8');
}
export function privacy(c: Context, b?: Input) {
  const consents = rows('consent').filter((r) => c.ids.has(r.student)),
    requests = rows('erasure').filter((r) => c.ids.has(r.student));
  const identities = rows('identity').filter((r) => c.ids.has(r.student));
  const configured = /^[a-f\d]{64}$/i.test(secret());
  if (!b) return { consents, requests, identities: identities.map(({ cipher, ...i }) => i), configured };
  if (b.action === 'review') {
    check(c.admin);
    const item = find(requests, b.id);
    check(item.status === 'Pending', 'This request was already reviewed.', 409);
    const status = choice(b.status, ['Completed', 'Retained']);
    const response = text(b.response, 'response', 600);
    if (status === 'Completed' && item.scope === 'APAAR ID') removeId(c, item.student);
    return update('erasure', item, { status, response });
  }
  if (b.action === 'export') {
    check(c.admin);
    const records = identities
      .filter((i) =>
        consents.some(
          (s) => s.student === i.student && s.purpose === 'APAAR ID' && s.answer === 'Granted',
        ),
      )
      .map((i) => ({ student: i.student, apaar: decrypt(i.cipher, 'apaar:' + i.student) }));
    return { id: 'identities', records };
  }
  const student = find(c.pupils, b.student).id;
  if (b.action === 'identity') {
    check(c.admin);
    check(
      consents.some((s) => s.student === student && s.purpose === 'APAAR ID' && s.answer === 'Granted'),
      'The parent must grant consent before storing an identifier.',
      403,
    );
    const identifier = text(b.apaar, 'APAAR ID', 12);
    check(/^\d{12}$/.test(identifier), 'Enter 12 digits.', 400);
    const fields = {
      student,
      cipher: encrypt(identifier, 'apaar:' + student),
      mask: '•••• •••• ' + identifier.slice(-4),
    };
    const prior = identities.find((i) => i.student === student);
    return prior ? update('identity', prior, fields) : insert('identity', fields);
  }
  check(c.role === 'PARENT');
  if (b.action === 'erase') {
    const scope = choice(b.scope, ['APAAR ID', 'Other student records']);
    check(
      !requests.some((r) => r.student === student && r.scope === scope && r.status === 'Pending'),
      'This request is already under review.',
      409,
    );
    return insert('erasure', { student, scope, status: 'Pending' });
  }
  choice(b.action, ['consent']);
  const purpose = choice(b.purpose, ['APAAR ID', 'School publicity', 'Messaging reminders']),
    answer = choice(b.answer, ['Granted', 'Declined']);
  const existing = consents.find((s) => s.student === student && s.purpose === purpose);
  if (purpose === 'APAAR ID' && answer === 'Declined') removeId(c, student);
  const fields = { student, purpose, answer, updated: c.today };
  return existing ? update('consent', existing, fields) : insert('consent', fields);
}
function removeId(c: Context, student: string) {
  const identity = rows('identity').find((i) => i.student === student);
  if (identity)
    c.db.prepare('DELETE FROM desk_records WHERE kind = ? AND id = ?').run('identity', identity.id);
}

export function wellbeing(c: Context, b?: Input, studentId?: string) {
  const student = studentId ? find(c.pupils, studentId).id : '';
  if (!b) {
    if (!student) return { notes: [] };
    const notes = rows('note')
      .filter((n) => n.student === student)
      .map(({ cipher, ...note }) => ({ ...note, text: decrypt(cipher, 'care:' + student) }));
    logAudit(
      c.account.id,
      c.account.fullName,
      c.role,
      'WELLBEING_READ',
      'WELLBEING',
      student,
      'Opened confidential record.',
    );
    return { notes };
  }
  choice(b.action, ['note']);
  const pupil = find(c.pupils, b.student).id;
  return insert('note', {
    student: pupil,
    author: c.account.fullName,
    cipher: encrypt(text(b.text, 'note', 1800), 'care:' + pupil),
  });
}
