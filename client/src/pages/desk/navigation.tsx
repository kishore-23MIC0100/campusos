import { useEffect, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { ArrowUpRight, PanelsTopLeft } from "lucide-react";
import { pages } from "./directory";
import { apiFetch } from "../../services/api";
import { useAuth } from "../../context/AuthContext";
import type { Highlights, Section } from "../../../../server/src/desk/types";
import "./desk.css";

export function DeskShortcuts({ loading }: { loading: boolean }) {
  const { user } = useAuth();
  const dashboard = useLocation().pathname === "/dashboard";
  const [summary, set] = useState<Highlights>();
  useEffect(() => {
    if (loading || !dashboard) return;
    const controller = new AbortController();
    apiFetch<Highlights>("/desk/overview", { signal: controller.signal })
      .then(set)
      .catch(() => {});
    return () => controller.abort();
  }, [user?.id, loading, dashboard]);
  if (!dashboard) return null;
  const primary: Section[] =
    user?.role === "TEACHER"
      ? ["lessons", "progress", "papers"]
      : user?.role === "STAFF"
        ? ["attendance", "visitors", "resources", "admissions", "help"]
        : user?.role?.endsWith("_ADMIN")
          ? ["admissions", "fees", "attendance"]
          : ["fees", "progress", "lessons"];
  return (
    <nav className="desk-shortcuts" aria-label="School desk shortcuts">
      <Link to="/desk">
        <PanelsTopLeft size={20} />
        School desk
        <ArrowUpRight size={15} />
      </Link>
      {primary
        .filter((k) => summary?.sections.includes(k))
        .slice(0, 3)
        .map((k) => {
          const [label, Icon] = pages[k];
          return (
            <Link key={k} to={"/desk/" + k}>
              <Icon size={19} />
              <span>
                {label}
                <small>{summary?.metrics[k] || "Open tool"}</small>
              </span>
            </Link>
          );
        })}
    </nav>
  );
}
