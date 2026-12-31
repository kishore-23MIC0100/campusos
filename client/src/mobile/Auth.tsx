import { useState, useEffect } from "react";
import {
  ArrowRight,
  ArrowUpRight,
  EyeOff,
  Eye,
  CheckCircle2,
  GraduationCap,
  BriefcaseBusiness,
  UsersRound,
  Presentation,
  School,
  ShieldCheck,
  LockKeyhole,
  UserRound,
  X,
  ChevronDown,
  CircleHelp,
} from "lucide-react";
import { AccessibleDialog } from "../components/common/AccessibleDialog";
import { api, type User } from "../services/api";
import { readSetting, writeSetting, roleNames, type Role } from "./tools";
import backpack from "./backpack.webp";
import mark from "./mark.svg";
const remembered = "scholaxys.last-role";
const icons = {
  STUDENT: GraduationCap,
  PARENT: UsersRound,
  TEACHER: Presentation,
  STAFF: BriefcaseBusiness,
  SCHOOL_ADMIN: School,
  SUPER_ADMIN: ShieldCheck,
};
export function Logo() {
  return (
    <div className="wordmark">
      <img src={mark} width={32} height={32} alt="" />
      Scholaxys
    </div>
  );
}
export function SignIn({ login }: { login: (u: User) => void }) {
  const [busy, wait] = useState(false),
    [show, reveal] = useState(false),
    [error, set] = useState(""),
    [sheet, open] = useState<"role" | "help" | null>(null);
  const [role, choose] = useState<Role | "">(() => {
    const saved = readSetting<Role | "">(remembered, "");
    return Object.prototype.hasOwnProperty.call(roleNames, saved) ? saved : "";
  });
  useEffect(() => {
    Object.assign(window, {
      scholaxysBack: () => {
        if (!sheet) return false;
        open(null);
        return true;
      },
    });
    return () => {
      Reflect.deleteProperty(window, "scholaxysBack");
    };
  }, [sheet]);
  const Symbol = role ? icons[role] : GraduationCap;
  return (
    <main className="signin">
      <div className="splash">
        <div className="sign-bar">
          <Logo />
          <button className="sign-help" onClick={() => open("help")}>
            <CircleHelp size={17} />
            Help
          </button>
        </div>
        <div className="welcome">
          <h1>
            Welcome
            <br />
            back<span>.</span>
          </h1>
          <p>
            Sign in to your
            <br />
            school account.
          </p>
        </div>
        <img className="bag" src={backpack} alt="" />
      </div>
      <div className="signin-sheet">
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            if (busy) return;
            if (!role) {
              open("role");
              return;
            }
            const f = new FormData(e.currentTarget);
            wait(true);
            set("");
            try {
              const result = await api.login(
                String(f.get("username")).trim(),
                String(f.get("password")),
                role,
              );
              writeSetting(remembered, role);
              login(result.user);
            } catch (e) {
              set((e as Error).message);
            } finally {
              wait(false);
            }
          }}
        >
          <div className="entry">
            <span id="role-label">School role</span>
            <button
              type="button"
              className="role-toggle"
              aria-labelledby="role-label selected-role"
              aria-haspopup="dialog"
              aria-expanded={sheet === "role"}
              onClick={() => open("role")}
            >
              <Symbol size={20} />
              <span id="selected-role">{role ? roleNames[role] : "Choose your role"}</span>
              <ChevronDown size={19} />
            </button>
          </div>
          <label className="entry">
            School ID or email
            <span className="entry-line">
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
            <span className="entry-line">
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
            <ArrowRight size={20} />
          </button>
        </form>
        <footer>
          <button onClick={() => open("help")}>Need help signing in?</button>
          {!navigator.userAgent.includes("ScholaxysAndroid/") && (
            <a href="/">
              Full website <ArrowUpRight size={15} />
            </a>
          )}
        </footer>
      </div>
      {sheet && (
        <AccessibleDialog
          className="role-picker"
          focusFirstField={false}
          title={sheet === "role" ? "Choose your role" : "Sign-in help"}
          onClose={() => open(null)}
        >
          <div className="side-title">
            <h2>{sheet === "role" ? "Choose your role" : "Sign-in help"}</h2>
            <button className="round" aria-label="Close" onClick={() => open(null)}>
              <X size={20} />
            </button>
          </div>
          {sheet === "role" ? (
            <div className="role-list">
              {(Object.keys(roleNames) as Role[]).map((k) => {
                const Icon = icons[k];
                return (
                  <button
                    key={k}
                    data-role={k}
                    aria-pressed={role === k}
                    onClick={() => {
                      choose(k);
                      set("");
                      open(null);
                    }}
                  >
                    <span>
                      <Icon size={21} />
                    </span>
                    {roleNames[k]}
                    {role === k && <CheckCircle2 size={20} />}
                  </button>
                );
              })}
            </div>
          ) : (
            <div className="assist">
              <p>
                Choose the role your school assigned to you and use the ID, username or email linked
                to that role.
              </p>
              <p>
                For a password reset, account approval or help linking a child, contact your school
                office. Never share your password.
              </p>
              <button className="primary" onClick={() => open(null)}>
                Back to sign in
              </button>
            </div>
          )}
        </AccessibleDialog>
      )}
    </main>
  );
}
