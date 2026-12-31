import { createPortal } from "react-dom";
import { useEffect, useState, type ReactNode, type InputHTMLAttributes } from "react";
import { Printer, Plus, Search, X, Inbox } from "lucide-react";
import { AccessibleDialog } from "../../components/common/AccessibleDialog";
import type { Desk, Section } from "../../../../server/src/desk/types";

export type Reply = {
  id: string;
  message: string;
  records?: { student: string; apaar: string }[];
};
export type Props<K extends Section> = {
  data: Desk<K>;
  save: (action: string, body?: Record<string, unknown>) => Promise<Reply>;
  busy: boolean;
};
export type Save = Props<"fees">["save"];
export function Panel({
  title,
  aside,
  children,
}: {
  title: string;
  aside?: ReactNode;
  children: ReactNode;
}) {
  return (
    <section className="desk-panel">
      <div className="desk-panel-head">
        <h2>{title}</h2>
        {aside}
      </div>
      {children}
    </section>
  );
}
export function Stats({ items }: { items: [string, string | number][] }) {
  return (
    <dl className="desk-stats">
      {items.map(([label, value]) => (
        <div key={label}>
          <dt>{label}</dt>
          <dd>{value}</dd>
        </div>
      ))}
    </dl>
  );
}
export function Empty({ children }: { children: ReactNode }) {
  return (
    <div className="desk-empty">
      <Inbox size={26} />
      <span>{children}</span>
    </div>
  );
}
export function Tag({
  children,
  warn = false,
  good = false,
}: {
  children: ReactNode;
  warn?: boolean;
  good?: boolean;
}) {
  return <span className={"desk-tag " + (warn ? "warn" : good ? "good" : "")}>{children}</span>;
}
export function Filter({
  query,
  set,
  placeholder,
}: {
  query: string;
  set: (v: string) => void;
  placeholder: string;
}) {
  return (
    <label className="desk-search">
      <Search size={16} />
      <input
        type="search"
        aria-label={placeholder}
        placeholder={placeholder}
        value={query}
        onChange={(e) => set(e.target.value)}
      />
    </label>
  );
}
export function Select({
  label,
  value,
  set,
  children,
}: {
  label: string;
  value: string;
  set: (v: string) => void;
  children: ReactNode;
}) {
  return (
    <select aria-label={label} value={value} onChange={(e) => set(e.target.value)}>
      {children}
    </select>
  );
}
export function Field({
  label,
  ...props
}: { label: string } & InputHTMLAttributes<HTMLInputElement>) {
  return (
    <label>
      {label}
      <input maxLength={120} required {...props} />
    </label>
  );
}
export function Note({
  name,
  label,
  value,
  optional = false,
  max = 600,
  placeholder,
}: {
  name: string;
  label: string;
  value?: string;
  optional?: boolean;
  max?: number;
  placeholder?: string;
}) {
  return (
    <label className="wide">
      {label}
      <textarea
        rows={3}
        name={name}
        defaultValue={value}
        required={!optional}
        maxLength={max}
        placeholder={placeholder}
      />
    </label>
  );
}

export function Form({
  title,
  trigger,
  submit,
  children,
  primary,
  save,
  action,
  extra,
  after,
  disabled,
}: {
  title: string;
  trigger?: ReactNode;
  submit: string;
  children: ReactNode;
  primary?: boolean;
  save: Save;
  action: string;
  extra?: Record<string, unknown>;
  after?: (r: Reply) => void;
  disabled?: boolean;
}) {
  const [open, setOpen] = useState(false),
    [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  return (
    <>
      <button
        type="button"
        disabled={disabled}
        className={primary ? "workspace-primary" : "workspace-secondary"}
        onClick={() => {
          setOpen(true);
          setError("");
        }}
      >
        {trigger || (
          <>
            <Plus size={16} />
            {title}
          </>
        )}
      </button>
      {open && (
        <AccessibleDialog
          title={title}
          className="desk-dialog"
          onClose={() => setOpen(false)}
          busy={busy}
        >
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              if (busy) return;
              const fields = Object.fromEntries(new FormData(e.currentTarget));
              setBusy(true);
              setError("");
              try {
                const result = await save(action, { ...fields, ...extra });
                after?.(result);
                setOpen(false);
              } catch (err) {
                setError(err instanceof Error ? err.message : "Try again.");
              } finally {
                setBusy(false);
              }
            }}
          >
            <div className="desk-panel-head">
              <h2>{title}</h2>
              <button
                type="button"
                className="workspace-icon-button"
                aria-label="Close"
                disabled={busy}
                onClick={() => setOpen(false)}
              >
                <X size={18} />
              </button>
            </div>
            <fieldset disabled={busy} className="desk-fields">
              {children}
            </fieldset>
            {error && <p role="alert">{error}</p>}
            <div className="desk-actions">
              <button
                disabled={busy}
                type="button"
                className="workspace-secondary"
                onClick={() => setOpen(false)}
              >
                Cancel
              </button>
              <button disabled={busy} className="workspace-primary">
                {busy ? "Saving…" : submit}
              </button>
            </div>
          </form>
        </AccessibleDialog>
      )}
    </>
  );
}
export function Act({
  children,
  save,
  action,
  id,
  extra,
  primary,
}: {
  children: ReactNode;
  save: Save;
  action: string;
  id?: string;
  extra?: Record<string, unknown>;
  primary?: boolean;
}) {
  const [error, setError] = useState(""),
    [busy, setBusy] = useState(false);
  return (
    <>
      <button
        className={primary ? "workspace-primary" : "workspace-secondary"}
        disabled={busy}
        onClick={async () => {
          setBusy(true);
          setError("");
          try {
            await save(action, { id, ...extra });
          } catch (err) {
            setError((err as Error).message);
          } finally {
            setBusy(false);
          }
        }}
      >
        {children}
      </button>
      {error && <p role="alert">{error}</p>}
    </>
  );
}
export function Print({
  children,
  label = "Print / PDF",
}: {
  children: ReactNode;
  label?: string;
}) {
  const [printing, setPrinting] = useState(false);
  const preview =
    typeof navigator !== "undefined" && navigator.userAgent.includes("ScholaxysAndroid/");
  useEffect(() => {
    if (!printing || preview) return;
    const cleanup = () => setPrinting(false);
    window.addEventListener("afterprint", cleanup);
    const frame = requestAnimationFrame(() => window.print());
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("afterprint", cleanup);
    };
  }, [printing, preview]);
  if (preview) {
    const title = label === "Receipt" ? label : label === "Print pass" ? "View pass" : "View card";
    return (
      <>
        <button className="workspace-secondary" onClick={() => setPrinting(true)}>
          {title}
        </button>
        {printing && (
          <AccessibleDialog
            title={title}
            onClose={() => setPrinting(false)}
            className="desk-dialog"
          >
            <div className="desk-preview">{children}</div>
            <button className="workspace-secondary" onClick={() => setPrinting(false)}>
              Close
            </button>
          </AccessibleDialog>
        )}
      </>
    );
  }
  return (
    <>
      <button className="workspace-secondary" onClick={() => setPrinting(true)}>
        <Printer size={15} />
        {label}
      </button>
      {printing && createPortal(<div className="school-print">{children}</div>, document.body)}
    </>
  );
}
