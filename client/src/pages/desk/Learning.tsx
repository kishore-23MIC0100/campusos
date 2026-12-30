import { useState } from "react";
import { useSearchParams } from "react-router-dom";
import { Link } from "react-router-dom";
import { ExternalLink } from "lucide-react";
import { Field, Form, Note, Panel, Stats, Empty, Select, Print, Tag, type Props } from "./kit";
import { pretty, pupilOptions, options, unique } from "./format";

const skillNames = ["Teamwork", "Communication", "Initiative"];
export function Progress({ data: d, save }: Props<"progress">) {
  const [selected, pick] = useState(""),
    [term, change] = useState(d.terms[0]);
  const pupil = d.pupils.find((s) => s.id === selected) || d.pupils[0];
  if (!pupil) return <Empty>No students are linked to this account or class.</Empty>;
  const educator = d.admin || d.role === "TEACHER";
  const records = d.scores.filter((s) => s.student === pupil.id && s.term === term);
  const subjects = unique(records.map((s) => s.subject))
    .map((subject) => {
      const marks = records.filter((s) => s.subject === subject);
      return { subject, score: marks.reduce((sum, s) => sum + s.percent, 0) / marks.length };
    })
    .sort((a, b) => a.score - b.score);
  const reflections = d.reflections.filter((r) => r.student === pupil.id && r.term === term);
  const own = reflections.find((r) => r.author === d.user);
  const goal = subjects[0]
    ? "Review " +
      subjects[0].subject +
      " with three practice questions. Explain one solution in your own words."
    : "";
  const card = (
    <div className="desk-card">
      <div>
        <h2>{pupil.name}</h2>
        <p>
          {pupil.group} · {pupil.code} · {term.replaceAll("_", " ")}
        </p>
      </div>
      <h3>Subject averages</h3>
      {subjects.map(({ subject, score }) => (
        <div className="desk-subject" key={subject}>
          <span>{subject}</span>
          <meter min={0} max={100} value={score} aria-label={subject} />
          <strong>{score.toFixed(1)}%</strong>
        </div>
      ))}
      {!subjects.length && <p>No results have been recorded for this term.</p>}
      <h3>Reflections & goals</h3>
      {reflections.map((r) => (
        <section key={r.id}>
          <h4>{r.voice === "Self" ? "Student" : r.voice}</h4>
          <p>{r.text}</p>
          {r.skills && (
            <div className="desk-actions">
              {r.skills.map((level, n) => (
                <Tag key={n}>
                  {skillNames[n]} · {level}
                </Tag>
              ))}
            </div>
          )}
          {r.peer && (
            <>
              <h4>Peer feedback shared by the teacher</h4>
              <p>{r.peer}</p>
            </>
          )}
          {r.practice && (
            <>
              <h4>Next practice goal</h4>
              <p>{r.practice}</p>
            </>
          )}
        </section>
      ))}
      {!reflections.length && <p>Be the first to share a reflection for this term.</p>}
    </div>
  );
  return (
    <>
      <div className="desk-toolbar">
        <div className="desk-actions">
          <Select label="Student" value={pupil.id} set={pick}>
            {pupilOptions(d.pupils)}
          </Select>
          <Select label="Term" value={term} set={change}>
            {options(d.terms)}
          </Select>
        </div>
        <div className="desk-actions">
          <Print>
            <h1>{d.school}</h1>
            <p>Holistic progress card</p>
            {card}
          </Print>
          <Form
            key={pupil.id + term}
            primary
            title={own ? "Edit reflection" : "Add reflection"}
            submit="Share on card"
            trigger={own ? "Edit reflection" : "Add reflection"}
            save={save}
            action="reflect"
            extra={{ student: pupil.id, term }}
          >
            <p className="wide">
              Shared with {pupil.name}, their linked family and educators. Leave out sensitive
              or identifying details about other students.
            </p>
            <Note
              label={
                educator
                  ? "Strengths and areas to work on"
                  : d.role === "PARENT"
                    ? "What have you noticed at home?"
                    : "What did you learn and what could you improve?"
              }
              name="text"
              value={own?.text}
              max={1000}
            />
            {educator && (
              <>
                {skillNames.map((label, i) => (
                  <label key={label}>
                    {label}
                    <select
                      required
                      name={["team", "communication", "initiative"][i]}
                      defaultValue={own?.skills?.[i] || ""}
                    >
                      <option value="">Choose a level</option>
                      {options(["Emerging", "Developing", "Independent", "Leading"])}
                    </select>
                  </label>
                ))}
                <Note
                  name="peer"
                  label="Peer feedback from class (optional)"
                  value={own?.peer}
                  optional
                  max={500}
                />
                {goal && !own?.practice && (
                  <p className="wide">
                    Suggested from the lowest subject average. Review and personalise before
                    sharing.
                  </p>
                )}
                <Note
                  name="practice"
                  label="Practice goal"
                  value={own?.practice || goal}
                  max={500}
                />
              </>
            )}
          </Form>
        </div>
      </div>
      <Panel
        title="Holistic progress card"
        aside={
          <Link className="workspace-secondary" to="/performance">
            View results
          </Link>
        }
      >
        {card}
      </Panel>
    </>
  );
}
export function Lessons({ data: d, save }: Props<"lessons">) {
  const [group, pick] = useState(""),
    [status, set] = useState("");
  const teacher = d.admin || d.role === "TEACHER";
  const all = d.lessons.filter((l) => !group || l.group === group);
  const planned = all.filter((l) => !l.covered);
  const items = all
    .filter(
      (l) =>
        !status ||
        (status === "Covered"
          ? l.covered
          : status === "Delayed"
            ? !l.covered && l.date < d.today
            : !l.covered),
    )
    .sort((a, b) => Number(!!a.covered) - Number(!!b.covered) || a.date.localeCompare(b.date));
  return (
    <>
      <div className="desk-toolbar">
        <div className="desk-actions">
          <Select label="Class" value={group} set={pick}>
            <option value="">All classes</option>
            {options(d.groups)}
          </Select>
          <Select label="Status" value={status} set={set}>
            <option value="">All lessons</option>
            {options(["Planned", "Delayed", "Covered"])}
          </Select>
        </div>
        {teacher && (
          <Form
            title="Plan lesson"
            submit="Save plan"
            save={save}
            action="plan"
            primary
            disabled={!d.groups.length}
          >
            <label>
              Class
              <select name="group" defaultValue={group || d.groups[0]}>
                {options(d.groups)}
              </select>
            </label>
            <Field label="Subject" name="subject" maxLength={60} />
            <Field label="Topic" name="topic" maxLength={250} />
            <Field label="Planned date" name="date" type="date" defaultValue={d.today} />
            <Field
              label="Live class link (optional)"
              name="link"
              type="url"
              maxLength={500}
              required={false}
              placeholder="https://"
            />
          </Form>
        )}
      </div>
      <Stats
        items={[
          ["Lessons", all.length],
          ["Covered", all.length - planned.length],
          ["Behind schedule", planned.filter((l) => l.date < d.today).length],
          [
            "Coverage",
            all.length
              ? Math.round((100 * (all.length - planned.length)) / all.length) + "%"
              : "N/A",
          ],
        ]}
      />
      <Panel title="Class plans">
        {items.map((l) => (
          <article key={l.id} className="desk-line">
            <div>
              <h3>
                {l.topic}{" "}
                <Tag warn={!l.covered && l.date < d.today} good={!!l.covered}>
                  {l.covered
                    ? "Covered " + pretty(l.covered)
                    : l.date < d.today
                      ? "Delayed"
                      : "Planned"}
                </Tag>
              </h3>
              <p>
                {l.subject} · {l.group} · {l.teacher} · Planned for {pretty(l.date)}
              </p>
              {l.recap && <p>{l.recap}</p>}
            </div>
            <div className="desk-actions">
              {l.link && (
                <a
                  className="workspace-secondary"
                  href={l.link}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  {l.covered ? "Class material" : "Join class"}
                  <ExternalLink size={14} />
                </a>
              )}
              {!l.covered && (d.admin || l.author === d.user) && (
                <Form
                  title="Mark lesson covered"
                  trigger="Mark covered"
                  submit="Publish summary"
                  action="complete"
                  extra={{ id: l.id }}
                  save={save}
                >
                  <Note name="recap" label="What did the class cover?" max={800} />
                  <Field
                    name="link"
                    type="url"
                    label="Recording or material (optional)"
                    required={false}
                    maxLength={500}
                    placeholder="https://"
                  />
                </Form>
              )}
            </div>
          </article>
        ))}
        {!items.length && (
          <Empty>
            {!d.groups.length
              ? "Your account has no linked classes yet."
              : "No lessons in this view."}
          </Empty>
        )}
      </Panel>
    </>
  );
}
export function Cover({ data: d, save }: Props<"cover">) {
  const [, set] = useSearchParams();
  return (
    <>
      <div className="desk-toolbar">
        <input
          aria-label="Cover date"
          type="date"
          value={d.day}
          onChange={(e) => e.target.value && set({ day: e.target.value })}
        />
        <Link className="workspace-secondary" to="/timetable">
          View timetable
        </Link>
      </div>
      {d.admin && (
        <Panel title="Uncovered periods">
          <p className="desk-muted">
            Suggestions exclude teachers on approved leave and those with overlapping lessons
            or cover duties. Confirm subject suitability before assigning.
          </p>
          {d.assignments.map((slot) => (
            <article className="desk-line" key={slot.period}>
              <div>
                <h3>
                  {slot.subject} · {slot.group}
                </h3>
                <p>
                  {slot.label} · {slot.teacher}
                </p>
              </div>
              {slot.candidates.length ? (
                <Form
                  save={save}
                  action="assign"
                  title="Assign cover"
                  trigger="Assign cover"
                  submit="Assign & notify"
                  extra={{ period: slot.period }}
                >
                  <label className="wide">
                    Available teachers
                    <select name="teacher">
                      {slot.candidates.map((t) => (
                        <option key={t.id} value={t.id}>
                          {t.name}
                        </option>
                      ))}
                    </select>
                  </label>
                </Form>
              ) : (
                <Tag warn>No available teacher</Tag>
              )}
            </article>
          ))}
          {!d.assignments.length && (
            <Empty>No scheduled periods need cover for this date.</Empty>
          )}
        </Panel>
      )}
      <Panel title="Cover duties">
        {d.covers.map((s) => (
          <div className="desk-line" key={s.id}>
            <strong>
              {s.subject} · {s.group}
            </strong>
            {s.name}
          </div>
        ))}
        {!d.covers.length && <Empty>No cover assignments on {pretty(d.day)}.</Empty>}
      </Panel>
    </>
  );
}
