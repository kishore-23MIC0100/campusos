import { useState } from "react";
import { Link } from "react-router-dom";
import { Act, Field, Filter, Form, Note, Panel, Empty, Select, Tag, type Props } from "./kit";
import { pretty, pupilOptions, matches } from "./format";

export function Families({ data: d, save }: Props<"families">) {
  const [selected, set] = useState(""),
    [query, search] = useState("");
  const student = d.pupils.find((p) => p.id === selected) || d.pupils[0];
  if (!student) return <Empty>Enrol a student to start linking accounts.</Empty>;
  const linked = d.accounts.filter((u) => u.linked.includes(student.id));
  const available = d.accounts.filter(
    (u) =>
      !linked.includes(u) &&
      (u.role === "PARENT" ||
        (!u.linked.length && !linked.some((a) => a.role === "STUDENT"))) &&
      matches(query, u.name, u.role),
  );
  function action(account: (typeof d.accounts)[number], remove = false) {
    return (
      <Form
        save={save}
        action={remove ? "unlink" : "link"}
        title={remove ? "Remove family access" : "Confirm account link"}
        submit={remove ? "Remove access" : "Link account"}
        trigger={remove ? "Remove" : "Link"}
        extra={{ student: student.id, account: account.id }}
      >
        <p className="wide">
          {account.name} · {student.name} ({student.code})
        </p>
        <p className="wide">
          {remove
            ? "This parent will no longer have access to this student’s records."
            : "This account will have access to this student’s results, fees and personal records once approved. A student login can only be linked once."}
        </p>
        <label className="wide desk-check">
          <input name="confirm" type="checkbox" required />I verified the account and its
          relationship to this student.
        </label>
      </Form>
    );
  }
  return (
    <>
      <div className="desk-toolbar">
        <Select label="Student" value={student.id} set={set}>
          {pupilOptions(d.pupils)}
        </Select>
        <Link to="/admin/users" className="workspace-secondary">
          Users & access
        </Link>
      </div>
      <Panel title={"Linked to " + student.name}>
        {linked.map((u) => (
          <article className="desk-line" key={u.id}>
            <div>
              <h3>{u.name}</h3>
              <p>
                {u.role} · {u.status}
              </p>
            </div>
            {u.role === "PARENT" && action(u, true)}
          </article>
        ))}
        {!linked.length && <Empty>No family accounts linked.</Empty>}
      </Panel>
      <Panel
        title="Available accounts"
        aside={<Filter query={query} set={search} placeholder="Name, email or role" />}
      >
        <p className="desk-muted">
          Link a pending student request before approval to use the existing directory profile.
          Parents must have an approved account.
        </p>
        {available.map((u) => (
          <article className="desk-line" key={u.id}>
            <div>
              <h3>{u.name}</h3>
              <p>
                {u.role} · {u.status}
              </p>
            </div>
            {action(u)}
          </article>
        ))}
        {!available.length && <Empty>No matching accounts available.</Empty>}
      </Panel>
    </>
  );
}

export function Reviews({ data: d, save }: Props<"reviews">) {
  return (
    <Panel
      title={d.admin ? "Staff reviews" : "My reviews"}
      aside={
        d.admin && (
          <Form
            title="New appraisal"
            submit="Publish appraisal"
            save={save}
            action="publish"
            primary
            disabled={!d.employees.length}
          >
            <label>
              Employee
              <select name="employee" required defaultValue="">
                <option value="">Choose an employee</option>
                {d.employees.map((e) => (
                  <option key={e.id} value={e.id}>
                    {e.name}
                  </option>
                ))}
              </select>
            </label>
            <Field
              label="Review period"
              name="period"
              maxLength={60}
              placeholder="Term 1, 2026"
            />
            <Note name="feedback" label="Feedback" max={1000} />
            <Note name="goal" label="Next goal" />
            <p className="wide">Visible to the selected employee and administrators.</p>
          </Form>
        )
      }
    >
      {d.reviews.map((r) => (
        <article className="desk-line" key={r.id}>
          <div>
            <h3>
              {r.name} · {r.period}
            </h3>
            <p>{r.feedback}</p>
            <p>Goal · {r.goal}</p>
          </div>
          {r.acknowledged ? (
            <Tag good>Acknowledged {pretty(r.acknowledged)}</Tag>
          ) : d.admin ? (
            <Tag>Awaiting acknowledgement</Tag>
          ) : (
            <Act save={save} action="acknowledge" id={r.id}>
              Acknowledge
            </Act>
          )}
        </article>
      ))}
      {!d.reviews.length && <Empty>No reviews published yet.</Empty>}
    </Panel>
  );
}
