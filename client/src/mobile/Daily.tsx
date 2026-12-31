import { useSearchParams } from "react-router-dom";
import { useState, type ReactNode } from "react";
import { CheckCircle2 } from "lucide-react";
import { api, type User } from "../services/api";
import { pretty } from "../pages/desk/format";
import { Load, Empty } from "./load";
import { isAdmin, type Role } from "./tools";
import { AccessibleDialog } from "../components/common/AccessibleDialog";

function Write({
  label,
  submit,
  children,
  done,
}: {
  label: string;
  submit: (fields: FormData) => Promise<unknown>;
  children?: ReactNode;
  done: () => void;
}) {
  const [error, set] = useState(""),
    [pending, busy] = useState(false);
  return (
    <form
      onSubmit={async (e) => {
        e.preventDefault();
        if (pending) return;
        const form = e.currentTarget;
        busy(true);
        set("");
        try {
          await submit(new FormData(form));
          done();
        } catch (e) {
          set((e as Error).message);
        } finally {
          busy(false);
        }
      }}
    >
      {children}
      {error && <p role="alert">{error}</p>}
      <button className="primary" disabled={pending}>
        {pending ? "Saving…" : label}
      </button>
    </form>
  );
}
const days = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
export function Timetable({ user, today }: { user: User; today: string }) {
  const [params] = useSearchParams();
  const target = params.get("date") || today;
  const [day, pick] = useState(
    new Date((isNaN(Date.parse(target)) ? today : target) + "T12:00:00").getDay(),
  );
  return (
    <Load
      id="week"
      read={() => api.getTimetable(user.role === "TEACHER" ? { teacherName: user.fullName } : {})}
    >
      {({ slots }) => {
        const list = slots
          .filter((s) => s.day_of_week === days[day])
          .sort((a, b) => a.period_index - b.period_index);
        return (
          <>
            <div className="tabs week">
              {[1, 2, 3, 4, 5, 6, 0].map((i) => (
                <button
                  key={i}
                  aria-label={days[i]}
                  aria-pressed={i === day}
                  onClick={() => pick(i)}
                >
                  {days[i].slice(0, 2)}
                </button>
              ))}
            </div>
            <h2>{days[day]}</h2>
            {!list.length && <Empty>No classes scheduled for this day.</Empty>}
            {list.map((s) => (
              <div className="box row" key={s.id}>
                <b>
                  {s.start_time}
                  <small>{s.end_time}</small>
                </b>
                <div>
                  <strong>{s.subject}</strong>
                  <p>
                    {s.grade} {s.section} · {s.room_number}
                  </p>
                  <small>{s.teacher_name}</small>
                </div>
              </div>
            ))}
          </>
        );
      }}
    </Load>
  );
}
export function Homework({ role }: { role: Role }) {
  const [params] = useSearchParams();
  const selected = params.get("id");
  const [sent, set] = useState("");
  return (
    <Load id="work" read={() => api.getHomework()}>
      {({ homework }, refresh) => (
        <>
          {!homework.length && <Empty>No homework assigned yet.</Empty>}
          {[...homework]
            .sort(
              (a, b) =>
                Number(b.id === selected) - Number(a.id === selected) ||
                Number(!!a.isSubmitted) - Number(!!b.isSubmitted) ||
                String(a.due_date).localeCompare(String(b.due_date)),
            )
            .map((h) => (
              <article key={h.id} className="box">
                <small>
                  {h.subject} · {h.grade} {h.section}
                </small>
                <h2>{h.title}</h2>
                <p>{h.description}</p>
                <strong>Due {pretty(h.due_date)}</strong>
                {role === "STUDENT" &&
                  (h.isSubmitted || sent === h.id ? (
                    <p className="feedback">
                      <CheckCircle2 size={18} />
                      Submitted
                    </p>
                  ) : (
                    <details>
                      <summary>Write an answer</summary>
                      <Write
                        label="Submit homework"
                        submit={(f) => api.submitHomework(h.id, String(f.get("answer")).trim())}
                        done={() => {
                          set(h.id);
                          refresh();
                        }}
                      >
                        <label>
                          Written response
                          <textarea name="answer" required maxLength={10000} />
                        </label>
                      </Write>
                    </details>
                  ))}
              </article>
            ))}
        </>
      )}
    </Load>
  );
}

