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
