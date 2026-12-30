import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { Plus, Trash2 } from "lucide-react";
import type { Worker } from "tesseract.js";
import { api } from "../../services/api";
import { Panel, Empty, Field, type Props } from "./kit";
import { options, pupilOptions } from "./format";

const criterion = () => ({ label: "", score: "", max: "5" });

export function Grading({ data: d }: Props<"grading">) {
  const [rows, setRows] = useState([criterion(), criterion()]);
  const [scan, setScan] = useState(""),
    [busy, setBusy] = useState(false),
    [message, setMessage] = useState(""),
    [saved, setSaved] = useState(false);
  const worker = useRef<Worker | null>(null),
    alive = useRef(true);
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
      void worker.current?.terminate();
    };
  }, []);
  async function read(file: File) {
    setBusy(true);
    setMessage("");
    setScan("");
    try {
      if (!["image/png", "image/jpeg"].includes(file.type) || file.size > 8 * 1024 * 1024)
        throw new Error();
      const bitmap = await createImageBitmap(file);
      const pixels = bitmap.width * bitmap.height;
      bitmap.close();
      if (pixels > 16000000) throw new Error();
      const { createWorker } = await import("tesseract.js");
      if (!alive.current) return;
      const reader = await createWorker("eng", 1, {
        workerPath: "/ocr/worker.js",
        corePath: "/ocr/core.js",
        langPath: "/ocr",
        cacheMethod: "none",
        workerBlobURL: false,
      });
      worker.current = reader;
      if (!alive.current) return;
      const { data } = await reader.recognize(file);
      setScan(data.text.trim());
      if (!data.text.trim())
        setMessage("No text found. Enter the answer manually or use a clearer scan.");
    } catch {
      setMessage(
        "Could not read this image. Use a clear JPG or PNG up to 8 MB and 16 megapixels, or enter the text manually.",
      );
    } finally {
      await worker.current?.terminate();
      worker.current = null;
      setBusy(false);
    }
  }
  if (!d.pupils.length) return <Empty>No students assigned to review.</Empty>;
  const total = rows.reduce((a, r) => a + Number(r.score), 0),
    max = rows.reduce((a, r) => a + Number(r.max), 0);
  if (saved)
    return (
      <Panel title="Result published">
        <div className="desk-actions">
          <Link className="workspace-secondary" to="/desk/progress">
            Open progress cards
          </Link>
          <button
            className="workspace-primary"
            onClick={() => {
              setSaved(false);
              setRows(rows.map((r) => ({ ...r, score: "" })));
            }}
          >
            Review next student
          </button>
        </div>
      </Panel>
    );
  return (
    <>
      <Panel title="Read a page" aside={busy && <span role="status">Working…</span>}>
        <p className="desk-muted">
          English OCR works best on printed answers. Check handwriting against the original.
          The image and working transcript stay on this device.
        </p>
        <input
          className="desk-scan"
          type="file"
          aria-label="Answer sheet"
          accept="image/jpeg,image/png"
          disabled={busy}
          onChange={(e) => {
            const file = e.target.files?.[0];
            if (file) void read(file);
          }}
        />
        <textarea
          rows={5}
          aria-label="Working transcript"
          value={scan}
          disabled={busy}
          onChange={(e) => setScan(e.target.value)}
          placeholder="Check the scanned text here or paste an answer."
        />
      </Panel>
      <form
        className="desk-panel"
        onSubmit={async (e) => {
          e.preventDefault();
          if (busy) return;
          const fields = Object.fromEntries(new FormData(e.currentTarget));
          const pupil = d.pupils.find((s) => s.id === fields.studentId)!;
          setBusy(true);
          setMessage("");
          try {
            await api.recordPerformance({
              studentId: pupil.id,
              studentName: pupil.name,
              subject: fields.subject,
              term: fields.term,
              examType: "RUBRIC",
              maxMarks: max,
              marksObtained: total,
              teacherRemarks: rows
                .map((r) => r.label.trim() + " " + r.score + "/" + r.max)
                .join(" · "),
            });
            setSaved(true);
            setScan("");
          } catch (err) {
            setMessage((err as Error).message);
          } finally {
            setBusy(false);
          }
        }}
      >
        <div className="desk-panel-head">
          <h2>Teacher rubric</h2>
          <strong>
            {total} / {max} marks
          </strong>
        </div>
        <fieldset className="desk-fields" disabled={busy}>
          <label className="wide">
            Student
            <select name="studentId" required defaultValue="">
              <option value="">Choose a student</option>
              {pupilOptions(d.pupils)}
            </select>
          </label>
          {d.subjects.length ? (
            <label>
              Subject<select name="subject">{options(d.subjects)}</select>
            </label>
          ) : (
            <Field name="subject" label="Subject" />
          )}
          <label>
            Term<select name="term">{options(["TERM_1", "TERM_2", "TERM_3"])}</select>
          </label>
          {rows.map((row, i) => (
            <div className="desk-rule wide" key={i}>
              {(["label", "score", "max"] as const).map((key) => (
                <label key={key}>
                  {key === "label"
                    ? "Criterion " + (i + 1)
                    : key === "score"
                      ? "Awarded"
                      : "Out of"}
                  <input
                    required
                    type={key === "label" ? "text" : "number"}
                    maxLength={70}
                    min={key === "max" ? 1 : 0}
                    max={key === "score" ? Number(row.max) : 500}
                    value={row[key]}
                    onChange={(e) =>
                      setRows(
                        rows.map((r, j) => (i === j ? { ...r, [key]: e.target.value } : r)),
                      )
                    }
                  />
                </label>
              ))}
              <button
                type="button"
                disabled={rows.length === 1}
                className="workspace-icon-button"
                aria-label={"Remove criterion " + (i + 1)}
                onClick={() => setRows(rows.filter((_, j) => j !== i))}
              >
                <Trash2 size={15} />
              </button>
            </div>
          ))}
          <div className="wide desk-toolbar">
            <button
              type="button"
              className="workspace-secondary"
              disabled={rows.length >= 20}
              onClick={() => setRows([...rows, criterion()])}
            >
              <Plus size={15} />
              Criterion
            </button>
          </div>
          <label className="wide desk-check">
            <input required type="checkbox" />I checked the student, rubric and marks before
            sharing this result.
          </label>
          <button className="workspace-primary wide">Publish result</button>
        </fieldset>
      </form>
      {message && <p role="alert">{message}</p>}
    </>
  );
}
