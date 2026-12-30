import { useState } from "react";
import { useSearchParams } from "react-router-dom";
import { Field, Form, Note, Panel, Empty, Select, Tag, type Props } from "./kit";
import { pretty, pupilOptions, options, csv } from "./format";

const purposes = [
  [
    "APAAR ID",
    "Store the identifier for school reporting. Withdrawing permission removes the stored identifier.",
  ],
  ["School publicity", "Allow the school to include student photos in publications."],
  [
    "Messaging reminders",
    "Allow attendance and fee reminders through external messaging channels.",
  ],
];
export function Privacy({ data: d, save }: Props<"privacy">) {
  const [id, pick] = useState("");
  const pupil = d.pupils.find((p) => p.id === id) || d.pupils[0];
  if (!pupil) return <Empty>No student records are linked.</Empty>;
  const requests = d.requests.filter((r) => r.student === pupil.id);
  const identity = d.identities.find((i) => i.student === pupil.id);
  return (
    <>
      <div className="desk-toolbar">
        <Select label="Student" value={pupil.id} set={pick}>
          {pupilOptions(d.pupils)}
        </Select>
        {d.admin && d.configured && (
          <Form
            title="Prepare school reporting data"
            trigger="Export reporting CSV"
            submit="Download CSV"
            action="export"
            save={save}
            after={(reply) => {
              const ids = new Map(reply.records?.map((i) => [i.student, i.apaar]));
              csv("student-reporting", [
                ["Student code", "Name", "Class", "APAAR"],
                ...d.pupils.map((p) => [p.code, p.name, p.group, ids.get(p.id) || ""]),
              ]);
            }}
          >
            <p className="wide">
              This export contains all students and any consented identifiers. Store it
              securely. Verify the columns against your reporting template before submission.
            </p>
          </Form>
        )}
      </div>
      <Panel title={"Optional permissions · " + pupil.name}>
        {purposes.map(([purpose, description]) => {
          const record = d.consents.find(
            (s) => s.student === pupil.id && s.purpose === purpose,
          );
          return (
            <article key={purpose} className="desk-line">
              <div>
                <h3>
                  {purpose}{" "}
                  <Tag good={record?.answer === "Granted"}>
                    {record?.answer || "No decision"}
                  </Tag>
                </h3>
                <p>{description}</p>
                {record && <p>Updated {pretty(record.updated)}</p>}
                {purpose === "APAAR ID" && identity && <p>{identity.mask}</p>}
              </div>
              {!d.admin ? (
                <Form
                  title={purpose}
                  trigger="Review"
                  submit="Save decision"
                  action="consent"
                  save={save}
                  extra={{ student: pupil.id, purpose }}
                >
                  <p className="wide">{description}</p>
                  <label className="wide">
                    Decision for {pupil.name}
                    <select required name="answer" defaultValue={record?.answer || ""}>
                      <option value="">Choose a decision</option>
                      <option value="Granted">Grant permission</option>
                      <option value="Declined">Decline or withdraw</option>
                    </select>
                  </label>
                </Form>
              ) : (
                purpose === "APAAR ID" &&
                record?.answer === "Granted" &&
                (d.configured ? (
                  <Form
                    title="Store APAAR ID"
                    trigger={identity ? "Replace ID" : "Add ID"}
                    action="identity"
                    submit="Store ID"
                    save={save}
                    extra={{ student: pupil.id }}
                  >
                    <Field
                      name="apaar"
                      inputMode="numeric"
                      label="12-digit APAAR ID"
                      autoComplete="off"
                      maxLength={12}
                      pattern="[0-9]{12}"
                    />
                  </Form>
                ) : (
                  <Tag warn>Encryption setup required</Tag>
                ))
              )}
            </article>
          );
        })}
      </Panel>
      <Panel
        title="Erasure requests"
        aside={
          !d.admin && (
            <Form
              title="Request erasure"
              action="erase"
              submit="Submit for review"
              save={save}
              extra={{ student: pupil.id }}
            >
              <label className="wide">
                Records for {pupil.name}
                <select name="scope">{options(["APAAR ID", "Other student records"])}</select>
              </label>
              <p className="wide">
                The school will review the request and record its decision here.
              </p>
            </Form>
          )
        }
      >
        {requests.map((r) => (
          <article key={r.id} className="desk-line">
            <div>
              <h3>
                {r.scope} <Tag>{r.status}</Tag>
              </h3>
              <p>
                {pretty(r.created)} · {r.response || "Awaiting review"}
              </p>
            </div>
            {d.admin && r.status === "Pending" && (
              <Form
                title="Review erasure request"
                trigger="Review"
                submit="Confirm decision"
                save={save}
                action="review"
                extra={{ id: r.id }}
              >
                <p className="wide">
                  {r.scope === "APAAR ID"
                    ? "Completing this request removes the stored identifier."
                    : "Complete the record review and any permitted deletions separately before marking this request completed."}
                </p>
                <label>
                  Decision
                  <select name="status" required defaultValue="">
                    <option value="">Select</option>
                    {options(["Completed", "Retained"])}
                  </select>
                </label>
                <Note label="Response for the family" name="response" />
              </Form>
            )}
          </article>
        ))}
        {!requests.length && <Empty>No erasure requests for this student.</Empty>}
      </Panel>
    </>
  );
}
export function Wellbeing({ data: d, save }: Props<"wellbeing">) {
  const [params, set] = useSearchParams(),
    student = params.get("student") || "";
  return (
    <>
      <div className="desk-toolbar">
        <Select label="Student" value={student} set={(id) => set(id ? { student: id } : {})}>
          <option value="">Choose a student</option>
          {pupilOptions(d.pupils)}
        </Select>
        {student && (
          <Form
            primary
            title="Add confidential note"
            save={save}
            action="note"
            submit="Save securely"
            extra={{ student }}
          >
            <Note label="Counselling or health note" name="text" max={1800} />
          </Form>
        )}
      </div>
      <Panel title="Care history">
        <p className="desk-muted">
          Access is logged. Record only information needed for student support.
        </p>
        {d.notes.map((n) => (
          <article className="desk-line" key={n.id}>
            <div>
              <h3>
                {n.author} · {pretty(n.created)}
              </h3>
              <p>{n.text}</p>
            </div>
          </article>
        ))}
        {!d.notes.length && (
          <Empty>
            {student
              ? "There are no notes for this student."
              : "Select a student to open their record."}
          </Empty>
        )}
      </Panel>
    </>
  );
}
