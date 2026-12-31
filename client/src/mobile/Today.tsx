import { Link } from "react-router-dom";
import { ArrowUpRight, ChevronRight, Plus, SlidersHorizontal } from "lucide-react";
import { type User } from "../services/api";
import { tool } from "./navigation";
import { href, isAdmin, isFamily, type Tool, roleNames } from "./tools";
import { DayPreview } from "./Planner";
import type { Highlights } from "../../../server/src/desk/types";
import clock from "./clock.webp";

function priority(user: User, info: Highlights): [Tool, string, string] {
  const role = user.role,
    m = info.metrics;
  if (role === "STUDENT") return ["homework", "Homework", "Check your assignments"];
  if (role === "PARENT") return ["roll", "Attendance", "Check your child’s register"];
  if (isAdmin(role)) return ["admissions", "Admissions", m.admissions || "Review new enquiries"];
  if (role === "TEACHER") return ["roll", "Class roll", "Mark student attendance"];
  if (parseInt(m.visitors || "0")) return ["visitors", "Visitors", m.visitors!];
  return ["attendance", "My shift", m.attendance || "View today’s register"];
}
export function Today({
  user,
  info,
  pins,
  edit,
}: {
  user: User;
  info: Highlights;
  pins: Tool[];
  edit: () => void;
}) {
  const [main, title, detail] = priority(user, info);
  const parts = user.fullName.trim().split(/\s+/);
  const name = parts.slice(0, /^(mr|ms|mrs|dr)\.?$/i.test(parts[0]) ? 2 : 1).join(" ");
  return (
    <div className="today">
      <div className="greeting">
        <p>
          {new Date(info.today + "T12:00:00").toLocaleDateString("en-IN", {
            weekday: "long",
            day: "numeric",
            month: "long",
          })}
        </p>
        <h1>
          Hey, {name}
          <span>!</span>
        </h1>
      </div>
      <Link className="lead" to={href(main)}>
        <div className="hero-copy">
          <span className="tagline">{roleNames[user.role]}</span>
          <h2>{title}</h2>
          <p>{detail}</p>
          <span className="open-task">
            {main === "roll" && user.role === "TEACHER"
              ? "Take roll"
              : main === "homework"
                ? "View work"
                : main === "visitors" || main === "admissions"
                  ? "Review"
                  : "Open register"}{" "}
            <ArrowUpRight size={17} />
          </span>
        </div>
        <img src={clock} alt="" />
      </Link>
      <div className="subhead">
        <h2>Shortcuts</h2>
        <button onClick={edit} aria-label="Edit shortcuts">
          <SlidersHorizontal size={16} /> Edit
        </button>
      </div>
      <div className="quick">
        {pins.map((k) => {
          const { short, icon: Icon } = tool(k, user.role);
          return (
            <Link key={k} to={href(k)}>
              <span>
                <Icon size={24} />
              </span>
              {short}
            </Link>
          );
        })}
        {pins.length < 4 && (
          <button onClick={edit} aria-label="Add shortcut">
            <span>
              <Plus size={22} />
            </span>
            Add
          </button>
        )}
      </div>
      <DayPreview today={info.today} />
      {info.alerts.length > 0 && (
        <>
          <h2 className="attention">Needs attention</h2>
          {info.alerts.slice(0, 3).map((a, i) => {
            const fee = a.detail.startsWith("₹");
            const content = (
              <div>
                <strong>{a.name}</strong>
                <small>{a.detail}</small>
              </div>
            );
            return fee || isFamily(user.role) ? (
              <Link
                className="notice"
                key={i}
                to={
                  fee
                    ? "/desk/fees?student=" + encodeURIComponent(a.student)
                    : "/roll?student=" + encodeURIComponent(a.student)
                }
              >
                {content}
                <ChevronRight size={17} />
              </Link>
            ) : (
              <div key={i} className="notice">
                {content}
              </div>
            );
          })}
        </>
      )}
    </div>
  );
}
