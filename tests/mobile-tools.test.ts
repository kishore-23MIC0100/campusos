import assert from "node:assert/strict";
import test from "node:test";
import {
  availableTools,
  safePins,
  dailyTools,
  isAdmin,
  registers,
  secondary,
} from "../client/src/mobile/tools.ts";

test("both school leaders get the same quick actions and leave approvals", () => {
  for (const role of ["SCHOOL_ADMIN", "SUPER_ADMIN"] as const) {
    assert.ok(isAdmin(role));
    assert.equal(secondary(role), "leave");
    assert.deepEqual(dailyTools(role, registers), [
      "admissions",
      "fees",
      "visitors",
      "attendance",
      "cover",
      "help",
    ]);
  }
});
test("mobile classes and attendance stay separate from employee self-service", () => {
  for (const role of ["PARENT", "STUDENT"] as const) {
    assert.deepEqual(dailyTools(role, registers), [
      "homework",
      "roll",
      "fees",
      "bus",
      "progress",
      "lessons",
    ]);
    assert.equal(secondary(role), "timetable");
  }
  assert.deepEqual(dailyTools("TEACHER", registers), [
    "roll",
    "lessons",
    "attendance",
    "cover",
    "leave",
    "help",
    "visitors",
  ]);
  assert.equal(secondary("TEACHER"), "timetable");
});
test("staff duty shortcuts follow grants and disappear on revocation", () => {
  const baseline = ["attendance", "visitors", "help"] as const;
  assert.deepEqual(dailyTools("STAFF", baseline), baseline);
  assert.deepEqual(dailyTools("STAFF", [...baseline, "wellbeing", "bus", "admissions"]), [
    "attendance",
    "visitors",
    "bus",
    "admissions",
    "help",
  ]);
  assert.deepEqual(dailyTools("STAFF", baseline), baseline);
  assert.equal(secondary("STAFF"), "leave");
});

test("saved shortcuts are unique, bounded and removed from view after loss of a grant", () => {
  const base = availableTools("STAFF", ["visitors", "help", "attendance", "reviews"]);
  assert.ok(!base.includes("bus"));
  assert.deepEqual(
    safePins(base, ["bus", "help", "help", "roll", "unknown", "visitors"], "STAFF"),
    ["help", "visitors"],
  );
  assert.equal(safePins(base, base, "STAFF").length, 4);
  assert.deepEqual(safePins(base, [], "STAFF"), []);
  assert.equal(safePins(base, false, "STAFF").length, 4);
});
test("the sidebar offers family controls only to parents and keeps restricted case notes out", () => {
  assert.ok(availableTools("PARENT", ["privacy"]).includes("privacy"));
  assert.ok(!availableTools("SUPER_ADMIN", ["privacy"]).includes("privacy"));
  assert.ok(!availableTools("STAFF", ["wellbeing"]).some((k) => String(k) === "wellbeing"));
  const student = availableTools("STUDENT", ["progress", "lessons", "fees", "resources"]);
  assert.ok(student.includes("resources"));
  assert.deepEqual(safePins(student, null, "STUDENT"), ["roll", "timetable", "fees", "progress"]);
});
