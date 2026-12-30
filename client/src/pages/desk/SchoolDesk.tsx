import { useEffect, useState, useRef } from "react";
import { Link, useNavigate, useParams, useSearchParams } from "react-router-dom";
import {
  ArrowLeft,
  ArrowUpRight,
  RefreshCw,
  CalendarDays,
  TriangleAlert,
  CheckCircle2,
} from "lucide-react";
import { apiFetch } from "../../services/api";
import { pages } from "./directory";
import "./desk.css";
import { Panel, Select, type Save, type Props } from "./kit";
import { pretty } from "./format";
import { Fees, Admissions } from "./Office";
import { Progress, Lessons, Cover } from "./Learning";
import { BusRegister } from "./BusRegister";
import { Families, Reviews } from "./People";
import { Grading } from "./Grading";
import { Papers } from "./Papers";
import { Attendance, Visitors, Resources, Help, Duties } from "./Campus";
import { Privacy, Wellbeing } from "./Privacy";
import type { Desk, Highlights, Section } from "../../../../server/src/desk/types";

function Overview({ summary }: { summary: Highlights }) {
  return (
    <>
      <section className="desk-banner">
        <div>
          <div className="desk-date">
            <CalendarDays size={16} />
            {pretty(summary.today)}
          </div>
          <h1>School desk</h1>
          <p>Open a register, review a request or pick up where you left off.</p>
        </div>
        <img alt="" src="/real_school_quadrangle.jpg" />
      </section>
      {summary.alerts.length > 0 && (
        <Panel title="Needs attention" aside={<TriangleAlert size={18} />}>
          <p className="desk-muted">
            Overdue balances and attendance below 75% across the last 5 to 20 marked classes,
            excluding excused absences.
          </p>
          <div className="desk-alerts">
            {summary.alerts.map((a, i) => (
              <Link
                key={i}
                to={
                  a.detail.startsWith("₹")
                    ? "/desk/fees?student=" + encodeURIComponent(a.student)
                    : "/attendance"
                }
              >
                <strong>{a.name}</strong>
                {a.detail}
                <ArrowUpRight size={15} />
              </Link>
            ))}
          </div>
        </Panel>
      )}
      <div className="desk-tools">
        {summary.sections.map((k) => {
          const [label, Icon, desc] = pages[k];
          return (
            <Link to={"/desk/" + k} key={k}>
              <div>
                <Icon size={21} />
                <ArrowUpRight size={17} />
              </div>
              <h2>{label}</h2>
              <p>{desc}</p>
              {summary.metrics[k] && <strong>{summary.metrics[k]}</strong>}
            </Link>
          );
        })}
      </div>
    </>
  );
}
const modules: { [K in Section]: React.ComponentType<Props<K>> } = {
  families: Families,
  reviews: Reviews,
  bus: BusRegister,
  grading: Grading,
  admissions: Admissions,
  fees: Fees,
  lessons: Lessons,
  progress: Progress,
  papers: Papers,
  cover: Cover,
  attendance: Attendance,
  visitors: Visitors,
  resources: Resources,
  privacy: Privacy,
  help: Help,
  duties: Duties,
  wellbeing: Wellbeing,
};
function Module<K extends Section>({
  section,
  data,
  save,
  busy,
}: {
  section: K;
  data: Desk<K>;
  save: Save;
  busy: boolean;
}) {
  const Page: React.ComponentType<Props<K>> = modules[section];
  return <Page data={data} save={save} busy={busy} />;
}
export default function SchoolDesk() {
  const { section = "overview" } = useParams();
  return (
    <div className="desk">
      <Workspace key={section} section={section} />
    </div>
  );
}
function Workspace({ section }: { section: string }) {
  const [search] = useSearchParams(),
    navigate = useNavigate(),
    [notice, setNotice] = useState("");
  const endpoint =
    "/desk/" + encodeURIComponent(section) + (search.size ? "?" + search.toString() : "");
  const [result, set] = useState<{ url: string; data: Desk<Section> | Highlights }>(),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false),
    [revision, refresh] = useState(0);
  useEffect(() => {
    if (!notice) return;
    const timer = window.setTimeout(() => setNotice(""), 3200);
    return () => clearTimeout(timer);
  }, [notice, revision]);
  const writing = useRef(false);
  const data = result?.url === endpoint ? result.data : undefined;
  useEffect(() => {
    const controller = new AbortController();
    apiFetch<Desk<Section> | Highlights>(endpoint, { signal: controller.signal })
      .then((data) => {
        if (!controller.signal.aborted) {
          setError("");
          set({ url: endpoint, data });
        }
      })
      .catch((e) => {
        if (!controller.signal.aborted) setError(e.message);
      });
    return () => controller.abort();
  }, [endpoint, revision]);
  const save: Save = async (action, fields) => {
    if (writing.current) throw new Error("Please wait for the previous change to save.");
    writing.current = true;
    setBusy(true);
    try {
      const response = await apiFetch<Awaited<ReturnType<Save>>>(endpoint, {
        method: "POST",
        body: JSON.stringify({ ...fields, action }),
      });
      if (action !== "locate") setNotice(response.message);
      refresh((n) => n + 1);
      return response;
    } finally {
      writing.current = false;
      setBusy(false);
    }
  };
  const active = section as Section;
  return (
    <>
      <div className="desk-toolbar">
        <Link to={section === "overview" ? "/dashboard" : "/desk"}>
          <ArrowLeft size={15} />
          {section === "overview" ? "Dashboard" : "School desk"}
        </Link>
        <div className="desk-actions">
          {data && section !== "overview" && (
            <Select label="Switch tool" value={section} set={(s) => navigate("/desk/" + s)}>
              {data.sections.map((k) => (
                <option key={k} value={k}>
                  {pages[k][0]}
                </option>
              ))}
            </Select>
          )}
          <button
            disabled={busy}
            className="workspace-secondary"
            aria-label="Refresh register"
            onClick={() => refresh((n) => n + 1)}
          >
            <RefreshCw size={15} />
          </button>
        </div>
      </div>
      {notice && (
        <div role="status" className="desk-notice">
          <CheckCircle2 size={16} />
          {notice}
        </div>
      )}
      {error ? (
        <div className="desk-panel">
          <p role="alert">{error}</p>
          <button className="workspace-secondary" onClick={() => refresh((n) => n + 1)}>
            Try again
          </button>
        </div>
      ) : !data ? (
        <div className="desk-empty" role="status">
          Loading school records…
        </div>
      ) : "metrics" in data ? (
        <Overview summary={data} />
      ) : (
        <>
          <header>
            <h1>{pages[active][0]}</h1>
            <p>{pages[active][2]}</p>
          </header>
          <Module section={active} data={data} save={save} busy={busy} />
        </>
      )}
    </>
  );
}
