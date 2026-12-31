import type { User } from "../services/api";
import type { Section } from "../../../server/src/desk/types";
export type Role = User["role"];
export const roleNames = {
  STUDENT: "Student",
  PARENT: "Parent",
  TEACHER: "Teacher",
  STAFF: "Staff",
  SCHOOL_ADMIN: "School admin",
  SUPER_ADMIN: "Super admin",
};
export const isAdmin = (role: Role) => role === "SCHOOL_ADMIN" || role === "SUPER_ADMIN";
export const isFamily = (role: Role) => role === "STUDENT" || role === "PARENT";
export const registers = [
  "lessons",
  "fees",
  "bus",
  "help",
  "attendance",
  "visitors",
  "admissions",
  "resources",
  "progress",
  "cover",
  "reviews",
  "duties",
  "privacy",
] as const;
export type Register = (typeof registers)[number];
export type Tool = Register | "roll" | "timetable" | "homework" | "leave";
export function dailyTools(role: Role, sections: readonly Section[]): Tool[] {
  const choices: Tool[] = isAdmin(role)
    ? ["admissions", "fees", "visitors", "attendance", "cover", "help"]
    : role === "TEACHER"
      ? ["roll", "lessons", "attendance", "cover", "leave", "help", "visitors"]
      : role === "STAFF"
        ? ["attendance", "visitors", "bus", "resources", "admissions", "help"]
        : ["homework", "roll", "fees", "bus", "progress", "lessons"];
  return choices.filter(
    (k) => !registers.some((name) => name === k) || sections.some((name) => name === k),
  );
}
export function secondary(role: Role): Tool {
  return isFamily(role) || role === "TEACHER" ? "timetable" : "leave";
}

// Only expose a school register when the API granted it. Administrative exports
// and the full account manager stay in the browser workspace.
export function availableTools(role: Role, sections: readonly Section[]): Tool[] {
  const list: Tool[] = [...dailyTools(role, sections), secondary(role), "leave"];
  if (isAdmin(role)) list.push("timetable");
  for (const name of registers) {
    if (name === "privacy" && role !== "PARENT") continue;
    if (sections.includes(name)) list.push(name);
  }
  return Array.from(new Set(list));
}
export const href = (key: Tool) => (registers.some((r) => r === key) ? "/desk/" + key : "/" + key);
export const defaultPins = (role: Role): Tool[] =>
  isAdmin(role)
    ? ["leave", "fees", "attendance", "visitors"]
    : role === "TEACHER"
      ? ["timetable", "lessons", "attendance", "leave"]
      : role === "STAFF"
        ? ["visitors", "leave", "reviews", "help"]
        : role === "PARENT"
          ? ["homework", "timetable", "fees", "progress"]
          : ["roll", "timetable", "fees", "progress"];
export function safePins(available: Tool[], saved: unknown, role: Role): Tool[] {
  const values: unknown[] = Array.isArray(saved) ? saved : defaultPins(role);
  return available.length
    ? Array.from(new Set(values.filter((v): v is Tool => available.includes(v as Tool)))).slice(
        0,
        4,
      )
    : [];
}
export function readSetting<T>(key: string, fallback: T): T {
  try {
    const value = localStorage.getItem(key);
    return value ? JSON.parse(value) : fallback;
  } catch {
    return fallback;
  }
}
export function writeSetting(key: string, value: unknown) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    /* private session */
  }
}
