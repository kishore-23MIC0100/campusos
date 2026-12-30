import { useState } from "react";
import { useSearchParams } from "react-router-dom";
import { Download } from "lucide-react";
import type { Enquiry, Invoice } from "../../../../server/src/desk/types";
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
import {
  pretty,
  rupees,
  pupilName,
  pupilOptions,
  matches,
  options,
  unique,
  csv,
} from "./format";

const stages = ["Enquiry", "Contacted", "Applied", "Offered", "Enrolled", "Closed"];
function EnquiryFields({
  item,
  today,
  admin,
}: {
  item?: Enquiry;
  today: string;
  admin: boolean;
}) {
  const [stage, set] = useState(item?.stage || "Enquiry");
  return (
    <>
      <Field label="Student name" name="name" defaultValue={item?.name} />
      <Field
        label="Applying for"
        name="grade"
        placeholder="Grade 8"
        defaultValue={item?.grade}
      />
      <Field label="Guardian name" name="guardian" defaultValue={item?.guardian} />
      <Field
        label="Contact number"
        name="phone"
        type="tel"
        maxLength={24}
        defaultValue={item?.phone}
      />
      <Field
        label="Branch"
        name="branch"
        maxLength={60}
        defaultValue={item?.branch || "Main"}
      />
      <Field
        label="Follow-up date"
        type="date"
        name="followUp"
        defaultValue={item?.followUp || today}
      />
      {item ? (
        <label className="wide">
          Stage
          <select name="stage" value={stage} onChange={(e) => set(e.target.value)}>
            {options(
              stages.filter((s) => s !== "Enrolled" || (admin && item.stage === "Offered")),
            )}
          </select>
        </label>
      ) : (
        <input type="hidden" name="stage" value="Enquiry" />
      )}
      {stage === "Enrolled" && (
        <>
          <p className="wide">
            Saving creates an active student in the directory. Check the student name, grade
            and admission number first.
          </p>
          <Field label="Section" name="section" maxLength={12} />
          <Field label="Admission number" name="admission" maxLength={40} />
        </>
      )}
      <Note label="Follow-up notes (optional)" optional name="note" value={item?.note} />
    </>
  );
}
export function Admissions({ data: d, save }: Props<"admissions">) {
  const [query, set] = useState(""),
    [branch, select] = useState(""),
    [stage, change] = useState("");
  const list = d.enquiries.filter((i) => !branch || i.branch === branch);
  const due = (i: Enquiry) =>
    !["Enrolled", "Closed"].includes(i.stage) && i.followUp <= d.today;
  const filtered = list
    .filter(
      (i) =>
        (!stage || i.stage === stage || (stage === "Due" && due(i))) &&
        matches(query, i.name, i.guardian, i.phone, i.grade),
    )
    .sort((a, b) => Number(due(b)) - Number(due(a)) || a.followUp.localeCompare(b.followUp));
  return (
    <>
      <div className="desk-toolbar">
        <Select label="Branch" value={branch} set={select}>
          <option value="">All branches</option>
          {options(unique(d.enquiries.map((i) => i.branch)))}
        </Select>
        <Form primary title="New enquiry" submit="Save enquiry" action="create" save={save}>
          <EnquiryFields today={d.today} admin={d.admin} />
        </Form>
      </div>
      <Stats
        items={[
          ["Total enquiries", list.length],
          ["Follow-ups due", list.filter(due).length],
          ["Offers open", list.filter((i) => i.stage === "Offered").length],
          ["Enrolled", list.filter((i) => i.enrolled).length],
        ]}
      />
      <Panel
        title="Admissions pipeline"
        aside={
          <div className="desk-actions">
            <Filter placeholder="Name, phone or grade" query={query} set={set} />
            <Select label="Stage" value={stage} set={change}>
              <option value="">All stages</option>
              <option value="Due">Follow-ups due</option>
              {options(stages)}
            </Select>
          </div>
        }
      >
        <div className="desk-funnel">
          {stages.map((s) => (
            <button
              key={s}
              aria-pressed={stage === s}
              onClick={() => change(stage === s ? "" : s)}
            >
              {s}
              <strong>{list.filter((i) => i.stage === s).length}</strong>
            </button>
          ))}
        </div>
        {filtered.map((i) => (
          <article key={i.id} className="desk-line">
            <div>
              <h3>
                {i.name} <Tag good={!!i.enrolled}>{i.stage}</Tag>
              </h3>
              <p>
                {i.grade} · {i.branch} · {i.guardian} · {i.phone}
              </p>
              {i.note && <p>{i.note}</p>}
            </div>
            {!i.enrolled && (
              <div className="desk-actions">
                {i.stage !== "Closed" && (
                  <Tag warn={due(i)}>Follow up {pretty(i.followUp)}</Tag>
                )}
                <Form
                  title="Update enquiry"
                  trigger="Update"
                  submit="Save changes"
                  save={save}
                  action="edit"
                  extra={{ id: i.id }}
                >
                  <EnquiryFields item={i} today={d.today} admin={d.admin} />
                </Form>
              </div>
            )}
          </article>
        ))}
        {!filtered.length && (
          <Empty>
            {d.enquiries.length
              ? "No enquiries match your filters."
              : "Add the first enquiry to start tracking admissions."}
          </Empty>
        )}
      </Panel>
    </>
  );
}
const balance = (i: Invoice) =>
  i.amount - i.payments.reduce((total, p) => total + p.amount, 0);
