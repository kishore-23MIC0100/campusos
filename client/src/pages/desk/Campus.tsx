import { useState } from "react";
import { CheckIn } from "./BusRegister";
import { Link } from "react-router-dom";
import {
  Act,
  Field,
  Filter,
  Form,
  Note,
  Panel,
  Stats,
  Empty,
  Select,
  Print,
  Tag,
  type Props,
} from "./kit";
import { pretty, time, pupilName, pupilOptions, matches, options } from "./format";

export function Attendance({ data: d, save }: Props<"attendance">) {
  const [day, set] = useState(d.today);
  const today = d.shifts.filter((s) => s.day === d.today);
  const mine = today.find((s) => s.owner === d.user),
    shifts = d.shifts.filter((s) => s.day === day);
  return (
    <>
      <Panel
        title={pretty(d.today)}
        aside={
          !mine ? (
            <CheckIn save={save} geofenced={d.geofenced} />
          ) : !mine.out ? (
            <Act primary save={save} action="out">
              Check out
            </Act>
          ) : (
            <Tag good>Shift complete</Tag>
          )
        }
      >
        <p className="desk-muted">
          {mine
            ? "You arrived at " +
              time(mine.created, d.zone) +
              (mine.out ? " and left at " + time(mine.out, d.zone) : ".")
            : "Check in when you arrive at school."}{" "}
          Times are recorded by the server.
        </p>
      </Panel>
      {d.admin && (
        <Stats
          items={[
            ["Arrivals today", today.length],
            ["On site", today.filter((s) => !s.out).length],
            ["Departures", today.filter((s) => s.out).length],
          ]}
        />
      )}
      <Panel
        title={d.admin ? "Daily register" : "My register"}
        aside={
          <input
            aria-label="Register date"
            type="date"
            max={d.today}
            value={day}
            onChange={(e) => set(e.target.value)}
          />
        }
      >
        {shifts.map((s) => (
          <article key={s.id} className="desk-line">
            <strong>{s.name}</strong>
            <div className="desk-actions">
              In {time(s.created, d.zone)}{" "}
              <Tag good={!s.out}>
                {s.out
                  ? "Out " + time(s.out, d.zone)
                  : day === d.today
                    ? "On site"
                    : "No check-out"}
              </Tag>
            </div>
          </article>
        ))}
        {!shifts.length && <Empty>No check-ins recorded for this day.</Empty>}
      </Panel>
    </>
  );
}
export function Visitors({ data: d, save }: Props<"visitors">) {
  const [query, set] = useState("");
  const list = d.visits.filter((v) => matches(query, v.name, v.hostName, v.purpose));
  return (
    <>
      <Stats
        items={[
          [
            "Awaiting host",
            d.visits.filter((v) => v.date === d.today && v.status === "Pending").length,
          ],
          ["On site", d.visits.filter((v) => v.status === "On site").length],
          ["Passes today", d.visits.filter((v) => v.date === d.today).length],
        ]}
      />
      <Panel
        title={d.gate ? "Gate register" : "My visitors"}
        aside={
          <div className="desk-actions">
            <Filter placeholder="Visitor or host" query={query} set={set} />
            {d.gate && (
              <Form
                title="Request pass"
                action="request"
                submit="Request approval"
                save={save}
                primary
              >
                <Field label="Visitor name" name="name" />
                <label>
                  Host
                  <select required name="host" defaultValue="">
                    <option value="">Choose a host</option>
                    {d.hosts
                      .filter((u) => u.id !== d.user)
                      .map((h) => (
                        <option value={h.id} key={h.id}>
                          {h.name}
                        </option>
                      ))}
                  </select>
                </label>
                <Note name="purpose" label="Purpose of visit" max={200} />
                <p className="wide">
                  The host must approve entry. Unused passes expire at the end of the school
                  day.
                </p>
              </Form>
            )}
          </div>
        }
      >
        {list.map((v) => {
          const expired = v.date !== d.today && ["Pending", "Approved"].includes(v.status);
          return (
            <article className="desk-line" key={v.id}>
              <div>
                <h3>
                  {v.name}{" "}
                  <Tag warn={v.status === "Pending" && !expired} good={v.status === "On site"}>
                    {expired ? "Expired" : v.status}
                  </Tag>
                </h3>
                <p>
                  Host · {v.hostName} · {pretty(v.date)}{" "}
                  {v.entry && " · In " + time(v.entry, d.zone)}{" "}
                  {v.exit && " · Out " + time(v.exit, d.zone)}
                </p>
                <p>{v.purpose}</p>
              </div>
              {!expired && (
                <div className="desk-actions">
                  {v.host === d.user && v.status === "Pending" && (
                    <>
                      <Act id={v.id} action="Declined" save={save}>
                        Decline
                      </Act>
                      <Act id={v.id} action="Approved" primary save={save}>
                        Approve
                      </Act>
                    </>
                  )}
                  {d.gate && v.status === "Approved" && (
                    <Act id={v.id} action="On site" primary save={save}>
                      Admit
                    </Act>
                  )}
                  {d.gate && v.status === "On site" && (
                    <>
                      <Print label="Print pass">
                        <h1>{d.school}</h1>
                        <h2>Visitor pass · {v.id.slice(0, 8)}</h2>
                        <h2>{v.name}</h2>
                        <p>Host · {v.hostName}</p>
                        <p>
                          {pretty(v.date)} · {time(v.entry!, d.zone)}
                        </p>
                      </Print>
                      <Act id={v.id} action="Departed" save={save}>
                        Check out
                      </Act>
                    </>
                  )}
                </div>
              )}
            </article>
          );
        })}
        {!list.length && (
          <Empty>No visits to show. Requests for your approval will appear here.</Empty>
        )}
      </Panel>
    </>
  );
}
export function Resources({ data: d, save }: Props<"resources">) {
  const categories = ["Book", "Equipment", "Uniform", "Hostel bed"];
  const [query, set] = useState(""),
    [category, choose] = useState("");
  const active = d.loans.filter((l) => !l.returned);
  const list = d.loans.filter(
    (l) =>
      (!category || l.category === category) &&
      matches(query, l.item, l.code, pupilName(d.pupils, l.student)),
  );
  const editor = d.admin || d.role === "STAFF";
  return (
    <>
      <Stats
        items={[
          ["In use", active.length],
          ["Overdue", active.filter((l) => l.due < d.today).length],
          ["Returned", d.loans.length - active.length],
        ]}
      />
      <Panel
        title="Allocations"
        aside={
          <div className="desk-actions">
            <Filter placeholder="Item, code or student" query={query} set={set} />
            <Select label="Category" value={category} set={choose}>
              <option value="">All resources</option>
              {options(categories)}
            </Select>
            {editor && (
              <Form
                primary
                title="Allocate item"
                submit="Allocate"
                action="issue"
                save={save}
                disabled={!d.pupils.length}
              >
                <label className="wide">
                  Student
                  <select name="student" required defaultValue="">
                    <option value="">Select student</option>
                    {pupilOptions(d.pupils)}
                  </select>
                </label>
                <label>
                  Category
                  <select name="category" defaultValue={category || categories[0]}>
                    {options(categories)}
                  </select>
                </label>
                <Field label="Asset or bed number" name="code" maxLength={60} />
                <Field label="Title, item or room" name="item" />
                <Field label="Return or release by" type="date" name="due" min={d.today} />
              </Form>
            )}
          </div>
        }
      >
        {list.map((l) => (
          <article className="desk-line" key={l.id}>
            <div>
              <h3>
                {l.item} <Tag>{l.category}</Tag>
              </h3>
              <p>
                {l.code} · {pupilName(d.pupils, l.student)} · Issued {pretty(l.created)}
              </p>
            </div>
            <div className="desk-actions">
              <Tag good={!!l.returned} warn={!l.returned && l.due < d.today}>
                {l.returned ? "Returned " + pretty(l.returned) : "Due " + pretty(l.due)}
              </Tag>
              {editor && !l.returned && (
                <Act save={save} action="return" id={l.id}>
                  {l.category === "Hostel bed" ? "Release" : "Return"}
                </Act>
              )}
            </div>
          </article>
        ))}
        {!list.length && <Empty>No allocations to show.</Empty>}
      </Panel>
    </>
  );
}
export function Help({ data: d, save }: Props<"help">) {
  const [status, set] = useState("");
  const list = d.tickets.filter(
    (t) => !status || (status === "Open" ? !t.answered : t.answered),
  );
  return (
    <>
      <Panel title="Common questions">
        <div className="desk-actions">
          {d.sections.includes("fees") && (
            <Link className="workspace-secondary" to="/desk/fees">
              What do I owe?
            </Link>
          )}
          {d.role !== "STAFF" && (
            <Link className="workspace-secondary" to="/timetable">
              When do classes start?
            </Link>
          )}
          <Link className="workspace-secondary" to="/leave">
            How do I request leave?
          </Link>
        </div>
      </Panel>
      <Panel
        title={d.admin ? "School inbox" : "My requests"}
        aside={
          <div className="desk-actions">
            <Select label="Request status" value={status} set={set}>
              <option value="">All requests</option>
              {options(["Open", "Answered"])}
            </Select>
            {!d.admin && (
              <Form
                primary
                title="Ask the office"
                submit="Send question"
                save={save}
                action="ask"
              >
                <Field label="Topic" name="topic" placeholder="Admissions" />
                <Note label="Question" name="message" max={1200} />
                <p className="wide">
                  Only you and school administrators can read this thread. Leave out sensitive
                  health or payment details.
                </p>
              </Form>
            )}
          </div>
        }
      >
        {list.map((t) => (
          <article key={t.id} className="desk-line">
            <div>
              <h3>
                {t.topic} <Tag good={!!t.answered}>{t.answered ? "Answered" : "Open"}</Tag>
              </h3>
              <p>
                {t.name} · {pretty(t.created)}
              </p>
              <p>{t.message}</p>
              {t.reply && (
                <blockquote>
                  <strong>School office · {pretty(t.answered)}</strong>
                  <p>{t.reply}</p>
                </blockquote>
              )}
            </div>
            {d.admin && !t.answered && (
              <Form
                title="Reply to request"
                trigger="Reply"
                submit="Send reply"
                save={save}
                action="reply"
                extra={{ id: t.id }}
              >
                <p className="wide">{t.message}</p>
                <Note label="Reply" name="reply" max={1200} />
              </Form>
            )}
          </article>
        ))}
        {!list.length && <Empty>No requests in this view.</Empty>}
      </Panel>
    </>
  );
}
export function Duties({ data: d, save }: Props<"duties">) {
  return (
    <Panel title="Approved staff">
      <p className="desk-muted">
        Staff can always check in, respond to their own visitors and contact the office. Only
        assign extra access when needed.
      </p>
      {d.staff.map((person) => (
        <article key={person.id} className="desk-line">
          <div>
            <h3>{person.name}</h3>
            <p>{person.duties.join(" · ") || "Personal access only"}</p>
          </div>
          <Form
            title={"Duties for " + person.name}
            save={save}
            action="grant"
            submit="Save duties"
            trigger="Edit duties"
            extra={{ staff: person.id }}
          >
            {[
              ["admissions", "Admissions enquiries and guardian contact details"],
              ["visitors", "Gate register and visitor check-in"],
              ["bus", "All bus rosters, ride confirmations and location sharing"],
              ["resources", "Student directory names and resource allocations"],
            ].map(([key, value]) => (
              <label className="wide desk-check" key={key}>
                <input
                  type="checkbox"
                  name={key}
                  defaultChecked={person.duties.includes(key)}
                />
                {value}
              </label>
            ))}
          </Form>
        </article>
      ))}
      {!d.staff.length && <Empty>Approved staff accounts will appear here.</Empty>}
    </Panel>
  );
}
