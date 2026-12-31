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
  CalendarDays,
  CheckCheck,
  ChevronRight,
  LogOut,
  Menu,
  RefreshCw,
  WifiOff,
  ShieldCheck,
} from "lucide-react";
import "../workspace.css";
import "../pages/desk/desk.css";
import "./mobile.css";
import "./explore.css";
import { Logo, SignIn } from "./Auth";
import { Today } from "./Today";
import { Focus, useFocus } from "./Focus";
import { digits } from "./time";
import { Planner } from "./Planner";
import { accents, menu, Explore, type Accent, initials, tool } from "./navigation";
import {
  availableTools,
  readSetting,
  writeSetting,
  registers,
  roleNames,
  isFamily,
  safePins,
  href,
} from "./tools";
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
import { pretty } from "../pages/desk/format";
import { Load, Loading, Retry, Empty } from "./load";
import { Leave, Roll, Homework, Timetable } from "./Daily";
const Registers = lazy(() => import("./Registers"));
const android = navigator.userAgent.includes("ScholaxysAndroid/");
function Updates({ count }: { count: (n: number) => void }) {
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
                      count(0);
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
                          count(Math.max(0, unreadCount - 1));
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
          shared devices. Your last role, shortcuts, accent and focus progress stay on this device
          after sign-out.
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
function Workspace({ user, logout }: { user: User; logout: () => void }) {
  const location = useLocation(),
    { pathname } = location,
    navigate = useNavigate(),
    [stamp, bump] = useState(0);
  const [drawer, show] = useState<"menu" | "edit" | null>(null);
  const [unread, count] = useState(0);
  const clock = useFocus(user.id);
  const storage = "scholaxys.mobile." + user.id;
  const [preferred, setPreferred] = useState<unknown>(() => readSetting(storage + ".pins", null));
  const [accent, setAccent] = useState<Accent>(() => {
    const value = readSetting<Accent>(storage + ".accent", "Iris");
    return accents.includes(value) ? value : "Iris";
  });
  const home = pathname === "/",
    role = user.role;
  const reload = useRef<() => void>(() => {});
  const back = () => {
    if (location.state?.fromPlanner) {
      navigate(-1);
      return;
    }
    navigate("/", { replace: true });
  };
  useEffect(() => {
    if (!home) return;
    let current = true;
    api
      .getNotifications()
      .then(({ unreadCount }) => {
        if (current) count(unreadCount);
      })
      .catch(() => {});
    return () => {
      current = false;
    };
  }, [home, stamp]);
  useEffect(() => {
    window.scrollTo(0, 0);
    show(null);
    if (home) reload.current();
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
        const tools = availableTools(role, info.sections);
        const active = tools.find((k) => href(k) === pathname);
        const heading = active
          ? tool(active, role).name
          : pathname === "/account"
            ? "Account"
            : menu.find(([path]) => path === pathname)?.[1];
        const pins = safePins(tools, preferred, role);
        const openMenu = (
          <button
            className="round menu-button"
            aria-label="Explore tools"
            aria-haspopup="dialog"
            aria-expanded={drawer !== null}
            onClick={() => show("menu")}
          >
            <Menu size={22} />
          </button>
        );
        return (
          <div className="mobile-shell" data-accent={accent}>
            <header className="bar">
              {home ? (
                <>
                  {openMenu}
                  <Logo />
                </>
              ) : (
                <>
                  <button className="round" aria-label="Back" onClick={back}>
                    <ArrowLeft size={21} />
                  </button>
                  <h1>{heading}</h1>
                </>
              )}
              <div className="bar-actions">
                {pathname !== "/focus" && (
                  <button
                    className="round"
                    aria-label="Refresh"
                    onClick={() => {
                      bump((n) => n + 1);
                      refresh();
                    }}
                  >
                    <RefreshCw size={18} />
                  </button>
                )}
                {home ? (
                  <Link to="/account" className="avatar" aria-label="Open profile">
                    {initials(user.fullName)}
                  </Link>
                ) : (
                  openMenu
                )}
              </div>
            </header>
            <main className="content" key={stamp}>
              <Suspense fallback={<Loading />}>
                <Routes>
                  <Route
                    path="/"
                    element={
                      <Today user={user} info={info} pins={pins} edit={() => show("edit")} />
                    }
                  />
                  <Route path="/planner" element={<Planner today={info.today} />} />
                  <Route path="/focus" element={<Focus {...clock} />} />
                  <Route path="/updates" element={<Updates count={count} />} />
                  <Route path="/account" element={<Profile user={user} logout={logout} />} />
                  <Route path="/leave" element={<Leave role={role} today={info.today} />} />
                  {tools.includes("roll") && (
                    <Route path="/roll" element={<Roll user={user} today={info.today} />} />
                  )}
                  {tools.includes("timetable") && (
                    <Route
                      path="/timetable"
                      element={<Timetable user={user} today={info.today} />}
                    />
                  )}
                  {tools.includes("homework") && (
                    <Route path="/homework" element={<Homework role={role} />} />
                  )}
                  {registers
                    .filter((k) => tools.includes(k))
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
                    if (path === "/" && home) refresh();
                  }}
                >
                  <span>
                    <Icon size={22} />
                    {path === "/updates" && unread > 0 && (
                      <b aria-label={unread + " unread"}>{Math.min(99, unread)}</b>
                    )}
                  </span>
                  {path === "/focus" && clock.clock.end ? digits(clock.clock.remaining) : title}
                </Link>
              ))}
            </nav>
            {drawer && (
              <Explore
                user={user}
                available={tools}
                pins={pins}
                editing={drawer === "edit"}
                accent={accent}
                theme={(a) => {
                  setAccent(a);
                  writeSetting(storage + ".accent", a);
                }}
                changePins={(p) => {
                  setPreferred(p);
                  writeSetting(storage + ".pins", p);
                }}
                close={() => show(null)}
                logout={logout}
              />
            )}
          </div>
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
