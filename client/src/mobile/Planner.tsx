import { useState, useEffect } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { ArrowRight, ChevronLeft, ChevronRight, CalendarDays, CalendarCheck2 } from "lucide-react";
import type { PlanItem, Week } from "../../../server/src/desk/planner";
import { api, apiFetch } from "../services/api";
import { pretty } from "../pages/desk/format";
import { Load, Empty } from "./load";
import { href } from "./tools";
import { isoShift, monday, weekDates } from "./time";

const endpoint = (selected: string) => "/desk/planner?start=" + monday(selected);
export const weekRequest = (selected: string) => apiFetch<Week>(endpoint(selected));
const parts = (day: string, options: Intl.DateTimeFormatOptions) =>
  new Date(day + "T12:00:00").toLocaleDateString("en-IN", options);
const path = (item: PlanItem) => {
  if (item.kind === "class") return "/timetable?date=" + item.day;
  if (item.kind === "event") return "/planner?day=" + item.day;
  if (item.kind === "homework") return "/homework?id=" + encodeURIComponent(item.assignment || "");
  return href(item.kind);
};
function Event({ item, refresh }: { item: PlanItem; refresh: () => void }) {
  const event = item.event!;
  const [busy, wait] = useState(false),
    [message, set] = useState("");
  return (
    <details className="event-detail">
      <summary>
        {event.joined ? "Registered" : event.open ? "Details & registration" : "Event details"}
      </summary>
      <p>{event.description}</p>
      {event.open && !event.joined && (
        <button
          disabled={busy}
          className="primary"
          onClick={async () => {
            wait(true);
            set("");
            try {
              const result = await api.rsvpEvent(event.id);
              set(result.message);
              refresh();
            } catch (e) {
              set((e as Error).message);
            } finally {
              wait(false);
            }
          }}
        >
          {busy ? "Registering…" : "Register for event"}
        </button>
      )}
      {message && <p role="status">{message}</p>}
    </details>
  );
}
function List({
  items,
  compact = false,
  refresh,
}: {
  items: PlanItem[];
  compact?: boolean;
  refresh?: () => void;
}) {
  return (
    <div className="agenda-list">
      {items.map((item, i) => {
        const content = (
          <>
            <div className="agenda-time">{item.start || "All day"}</div>
            <span className={"agenda-dot " + item.kind} />
            <div>
              <strong>{item.title}</strong>
              <small>{item.detail}</small>
            </div>
          </>
        );
        return item.event && !compact ? (
          <div className="plan-row" key={item.event.id}>
            {content}
            <Event item={item} refresh={refresh!} />
          </div>
        ) : (
          <Link
            className="plan-row"
            key={i}
            state={compact ? null : { fromPlanner: true }}
            to={path(item)}
          >
            {content}
            <ChevronRight size={17} />
          </Link>
        );
      })}
    </div>
  );
}
export function DayPreview({ today }: { today: string }) {
  const [now, setTime] = useState(() => new Date());
  useEffect(() => {
    const update = () => setTime(new Date());
    const id = window.setInterval(update, 60000);
    document.addEventListener("visibilitychange", update);
    return () => {
      clearInterval(id);
      document.removeEventListener("visibilitychange", update);
    };
  }, []);
  return (
    <section className="preview-day">
      <div className="subhead">
        <h2>Today’s plan</h2>
        <Link to="/planner?view=week">
          Full week <ArrowRight size={15} />
        </Link>
      </div>
      <Load id={today} read={() => weekRequest(today)}>
        {({ items, zone }) => {
          const todayItems = items.filter((i) => i.day === today);
          const time = now.toLocaleTimeString("en-GB", {
            hour: "2-digit",
            minute: "2-digit",
            timeZone: zone,
          });
          const remaining = todayItems.filter((i) => !i.end || i.end.slice(0, 5) > time);
          const next = items.find((i) => i.day > today);
          return todayItems.length ? (
            <List compact items={remaining.length ? remaining.slice(0, 3) : todayItems.slice(-3)} />
          ) : (
            <Link className="free-day" to={next ? "/planner?day=" + next.day : "/planner"}>
              <CalendarCheck2 />
              <div>
                <strong>Nothing scheduled today</strong>
                <small>
                  {next
                    ? "Next on " + pretty(next.day) + " · " + next.title
                    : "Explore the rest of your week"}
                </small>
              </div>
              <ChevronRight size={17} />
            </Link>
          );
        }}
      </Load>
    </section>
  );
}
export function Planner({ today }: { today: string }) {
  const [params, change] = useSearchParams(),
    candidate = params.get("day") || "";
  const picked =
    /^20\d\d-\d\d-\d\d$/.test(candidate) &&
    Number.isFinite(Date.parse(candidate)) &&
    isoShift(candidate, 0) === candidate
      ? candidate
      : today;
  const view = params.get("view") === "week" ? "week" : "day";
  const dates = weekDates(picked),
    set = (day: string, mode: "day" | "week" = view) =>
      change(mode === "week" ? { day, view: mode } : { day }, { replace: true });
  return (
    <>
      <div className="month">
        <button
          className="round"
          aria-label="Previous week"
          onClick={() => set(isoShift(picked, -7))}
        >
          <ChevronLeft />
        </button>
        <h2>{parts(picked, { month: "long", year: "numeric" })}</h2>
        <button className="round" aria-label="Next week" onClick={() => set(isoShift(picked, 7))}>
          <ChevronRight />
        </button>
      </div>
      <Load id={endpoint(picked)} read={() => weekRequest(picked)}>
        {({ items }, refresh) => {
          const shown =
            view === "day" ? [picked] : dates.filter((d) => items.some((i) => i.day === d));
          return (
            <>
              <div className="week-strip">
                {dates.map((d) => (
                  <button
                    key={d}
                    aria-pressed={d === picked}
                    aria-label={pretty(d)}
                    onClick={() => set(d, "day")}
                  >
                    <span>{parts(d, { weekday: "short" }).slice(0, 2)}</span>
                    <b>{Number(d.slice(-2))}</b>
                    <i className={items.some((i) => i.day === d) ? "busy" : ""} />
                  </button>
                ))}
              </div>
              <div className="week-nav">
                <div className="tabs">
                  {(["day", "week"] as const).map((v) => (
                    <button key={v} aria-pressed={view === v} onClick={() => set(picked, v)}>
                      {v === "day" ? "Day" : "Week"}
                    </button>
                  ))}
                </div>
                <button className="plain" onClick={() => set(today, "day")}>
                  <CalendarDays size={17} />
                  Today
                </button>
              </div>
              {!shown.length && <Empty>Nothing scheduled this week.</Empty>}
              {shown.map((d) => {
                const events = items.filter((i) => i.day === d);
                return (
                  <section key={d} className="plan-day">
                    <h2>
                      {d === today ? "Today" : parts(d, { weekday: "long" })} · {pretty(d)}
                    </h2>
                    {events.length ? (
                      <List items={events} refresh={refresh} />
                    ) : (
                      <Empty>Nothing scheduled for this day.</Empty>
                    )}
                  </section>
                );
              })}
            </>
          );
        }}
      </Load>
    </>
  );
}
