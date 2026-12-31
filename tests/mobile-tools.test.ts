import assert from "node:assert/strict";
import test from "node:test";
import { dailyTools, isAdmin, registers, secondary } from "../client/src/mobile/tools.ts";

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