type Pupil = {
  id: string;
  student_id: string;
  user_id?: string;
  first_name: string;
  last_name: string;
  roll_no: number;
};
type Mark = { student_id: string; status: string; remarks?: string };
function TeacherRoll({
  students,
  records,
  group,
  today,
  refresh,
}: {
  students: Pupil[];
  records: Mark[];
  group: { grade: string; section: string };
  today: string;
  refresh: () => void;
}) {
  const [draft, edit] = useState<Record<string, string>>({}),
    [review, ask] = useState(false),
    [saved, set] = useState(false);
  const old = new Map(records.map((r) => [r.student_id, r]));
  const previous = (s: Pupil) =>
    old.get(s.id) || old.get(s.student_id) || (s.user_id ? old.get(s.user_id) : undefined);
  if (!students.length) return <Empty>No students in this class.</Empty>;
  if (records.length !== students.filter((s) => previous(s)).length)
    return (
      <Empty>
        The roster changed. Review today’s register with the school office before marking.
      </Empty>
    );
  const values = students.map((s) => ({
    studentId: s.id,
    rollNo: s.roll_no,
    status: draft[s.id] || previous(s)?.status || "",
    remarks: previous(s)?.remarks || "",
  }));
  const filled = values.filter((v) => v.status).length;
  return (
    <>
      <div className="box">
        <strong>
          {filled} of {students.length} marked
        </strong>
        <button
          className="plain"
          onClick={() => {
            set(false);
            edit(Object.fromEntries(values.map((v) => [v.studentId, v.status || "PRESENT"])));
          }}
        >
          Mark remaining present
        </button>
      </div>
      {students.map((s, i) => (
        <label key={s.id} className="box row">
          <span>
            {s.roll_no}. {s.first_name} {s.last_name}
          </span>
          <select
            value={values[i].status}
            onChange={(e) => {
              set(false);
              edit({ ...draft, [s.id]: e.target.value });
            }}
          >
            <option value="" disabled>
              Mark
            </option>
            {["Present", "Absent", "Late", "Excused"].map((v) => (
              <option key={v} value={v.toUpperCase()}>
                {v}
              </option>
            ))}
          </select>
        </label>
      ))}
      {saved && (
        <p role="status" className="feedback">
          Attendance saved.
        </p>
      )}
      <button
        className="primary"
        onClick={() => ask(true)}
        disabled={filled !== students.length || !Object.keys(draft).length}
      >
        Review attendance
      </button>
      {review && (
        <AccessibleDialog title="Review attendance" onClose={() => ask(false)} className="box">
          <h2>
            {group.grade} {group.section} · {pretty(today)}
          </h2>
          <p>
            {students.length} students. This replaces today’s register. Families receive absence and
            correction notices.
          </p>
          {values
            .filter((s) => s.status !== "PRESENT")
            .map((s) => (
              <p key={s.studentId}>
                Roll {s.rollNo} · {s.status}
              </p>
            ))}
          <Write
            label="Save attendance"
            submit={() => api.submitBulkAttendance(group.grade, group.section, today, values)}
            done={() => {
              ask(false);
              set(true);
              edit({});
              refresh();
            }}
          />
          <button className="plain" onClick={() => ask(false)}>
            Go back
          </button>
        </AccessibleDialog>
      )}
    </>
  );
}
export function Roll({ user, today }: { user: User; today: string }) {
  const [query] = useSearchParams();
  const [child, choose] = useState(query.get("student") || "");
  const [index, pick] = useState(0);
  if (user.role === "TEACHER") {
    const groups = user.allottedClasses || [],
      group = groups[index];
    if (!group) return <Empty>No classes assigned. Contact your school office.</Empty>;
    return (
      <>
        <label>
          {pretty(today)}
          <select aria-label="Class" value={index} onChange={(e) => pick(+e.target.value)}>
            {groups.map((g, i) => (
              <option key={i} value={i}>
                {g.grade} {g.section}
              </option>
            ))}
          </select>
        </label>
        <Load
          key={index}
          id={String(index)}
          read={() =>
            Promise.all([api.getStudents(group), api.getAttendance({ ...group, date: today })])
          }
        >
          {([{ students }, { records }], refresh) => (
            <TeacherRoll {...{ students, records, group, today, refresh }} />
          )}
        </Load>
      </>
    );
  }
  return (
    <Load id="children" read={() => api.getStudents()}>
      {({ students }) => {
        const s = students.find((row) => row.id === child) || students[0];
        if (!s) return <Empty>No enrolment linked. Ask the school office for help.</Empty>;
        return (
          <>
            <label>
              Student
              <select value={s.id} onChange={(e) => choose(e.target.value)}>
                {students.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.first_name} {s.last_name} · {s.grade} {s.section}
                  </option>
                ))}
              </select>
            </label>
            <Load id={s.id} read={() => api.getAttendance({ studentId: s.id })}>
              {({ records, summary }) => (
                <>
                  <div className="box">
                    <h2>
                      {summary.present} present · {summary.late} late
                    </h2>
                    <p>
                      {summary.absent} absent · {summary.excused} excused
                    </p>
                  </div>
                  {!records.length && <Empty>No attendance recorded yet.</Empty>}
                  {records.map((r) => (
                    <div className="box row" key={r.id}>
                      {pretty(r.date)}
                      <strong>{r.status}</strong>
                    </div>
                  ))}
                </>
              )}
            </Load>
          </>
        );
      }}
    </Load>
  );
}

