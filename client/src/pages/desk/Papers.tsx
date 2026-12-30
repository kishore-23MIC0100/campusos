import { useState } from "react";
import { Empty, Field, Form, Note, Panel, Print, Select, Tag, type Props } from "./kit";
import { options, unique } from "./format";
import type { Question } from "../../../../server/src/desk/types";
const levels = ["Easy", "Moderate", "Challenging"];
const taxonomy = ["Remember", "Understand", "Apply", "Analyse", "Evaluate", "Create"];

// Round robin by level, favouring a new Bloom category on each pass.
function buildPaper(bank: Question[], size: number) {
  const pool = [...bank],
    result: Question[] = [];
  const used = new Map<string, number>();
  while (pool.length && result.length < size) {
    for (const level of levels) {
      const items = pool.filter((q) => q.difficulty === level);
      if (!items.length) continue;
      const least = Math.min(...items.map((q) => used.get(q.bloom) || 0));
      const choices = items.filter((q) => (used.get(q.bloom) || 0) === least);
      const item = choices[Math.floor(Math.random() * choices.length)];
      result.push(item);
      pool.splice(pool.indexOf(item), 1);
      used.set(item.bloom, least + 1);
      if (result.length === size) break;
    }
  }
  return result;
}
export function Papers({ data: d, save }: Props<"papers">) {
  const [course, choose] = useState(""),
    [paper, setPaper] = useState<Question[]>([]),
    [count, setCount] = useState("5");
  const label = (q: Question) => q.grade + " · " + q.subject;
  const courses = unique(d.questions.map(label)),
    selected = course || courses[0] || "";
  const bank = d.questions.filter((q) => label(q) === selected);
  const total = paper.reduce((s, q) => s + q.marks, 0);
  const sheet = (
    <div className="desk-card">
      <h2>{selected}</h2>
      <p>
        {paper.length} questions · {total} marks
      </p>
      {paper.map((q, i) => (
        <section key={q.id}>
          <strong>
            {i + 1}. {q.prompt}
          </strong>
          <p>{q.marks} marks</p>
        </section>
      ))}
    </div>
  );
  return (
    <>
      <div className="desk-toolbar">
        <div className="desk-actions">
          {bank.length > 0 && (
            <>
              <Select
                label="Course"
                value={selected}
                set={(s) => {
                  choose(s);
                  setPaper([]);
                }}
              >
                {options(courses)}
              </Select>
              <input
                aria-label="Number of questions"
                type="number"
                min={1}
                max={bank.length}
                value={count}
                onChange={(e) => setCount(e.target.value)}
                style={{ width: 82 }}
              />
              <button
                className="workspace-secondary"
                disabled={!Number.isInteger(+count) || +count < 1}
                onClick={() => setPaper(buildPaper(bank, Math.min(+count, bank.length)))}
              >
                Generate paper ({Math.min(Math.max(0, Math.floor(+count)), bank.length)})
              </button>
            </>
          )}
        </div>
        <Form
          primary
          title="Add question"
          action="add"
          save={save}
          submit="Save question"
          after={() => {
            choose("");
            setPaper([]);
          }}
        >
          <Field name="grade" label="Grade" defaultValue={bank[0]?.grade} maxLength={30} />
          <Field
            name="subject"
            label="Subject"
            defaultValue={bank[0]?.subject}
            maxLength={60}
          />
          <Field name="topic" label="Syllabus topic" />
          <Field name="marks" label="Marks" type="number" min="1" max="100" />
          <label>
            Difficulty<select name="difficulty">{options(levels)}</select>
          </label>
          <label>
            Bloom’s taxonomy<select name="bloom">{options(taxonomy)}</select>
          </label>
          <Note label="Question" name="prompt" max={1500} />
        </Form>
      </div>
      {paper.length > 0 && (
        <Panel
          title="Paper preview"
          aside={
            <Print>
              <h1>{d.school}</h1>
              {sheet}
            </Print>
          }
        >
          {sheet}
        </Panel>
      )}
      <Panel title="My question bank">
        <p className="desk-muted">
          The generator rotates through available difficulty levels and prioritises a mix of
          thinking skills. Check topic coverage before printing.
        </p>
        {bank.map((q) => (
          <article className="desk-line" key={q.id}>
            <div>
              <h3>{q.prompt}</h3>
              <p>
                {q.topic} · {q.marks} marks
              </p>
            </div>
            <div className="desk-actions">
              <Tag>{q.bloom}</Tag>
              <Tag>{q.difficulty}</Tag>
            </div>
          </article>
        ))}
        {!bank.length && <Empty>Add questions from your syllabus to assemble a paper.</Empty>}
      </Panel>
    </>
  );
}
