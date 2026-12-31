import { useState, useEffect, useRef, lazy, Suspense } from "react";
import { createRoot } from "react-dom/client";
import {
  HashRouter,
  Link,
  Route,
  Routes,
  Navigate,
  useLocation,
  useNavigate,
} from "react-router-dom";
import {
  ArrowLeft,
  ArrowRight,
  BookOpenCheck,
  Bell,
  CalendarDays,
  CheckCheck,
  ChevronRight,
  CircleUserRound,
  ClipboardCheck,
  Eye,
  EyeOff,
  Home,
  LogOut,
  RefreshCw,
  WifiOff,
  ShieldCheck,
} from "lucide-react";
import "../workspace.css";
import "../pages/desk/desk.css";
import "./mobile.css";
import mark from "./mark.svg";
import { AccessibleDialog } from "../components/common/AccessibleDialog";
import {
  GraduationCap,
  CheckCircle2,
  UsersRound,
  Presentation,
  BriefcaseBusiness,
  School,
  LockKeyhole,
  UserRound,
  ArrowUpRight,
} from "lucide-react";
import {
  api,
  apiFetch,
  getToken,
  setStoredUser,
  clearToken,
  SESSION_EXPIRED_EVENT,
  type User,
} from "../services/api";
import type { Highlights } from "../../../server/src/desk/types";
import { pages } from "../pages/desk/directory";
import { pretty } from "../pages/desk/format";
import {
  isAdmin,
  isFamily,
  roleNames,
  secondary,
  dailyTools,
  registers,
  type Tool,
  type Role,
} from "./tools";
import { Load, Loading, Retry, Empty } from "./load";
import { Leave, Roll, Homework, Timetable } from "./Daily";
const Registers = lazy(() => import("./Registers"));
const android = navigator.userAgent.includes("ScholaxysAndroid/");
const href = (k: Tool) => (registers.some((r) => r === k) ? "/desk/" + k : "/" + k);
const label = (tool: Tool, role: Role): [string, typeof Home, string] => {
  switch (tool) {
    case "timetable":
      return ["Timetable", CalendarDays, "Weekly classes"];
    case "homework":
      return ["Homework", BookOpenCheck, "Work due"];
    case "roll":
      return [
        role === "TEACHER" ? "Take attendance" : "Attendance",
        ClipboardCheck,
        "Class register",
      ];
    case "leave":
      return [isAdmin(role) ? "Approvals" : "Leave", CalendarDays, "Leave requests"];
    default:
      return [pages[tool][0], pages[tool][1], pages[tool][2]];
  }
};
function Logo() {
  return (
    <div className="wordmark">
      <img src={mark} width="34" height="34" alt="" />
      Scholaxys
    </div>
  );
}
const roleIcons = {
  STUDENT: GraduationCap,
  PARENT: UsersRound,
  TEACHER: Presentation,
  STAFF: BriefcaseBusiness,
  SCHOOL_ADMIN: School,
  SUPER_ADMIN: ShieldCheck,
};
function SignIn({ login }: { login: (u: User) => void }) {
  const [busy, wait] = useState(false),
    [show, reveal] = useState(false),
    [error, set] = useState("");
  const [role, choose] = useState<Role | "">(""),
    [help, open] = useState(false);
  useEffect(() => {
    Object.assign(window, {
      scholaxysBack: () => {
        if (!help) return false;
        open(false);
        return true;
      },
    });
    return () => {
      Reflect.deleteProperty(window, "scholaxysBack");
    };
  }, [help]);
  return (
    <main className="signin">
      <div className="school-sky">
        <Logo />
      </div>
      <section className="signin-sheet">
        <h1>Welcome back</h1>
        <p>Select your role and sign in to Scholaxys.</p>
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            if (busy) return;
            if (!role) {
              set("Choose your school role first.");
              return;
            }
            const f = new FormData(e.currentTarget);
            wait(true);
            set("");
            try {
              login(
                (await api.login(String(f.get("username")).trim(), String(f.get("password")), role))
                  .user,
              );
            } catch (e) {
              set((e as Error).message);
            } finally {
              wait(false);
            }
          }}
        >
          <fieldset className="role-grid" aria-label="School role">
            {(Object.keys(roleNames) as Role[]).map((id) => {
              const Icon = roleIcons[id];
              return (
                <label key={id} data-picked={id === role}>
                  <input
                    type="radio"
                    name="role"
                    value={id}
                    checked={id === role}
                    onChange={() => {
                      choose(id);
                      set("");
                    }}
                  />
                  <Icon size={22} />
                  {roleNames[id]}
                  {id === role && <CheckCircle2 className="picked" size={15} />}
                </label>
              );
            })}
          </fieldset>
          <label className="entry">
            School ID or email
            <span>
              <UserRound size={19} />
              <input
                name="username"
                placeholder="ID, username or email"
                autoComplete="username"
                autoCapitalize="none"
                spellCheck={false}
                maxLength={254}
                required
              />
            </span>
          </label>
          <label className="entry">
            Password
            <span>
              <LockKeyhole size={18} />
              <input
                type={show ? "text" : "password"}
                name="password"
                placeholder="Enter your password"
                autoComplete="current-password"
                required
                maxLength={128}
              />
              <button
                type="button"
                aria-label={show ? "Hide password" : "Show password"}
                onClick={() => reveal(!show)}
              >
                {show ? <EyeOff size={19} /> : <Eye size={19} />}
              </button>
            </span>
          </label>
          {error && <p role="alert">{error}</p>}
          <button type="submit" className="primary" disabled={busy}>
            {busy ? "Signing in…" : "Sign in"}
            <ArrowRight size={19} />
          </button>
        </form>
        <footer>
          <button className="plain" onClick={() => open(true)}>
            Need help signing in?
          </button>
          {!android && (
            <a href="/">
              Full website <ArrowUpRight size={15} />
            </a>
          )}
        </footer>
      </section>
      {help && (
        <AccessibleDialog className="box assist" title="Sign-in help" onClose={() => open(false)}>
          <h2>Sign-in help</h2>
          <p>
            Choose the role your school assigned to you. Use the ID, username or email linked to
            that account.
          </p>
          <p>
            If you forgot your password, need approval or can’t find your child, contact your school
            office. Never share your password.
          </p>
          <button className="primary" onClick={() => open(false)}>
            Back to sign in
          </button>
        </AccessibleDialog>
      )}
    </main>
  );
}
function Updates() {
  const [tab, choose] = useState("Inbox"),
    [error, set] = useState("");
  return (
    <>
      <div className="tabs">
        {["Inbox", "School notices"].map((x) => (
          <button key={x} aria-pressed={tab === x} onClick={() => choose(x)}>
            {x}
          </button>
        ))}
      </div>
      {error && <p role="alert">{error}</p>}
      {tab === "Inbox" ? (
        <Load id="inbox" read={api.getNotifications}>
          {({ notifications, unreadCount }, refresh) => (
            <>
              {unreadCount > 0 && (
                <button
                  className="plain"
                  onClick={async () => {
                    try {
                      await api.markAllNotificationsRead();
                      set("");
                      refresh();
                    } catch (e) {
                      set((e as Error).message);
                    }
                  }}
                >
                  <CheckCheck size={18} />
                  Mark all as read
                </button>
              )}
              {!notifications.length && <Empty>You’re all caught up.</Empty>}
              {notifications.map((n) => (
                <article className="box" key={n.id}>
                  <small>
                    {pretty(n.created_at)}
                    {!n.is_read ? " · Unread" : ""}
                  </small>
                  <h2>{n.title}</h2>
                  <p>{n.message}</p>
                  {!n.is_read && (
                    <button
                      className="plain"
                      onClick={async () => {
                        try {
                          await api.markNotificationRead(n.id);
                          set("");
                          refresh();
                        } catch (e) {
                          set((e as Error).message);
                        }
                      }}
                    >
                      Mark as read
                    </button>
                  )}
                </article>
              ))}
            </>
          )}
        </Load>
      ) : (
        <Load id="notices" read={() => api.getAnnouncements()}>
          {({ announcements }) => (
            <>
              {!announcements.length && <Empty>No school notices yet.</Empty>}
              {announcements.map((n) => (
                <article className="box" key={n.id}>
                  <small>
                    {pretty(n.publish_date)} · {n.author_name}
                  </small>
                  <h2>{n.title}</h2>
                  <p>{n.content}</p>
                </article>
              ))}
            </>
          )}
        </Load>
      )}
    </>
  );
}
function Profile({ user, logout }: { user: User; logout: () => void }) {
  return (
    <>
      <section className="box">
        <h2>{user.fullName}</h2>
        <p>{roleNames[user.role]}</p>
        <p>{user.email}</p>
      </section>
      {isFamily(user.role) && (
        <Link className="row box" to="/leave">
          <CalendarDays />
          Leave requests
          <ChevronRight />
        </Link>
      )}
      <Link className="row box" to="/desk/help">
        <ShieldCheck />
        Contact the school office
        <ChevronRight />
      </Link>
      <details className="box">
        <summary>Privacy and account access</summary>
        <p>
          Scholaxys uses your school account to display records and send your changes to the school.
          This device keeps your sign-in session until you sign out or it expires. Sign out on
          shared devices.
        </p>
        <p>
          Only authorised staff actions can request your location. Check-in verifies the school
          boundary. Bus sharing sends the latest position to the school for linked families while
          sharing is active. Use Stop sharing before leaving the bus.
        </p>
        <p>
          For corrections, deletion requests or help with access, contact your school office through
          Help desk.
        </p>
      </details>
      {!android && (
        <a className="plain" href="/dashboard">
          Full workspace <ArrowRight size={16} />
        </a>
      )}
      <button className="plain" onClick={logout}>
        <LogOut size={18} />
        Sign out
      </button>
    </>
  );
}
const shortNames: Partial<Record<Tool, string>> = {
  progress: "Progress",
  attendance: "My shift",
  visitors: "Visitors",
  bus: "School bus",
  fees: "Fees",
  lessons: "Lessons",
  roll: "Attendance",
  help: "Help desk",
  cover: "Class cover",
  resources: "Resources",
};
function Today({ user, info, options }: { user: User; info: Highlights; options: Tool[] }) {
  const { role } = user;
  const main = role === "PARENT" ? "roll" : options[0];
  const [, Icon] = label(main, role);
  const metric = (k: Tool) => (k in pages ? info.metrics[k as keyof typeof pages] : undefined);
  const name = user.fullName
    .split(" ")
    .slice(0, /^(mr|ms|mrs|dr)\.?$/i.test(user.fullName.split(" ")[0]) ? 2 : 1)
    .join(" ");
  const items = options.filter((k) => k !== main);
  if (isFamily(role)) items.push("leave");

  const title =
    role === "TEACHER"
      ? "Take attendance"
      : isAdmin(role)
        ? "Review admissions"
        : role === "STAFF"
          ? "Staff attendance"
          : role === "PARENT"
            ? "Check attendance"
            : "Open homework";
  return (
    <div className="today">
      <div className="day">
        <small>
          {new Date(info.today + "T12:00:00").toLocaleDateString("en-IN", {
            weekday: "short",
            day: "numeric",
            month: "short",
          })}
        </small>
        <h1>Hello, {name}</h1>
        <p>{roleNames[role]}</p>
      </div>
      <Link className="lead" to={href(main)}>
        <span className="action-mark">
          <Icon size={24} />
        </span>
        <div>
          <h2>{title}</h2>
          <p>
            {metric(main) ||
              (isFamily(role)
                ? main === "roll"
                  ? "View each child’s register"
                  : "Assignments and due dates"
                : "Choose an assigned class")}
          </p>
        </div>
        <ChevronRight size={22} />
      </Link>
      <h2>Quick access</h2>
      <div className="quick">
        {items.map((k) => {
          const [name, Symbol] = label(k, role);
          return (
            <Link to={href(k)} key={k}>
              <span>
                <Symbol size={23} />
              </span>
              {isAdmin(role) && k === "attendance" ? "Staff register" : shortNames[k] || name}
            </Link>
          );
        })}
      </div>
      {info.alerts.length > 0 && (
        <>
          <h2>Needs attention</h2>
          {info.alerts.slice(0, 3).map((a, i) => (
            <div className="box" key={i}>
              <strong>{a.name}</strong>
              <p>{a.detail}</p>
            </div>
          ))}
        </>
      )}
      <div className="subhead">
        <h2>Latest updates</h2>
        <Link to="/updates">
          See all <ArrowRight size={15} />
        </Link>
      </div>
      <Load id="recent" read={api.getNotifications}>
        {({ notifications }) =>
          !notifications.length ? (
            <Empty>No new updates from school.</Empty>
          ) : (
            <section className="latest">
              {notifications.slice(0, 3).map((n) => (
                <Link key={n.id} to="/updates">
                  <Bell size={19} />
                  <div>
                    <strong>{n.title}</strong>
                    <small>{pretty(n.created_at)}</small>
                  </div>
                  <ChevronRight size={17} />
                </Link>
              ))}
            </section>
          )
        }
      </Load>
    </div>
  );
}
function Workspace({ user, logout }: { user: User; logout: () => void }) {
  const { pathname } = useLocation(),
    navigate = useNavigate(),
    [stamp, bump] = useState(0);
  const home = pathname === "/",
    role = user.role,
    second = secondary(role);
  const menu = [
    ["/", "Home", Home],
    [href(second), label(second, role)[0], CalendarDays],
    ["/updates", "Updates", Bell],
    ["/account", "Account", CircleUserRound],
  ] as const;
  const reload = useRef<() => void>(() => {});
  const back = () => {
    navigate("/", { replace: true });
    reload.current();
  };
  useEffect(() => {
    window.scrollTo(0, 0);
    Object.assign(window, {
      scholaxysBack: () => {
        if (document.querySelector("[role=dialog]")) {
          document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
          return true;
        }
        if (home) return false;
        back();
        return true;
      },
    });
    return () => {
      Reflect.deleteProperty(window, "scholaxysBack");
    };
  }, [pathname]);
  return (
    <Load
      id={user.id}
      fallback={
        <button className="plain" onClick={logout}>
          Sign out
        </button>
      }
      read={() => apiFetch<Highlights>("/desk/overview")}
    >
      {(info, refresh) => {
        reload.current = refresh;
        const tools = dailyTools(role, info.sections);
        const routes = new Set([
          ...tools,
          second,
          "leave",
          ...(isAdmin(role) ? ["timetable"] : []),
          "help",
        ]);
        const active = [...routes].find((k) => href(k as Tool) === pathname) as Tool | undefined;
        const heading = active
          ? label(active, role)[0]
          : menu.find(([path]) => path === pathname)?.[1];
        return (
          <>
            <header className="bar">
              {home ? (
                <Logo />
              ) : (
                <>
                  <button aria-label="Back to home" onClick={back}>
                    <ArrowLeft />
                  </button>
                  <h1>{heading}</h1>
                </>
              )}
              <button
                aria-label="Refresh"
                onClick={() => {
                  bump((x) => x + 1);
                  refresh();
                }}
              >
                <RefreshCw size={19} />
              </button>
              {home && (
                <Link to="/account" className="avatar" aria-label="Open profile">
                  {user.fullName
                    .split(" ")
                    .filter(Boolean)
                    .slice(-2)
                    .map((p) => p[0])
                    .join("")
                    .toUpperCase()}
                </Link>
              )}
            </header>
            <main className="content" key={stamp}>
              <Suspense fallback={<Loading />}>
                <Routes>
                  <Route path="/" element={<Today user={user} info={info} options={tools} />} />
                  <Route path="/updates" element={<Updates />} />
                  <Route path="/account" element={<Profile user={user} logout={logout} />} />
                  <Route path="/leave" element={<Leave role={role} today={info.today} />} />
                  {routes.has("roll") && (
                    <Route path="/roll" element={<Roll user={user} today={info.today} />} />
                  )}
                  {routes.has("timetable") && (
                    <Route
                      path="/timetable"
                      element={<Timetable user={user} today={info.today} />}
                    />
                  )}
                  {routes.has("homework") && (
                    <Route path="/homework" element={<Homework role={role} />} />
                  )}
                  {registers
                    .filter((k) => routes.has(k) && info.sections.includes(k))
                    .map((k) => (
                      <Route key={k} path={href(k)} element={<Registers key={k} name={k} />} />
                    ))}
                  <Route path="*" element={<Navigate to="/" replace />} />
                </Routes>
              </Suspense>
            </main>
            <nav className="dock" aria-label="Main">
              {menu.map(([path, title, Icon]) => (
                <Link
                  key={path}
                  to={path}
                  replace
                  aria-current={pathname === path ? "page" : undefined}
                  onClick={() => {
                    if (path === "/") refresh();
                  }}
                >
                  <Icon size={22} />
                  {title}
                </Link>
              ))}
            </nav>
          </>
        );
      }}
    </Load>
  );
}
function App() {
  const [user, set] = useState<User>(),
    [error, fail] = useState(""),
    [checking, wait] = useState(!!getToken());
  const [offline, disconnect] = useState(!navigator.onLine),
    navigate = useNavigate();
  const logout = () => {
    clearToken();
    set(undefined);
    fail("");
    wait(false);
    navigate("/", { replace: true });
  };
  const restore = async () => {
    wait(true);
    fail("");
    try {
      const u = await api.getMe();
      if (getToken()) {
        setStoredUser(u);
        set(u);
      }
    } catch (e) {
      if (getToken()) fail((e as Error).message);
    } finally {
      wait(false);
    }
  };
  useEffect(() => {
    if (getToken()) void restore();
    const network = () => disconnect(!navigator.onLine);
    const storage = (event: StorageEvent) => {
      if (event.key === "campusos_token" || !event.key) {
        set(undefined);
        if (getToken()) void restore();
        else logout();
      }
    };
    window.addEventListener("online", network);
    window.addEventListener("offline", network);
    window.addEventListener("storage", storage);
    window.addEventListener(SESSION_EXPIRED_EVENT, logout);
    return () => {
      window.removeEventListener("online", network);
      window.removeEventListener("offline", network);
      window.removeEventListener("storage", storage);
      window.removeEventListener(SESSION_EXPIRED_EVENT, logout);
    };
  }, []);
  return (
    <div className="workspace-shell phone" data-workspace-theme="light">
      {offline && (
        <p className="offline" role="status">
          <WifiOff size={16} />
          Offline. Reconnect to update school records.
        </p>
      )}
      {checking ? (
        <Loading />
      ) : error ? (
        <>
          <Retry message={error} retry={restore} />
          <button className="plain" onClick={logout}>
            Sign out
          </button>
        </>
      ) : user ? (
        <Workspace key={user.id} user={user} logout={logout} />
      ) : (
        <SignIn
          login={(u) => {
            navigate("/", { replace: true });
            set(u);
          }}
        />
      )}
    </div>
  );
}
createRoot(document.getElementById("root")!).render(
  <HashRouter>
    <App />
  </HashRouter>,
);