export function Fees({ data: d, save }: Props<"fees">) {
  const [params] = useSearchParams(),
    [student, choose] = useState(params.get("student") || ""),
    [branch, select] = useState(""),
    [filter, set] = useState("");
  const filtered = d.invoices.filter(
    (i) => (!student || i.student === student) && (!branch || i.branch === branch),
  );
  const payments = filtered.flatMap((i) =>
    i.payments.map((p) => ({ ...p, title: i.title, student: i.student })),
  );
  const due = filtered.reduce((a, i) => a + balance(i), 0);
  const overdue = (i: Invoice) => balance(i) > 0 && i.due < d.today;
  const list = filtered.filter(
    (i) =>
      !filter ||
      (filter === "Paid" && !balance(i)) ||
      (filter === "Outstanding" && balance(i) > 0) ||
      (filter === "Overdue" && overdue(i)),
  );
  const collection = (day?: string) =>
    payments.filter((p) => !day || p.date === day).reduce((a, p) => a + p.amount, 0);
  return (
    <>
      <div className="desk-toolbar">
        <div className="desk-actions">
          <Select label="Student" value={student} set={choose}>
            <option value="">{d.admin ? "All students" : "All linked students"}</option>
            {pupilOptions(d.pupils)}
          </Select>
          {d.admin && (
            <Select label="Branch" value={branch} set={select}>
              <option value="">All branches</option>
              {options(unique(d.invoices.map((i) => i.branch)))}
            </Select>
          )}
        </div>
        {d.admin && (
          <div className="desk-actions">
            <Form
              save={save}
              trigger="Reconcile"
              title="Match bank transactions"
              submit="Match receipts"
              action="match"
            >
              <p className="wide">
                Paste the reference and amount for each bank credit, without headers. Only
                exact matches update unsettled receipts across all branches. This does not
                record payments.
              </p>
              <Note
                label="Bank credits"
                name="statement"
                max={30000}
                placeholder="UTR381409,1250.50"
              />
            </Form>
            <Form
              primary
              title="Issue fee"
              submit="Issue fee"
              save={save}
              action="issue"
              disabled={!d.pupils.length}
            >
              <label className="wide">
                Student
                <select name="student" required defaultValue={student}>
                  <option value="">Choose a student</option>
                  {pupilOptions(d.pupils)}
                </select>
              </label>
              <Field label="Description" name="title" placeholder="Term 2 tuition" />
              <Field
                label="Branch"
                name="branch"
                defaultValue={branch || "Main"}
                maxLength={60}
              />
              <Field label="Amount (₹)" name="amount" type="number" min=".01" step=".01" />
              <Field label="Due date" name="due" type="date" />
            </Form>
          </div>
        )}
      </div>
      <Stats
        items={[
          [d.admin ? "Collected today" : "Paid today", rupees(collection(d.today))],
          ["Total paid", rupees(collection())],
          ["Outstanding", rupees(due)],
          [
            "Overdue",
            rupees(filtered.filter(overdue).reduce((sum, i) => sum + balance(i), 0)),
          ],
        ]}
      />
      <Panel
        title="Fee statements"
        aside={
          <Select label="Payment status" value={filter} set={set}>
            <option value="">All charges</option>
            {options(["Outstanding", "Overdue", "Paid"])}
          </Select>
        }
      >
        {list.map((i) => (
          <article className="desk-line" key={i.id}>
            <div>
              <h3>
                {i.title}{" "}
                <Tag warn={overdue(i)} good={!balance(i)}>
                  {!balance(i)
                    ? "Paid"
                    : overdue(i)
                      ? "Overdue"
                      : i.payments.length
                        ? "Part paid"
                        : "Open"}
                </Tag>
              </h3>
              <p>
                {pupilName(d.pupils, i.student)} · {i.branch} · Due {pretty(i.due)}
              </p>
            </div>
            <div className="desk-actions">
              <div>
                <strong>{rupees(balance(i))} due</strong>
                <small>of {rupees(i.amount)}</small>
              </div>
              {d.admin && balance(i) > 0 && (
                <>
                  {i.reminded === d.today ? (
                    <Tag>Reminded today</Tag>
                  ) : (
                    <Act action="remind" id={i.id} save={save}>
                      Remind
                    </Act>
                  )}
                  <Form
                    title="Record payment"
                    trigger="Record payment"
                    submit="Confirm receipt"
                    action="payment"
                    save={save}
                    extra={{ id: i.id }}
                  >
                    <p className="wide">
                      {pupilName(d.pupils, i.student)} · {i.title} · {rupees(balance(i))}{" "}
                      outstanding. Record a payment already received.
                    </p>
                    <Field
                      label="Received (₹)"
                      name="amount"
                      type="number"
                      defaultValue={(balance(i) / 100).toFixed(2)}
                      max={balance(i) / 100}
                      min=".01"
                      step=".01"
                    />
                    <label>
                      Method
                      <select name="method">
                        {options(["UPI", "Bank transfer", "Net banking", "Card", "Cash"])}
                      </select>
                    </label>
                    <Field
                      className="wide"
                      label="Transaction or voucher number"
                      name="reference"
                      maxLength={80}
                    />
                  </Form>
                </>
              )}
            </div>
          </article>
        ))}
        {!list.length && (
          <Empty>
            {!d.pupils.length
              ? "No linked students are available."
              : "No charges to show for this selection."}
          </Empty>
        )}
      </Panel>
      <Panel
        title="Receipts"
        aside={
          d.admin &&
          payments.length > 0 && (
            <button
              className="workspace-secondary"
              onClick={() =>
                csv("collections", [
                  [
                    "Date",
                    "Receipt",
                    "Student code",
                    "Fee",
                    "Method",
                    "Reference",
                    "INR",
                    "Reconciled",
                  ],
                  ...payments.map((p) => [
                    p.date,
                    p.id,
                    d.pupils.find((s) => s.id === p.student)?.code || "",
                    p.title,
                    p.method,
                    p.reference,
                    (p.amount / 100).toFixed(2),
                    p.matched ? "Yes" : "No",
                  ]),
                ])
              }
            >
              <Download size={15} />
              Export CSV
            </button>
          )
        }
      >
        {payments
          .sort((a, b) => b.created.localeCompare(a.created))
          .map((p) => (
            <article key={p.id} className="desk-line">
              <div>
                <h3>
                  {rupees(p.amount)} · {p.title}{" "}
                  {d.admin && (
                    <Tag good={p.matched}>{p.matched ? "Reconciled" : "Awaiting match"}</Tag>
                  )}
                </h3>
                <p>
                  {pupilName(d.pupils, p.student)} · {pretty(p.date)} · {p.method} ·{" "}
                  {p.reference}
                </p>
              </div>
              <Print label="Receipt">
                <h1>{d.school}</h1>
                <h2>Fee receipt · {pretty(p.date)}</h2>
                <p>{p.id}</p>
                <h2>{pupilName(d.pupils, p.student)}</h2>
                <p>{d.pupils.find((s) => s.id === p.student)?.code}</p>
                <p>{p.title}</p>
                <h2>Paid {rupees(p.amount)}</h2>
                <p>
                  {p.method} · {p.reference}
                </p>
              </Print>
            </article>
          ))}
        {!payments.length && (
          <Empty>Receipts appear here after the office records a payment.</Empty>
        )}
      </Panel>
    </>
  );
}
