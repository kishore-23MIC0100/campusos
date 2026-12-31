import { useRef, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import {
  Bell,
  BookOpenCheck,
  CalendarDays,
  CalendarRange,
  Check,
  ChevronRight,
  ClipboardCheck,
  Home,
  LogOut,
  Pin,
  Search,
  Timer,
  X,
  type LucideIcon,
} from "lucide-react";
import { AccessibleDialog } from "../components/common/AccessibleDialog";
import { pages } from "../pages/desk/directory";
import { roleNames, isAdmin, href, type Role, type Tool } from "./tools";
import type { User } from "../services/api";

export const menu = [
  ["/", "Home", Home],
  ["/planner", "Planner", CalendarRange],
  ["/focus", "Focus", Timer],
  ["/updates", "Inbox", Bell],
] as const;
export const accents = ["Iris", "Ocean", "Mint", "Coral"] as const;
export type Accent = (typeof accents)[number];
export const initials = (name: string) =>
  name
    .split(" ")
    .filter(Boolean)
    .slice(-2)
    .map((p) => p[0])
    .join("")
    .toUpperCase();
const aliases: Partial<Record<Tool, string>> = {
  fees: "payment dues receipts money tuition",
  roll: "presence mark attendance absent register",
  timetable: "schedule periods class",
  homework: "assignments submit",
  leave: "holiday sick approval",
  attendance: "check in check out shift clock",
  bus: "transport pickup drop location route",
  resources: "library hostel books equipment",
  help: "contact support office request",
  lessons: "class recap notes video",
  progress: "exam marks scores results",
  visitors: "gate pass",
};
const labels: Partial<Record<Tool, string>> = {
  progress: "Progress",
  attendance: "My shift",
  visitors: "Visitors",
  bus: "School bus",
  fees: "Fees",
  lessons: "Lessons",
  roll: "Attendance",
  help: "Help desk",
  cover: "Class cover",
  reviews: "Reviews",
  duties: "Staff duties",
  privacy: "Consent",
  resources: "Resources",
};
export function tool(key: Tool, role: Role): { name: string; icon: LucideIcon; short: string } {
  if (key === "roll")
    return {
      name: role === "TEACHER" ? "Take attendance" : "Attendance",
      icon: ClipboardCheck,
      short: "Attendance",
    };
  if (key === "homework") return { name: "Homework", icon: BookOpenCheck, short: "Homework" };
  if (key === "timetable") return { name: "Timetable", icon: CalendarDays, short: "Timetable" };
  if (key === "leave")
    return {
      name: isAdmin(role) ? "Leave approvals" : "Leave requests",
      icon: CalendarDays,
      short: isAdmin(role) ? "Approvals" : "Leave",
    };
  return {
    name: pages[key][0],
    icon: pages[key][1],
    short: isAdmin(role) && key === "attendance" ? "Staff register" : labels[key] || pages[key][0],
  };
}
const groups: [string, Tool[]][] = [
  ["Learning", ["timetable", "homework", "lessons", "roll", "progress", "cover"]],
  ["Campus", ["bus", "resources", "visitors", "fees", "admissions"]],
  ["People & support", ["attendance", "leave", "reviews", "duties", "privacy", "help"]],
];
export function Explore({
  user,
  available,
  pins,
  changePins,
  close,
  accent,
  theme,
  logout,
  editing,
}: {
  user: User;
  available: Tool[];
  pins: Tool[];
  changePins: (p: Tool[]) => void;
  close: () => void;
  accent: Accent;
  theme: (t: Accent) => void;
  logout: () => void;
  editing: boolean;
}) {
  const [filter, set] = useState(""),
    [swap, replace] = useState<Tool>(),
    start = useRef<number | null>(null);
  const { pathname } = useLocation();
  const query = filter.trim().toLowerCase();
  const toggle = (key: Tool) => {
    if (pins.includes(key)) {
      changePins(pins.filter((p) => p !== key));
      replace(undefined);
      return;
    }
    if (pins.length >= 4) {
      replace(key);
      return;
    }
    changePins([...pins, key]);
    replace(undefined);
  };
  const matched = available.filter((k) => {
    const item = tool(k, user.role);
    return [item.name, item.short, k, aliases[k]].join(" ").toLowerCase().includes(query);
  });
  const links = menu.filter(([, name]) => !editing && name.toLowerCase().includes(query));
  return (
    <AccessibleDialog
      className="side-sheet"
      title="Explore"
      onClose={close}
      focusFirstField={false}
    >
      <div
        className="side-inner"
        onTouchStart={(e) => (start.current = e.touches[0].clientX)}
        onTouchEnd={(e) => {
          if (start.current !== null && start.current - e.changedTouches[0].clientX > 85) close();
          start.current = null;
        }}
      >
        <div className="side-title">
          <h2>{editing ? "Edit shortcuts" : "Explore"}</h2>
          <button className="round" aria-label="Close menu" onClick={close}>
            <X size={21} />
          </button>
        </div>
        {!editing && (
          <Link className="side-person" to="/account" onClick={close}>
            <span className="avatar">{initials(user.fullName)}</span>
            <span>
              <b>{user.fullName}</b>
              <small>{roleNames[user.role]} · Account</small>
            </span>
            <ChevronRight size={18} />
          </Link>
        )}
        <label className="tool-search">
          <Search size={19} />
          <input
            aria-label="Search tools"
            type="search"
            value={filter}
            placeholder="Search tools"
            onChange={(e) => {
              set(e.target.value);
              replace(undefined);
            }}
          />
        </label>
        <div className="pin-hint" role="status">
          Pin up to 4 shortcuts on Home <b>{pins.length}/4</b>
        </div>
        {links.length > 0 && (
          <nav className="side-links">
            {links.map(([to, name, Icon]) => (
              <Link
                key={to}
                to={to}
                aria-current={pathname === to ? "page" : undefined}
                onClick={close}
              >
                <Icon size={19} />
                {name}
              </Link>
            ))}
          </nav>
        )}
        {!links.length && !matched.length && (
          <p className="muted">No matching tools. Try another name.</p>
        )}
        {groups.map(([title, entries]) => {
          const list = entries.filter((e) => matched.includes(e));
          return (
            list.length > 0 && (
              <section key={title} className="menu-group">
                <h3>{title}</h3>
                {list.map((k) => {
                  const { name, icon: Icon } = tool(k, user.role),
                    pinned = pins.includes(k);
                  return (
                    <div key={k} className="tool-line">
                      {editing ? (
                        <button onClick={() => toggle(k)}>
                          <Icon size={20} />
                          {name}
                        </button>
                      ) : (
                        <Link
                          to={href(k)}
                          aria-current={pathname === href(k) ? "page" : undefined}
                          onClick={close}
                        >
                          <Icon size={20} />
                          {name}
                        </Link>
                      )}
                      <button
                        aria-pressed={pinned}
                        aria-label={(pinned ? "Unpin " : "Pin ") + name}
                        onClick={() => toggle(k)}
                        className="pin"
                      >
                        {pinned ? <Pin size={17} fill="currentColor" /> : <Pin size={17} />}
                      </button>
                    </div>
                  );
                })}
              </section>
            )
          );
        })}
        {!filter && !editing && (
          <>
            <section className="menu-group">
              <h3>Accent color</h3>
              <div className="swatches">
                {accents.map((t) => (
                  <button
                    key={t}
                    data-accent={t}
                    aria-label={t}
                    aria-pressed={accent === t}
                    onClick={() => theme(t)}
                  >
                    {accent === t && <Check size={18} />}
                  </button>
                ))}
              </div>
            </section>
            <button className="side-signout" onClick={logout}>
              <LogOut size={18} />
              Sign out
            </button>
          </>
        )}
        {swap ? (
          <div role="group" aria-label="Replace a shortcut" className="pin-replace">
            <div className="side-title">
              <h3>Replace a shortcut with {tool(swap, user.role).short}</h3>
              <button
                className="round"
                aria-label="Cancel replacement"
                onClick={() => replace(undefined)}
              >
                <X size={18} />
              </button>
            </div>
            <div>
              {pins.map((old) => (
                <button
                  key={old}
                  onClick={() => {
                    changePins(pins.map((p) => (p === old ? swap : p)));
                    replace(undefined);
                  }}
                >
                  {tool(old, user.role).short}
                </button>
              ))}
            </div>
          </div>
        ) : (
          editing && (
            <button className="primary pins-done" onClick={close}>
              Done
            </button>
          )
        )}
      </div>
    </AccessibleDialog>
  );
}