export function Leave({ role, today }: { role: Role; today: string }) {
  const admin = isAdmin(role);
  const [show, toggle] = useState(false),
    [message, set] = useState("");
  return (
    <Load id="leave" read={() => api.getLeaves()}>
      {({ leaves }, refresh) => (
        <>
          {message && (
            <p role="status" className="feedback">
              {message}
            </p>
          )}
          {!admin && (
            <button className="primary" onClick={() => toggle(!show)}>
              {show ? "Cancel" : "Request leave"}
            </button>
          )}
          {show && (
            <div className="box">
              <Write
                label="Send request"
                submit={(f) => {
                  const fromDate = String(f.get("from")),
                    toDate = String(f.get("to"));
                  return api.submitLeave({
                    fromDate,
                    toDate,
                    totalDays: 1 + (Date.parse(toDate) - Date.parse(fromDate)) / 86400000,
                    leaveType: String(f.get("type")),
                    reason: String(f.get("reason")).trim(),
                  });
                }}
                done={() => {
                  set("Leave request sent.");
                  toggle(false);
                  refresh();
                }}
              >
                <label>
                  Type
                  <select name="type">
                    {["Casual", "Sick", "Personal", "Other"].map((k) => (
                      <option key={k}>{k}</option>
                    ))}
                  </select>
                </label>
                <label>
                  From
                  <input name="from" type="date" defaultValue={today} required />
                </label>
                <label>
                  To
                  <input name="to" type="date" defaultValue={today} required />
                </label>
                <label>
                  Reason
                  <textarea required minLength={3} maxLength={2000} name="reason" />
                </label>
              </Write>
            </div>
          )}
          {!leaves.length && <Empty>No leave requests yet.</Empty>}
          {[...leaves]
            .sort(
              (a, b) =>
                Number(b.status === "PENDING") - Number(a.status === "PENDING") ||
                String(b.created_at).localeCompare(String(a.created_at)),
            )
            .map((r) => (
              <article className="box" key={r.id}>
                <small>
                  {r.leave_type} · {r.status}
                </small>
                <h2>{r.applicant_name}</h2>
                <p>
                  {pretty(r.from_date)} to {pretty(r.to_date)}
                </p>
                <p>{r.reason}</p>
                {r.reviewer_remarks && <p>{r.reviewer_remarks}</p>}
                {admin && r.status === "PENDING" && (
                  <details>
                    <summary>Review request</summary>
                    <Write
                      label="Confirm decision"
                      submit={(f) =>
                        f.get("choice") === "yes"
                          ? api.approveLeave(r.id, String(f.get("note")))
                          : api.rejectLeave(r.id, String(f.get("note")))
                      }
                      done={() => {
                        set("Decision saved.");
                        refresh();
                      }}
                    >
                      <label>
                        Decision
                        <select name="choice" defaultValue="" required>
                          <option value="" disabled>
                            Choose a decision
                          </option>
                          <option value="yes">Approve</option>
                          <option value="no">Decline</option>
                        </select>
                      </label>
                      <label>
                        Note to applicant
                        <input name="note" maxLength={500} />
                      </label>
                    </Write>
                  </details>
                )}
              </article>
            ))}
        </>
      )}
    </Load>
  );
}
