import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { fileURLToPath } from "node:url";
import ts from "typescript";

function loadLib(name) {
  const filename = fileURLToPath(new URL(`../src/lib/${name}.ts`, import.meta.url));
  const { outputText } = ts.transpileModule(fs.readFileSync(filename, "utf8"), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  });
  const cjs = { exports: {} };
  const requireLib = (specifier) => {
    if (specifier.startsWith("@/lib/")) return loadLib(specifier.replace(/^@\/lib\//, ""));
    return {};
  };
  new Function("exports", "require", "module", outputText)(cjs.exports, requireLib, cjs);
  return cjs.exports;
}

const shifts = loadLib("hr-shifts");
const { userErrorMessage } = loadLib("user-error");
const tabSource = fs.readFileSync(
  fileURLToPath(new URL("../src/components/crm/hr-shifts/ShiftsScheduleTab.tsx", import.meta.url)),
  "utf8",
);
const apiSource = fs.readFileSync(fileURLToPath(new URL("../src/lib/api/hr-shifts.ts", import.meta.url)), "utf8");

const SYNTHETIC_WEEKLY = {
  sun: { off: true },
  mon: { off: false, startTime: "09:00", endTime: "18:00" },
  tue: { off: false, startTime: "08:30", endTime: "17:00" },
  wed: { off: false, startTime: "09:00", endTime: "18:00" },
  thu: { off: false, startTime: "09:00", endTime: "18:00" },
  fri: { off: false, startTime: "09:00", endTime: "15:00" },
  sat: { off: true },
};

const SYNTHETIC_PATTERN = {
  "0": { status: "day_off" },
  "1": { status: "on_shift", startTime: "09:00", endTime: "18:00" },
  "2": { status: "on_shift", startTime: "08:30", endTime: "17:00" },
  "3": { status: "on_shift", startTime: "09:00", endTime: "18:00" },
  "4": { status: "on_shift", startTime: "09:00", endTime: "18:00" },
  "5": { status: "on_shift", startTime: "09:00", endTime: "15:00" },
  "6": { status: "day_off" },
};

test("weekly editor schedule becomes a weeklyPattern object keyed 0 through 6", () => {
  const payload = shifts.buildShiftSchedulePayload(SYNTHETIC_WEEKLY);
  assert.deepEqual(Object.keys(payload), ["weeklyPattern"]);
  assert.equal(Array.isArray(payload.weeklyPattern), false);
  assert.deepEqual(Object.keys(payload.weeklyPattern), ["0", "1", "2", "3", "4", "5", "6"]);
  assert.deepEqual(payload.weeklyPattern, SYNTHETIC_PATTERN);
  assert.equal(payload.weekly, undefined);
  assert.equal(payload.weeklyPattern.sun, undefined);
});

test("bulk apply payload sends userIds and weeklyPattern, not weekday names", () => {
  const payload = shifts.buildBulkShiftSchedulePayload(SYNTHETIC_WEEKLY, ["emp-synth-1", "emp-synth-2"]);
  assert.deepEqual(payload.userIds, ["emp-synth-1", "emp-synth-2"]);
  assert.deepEqual(payload.weeklyPattern, SYNTHETIC_PATTERN);
  assert.equal(payload.weekly, undefined);
  assert.equal(payload.departmentId, undefined);
});

test("department bulk apply expands to synthetic employee ids", () => {
  const employees = [
    { userId: "emp-synth-1", departmentId: "dept-synth-sales" },
    { userId: "emp-synth-2", departmentId: "dept-synth-service" },
    { userId: "emp-synth-3", departmentId: "dept-synth-sales" },
  ];
  assert.deepEqual(
    shifts.resolveBulkScheduleUserIds(employees, { departmentId: "dept-synth-sales" }),
    ["emp-synth-1", "emp-synth-3"],
  );
  assert.deepEqual(shifts.resolveBulkScheduleUserIds(employees, { userIds: ["emp-synth-2"] }), ["emp-synth-2"]);
});

test("saved weeklyPattern from the API loads back into the editor", () => {
  const employees = shifts.normalizeSchedules({
    employees: [
      {
        userId: "emp-synth-1",
        name: "Synthetic Employee",
        weeklyPattern: SYNTHETIC_PATTERN,
      },
    ],
  });
  assert.equal(employees[0].userId, "emp-synth-1");
  assert.equal(employees[0].weekly.sun.off, true);
  assert.equal(employees[0].weekly.mon.off, false);
  assert.equal(employees[0].weekly.tue.startTime, "08:30");
  assert.equal(employees[0].weekly.sat.off, true);
});

test("week grid reads date-keyed days from the API", () => {
  const week = shifts.normalizeWeek({
    dates: ["2026-12-20", "2026-12-21"],
    dailySummary: {
      "2026-12-20": { onShift: 0, dayOff: 1, timeOff: 0 },
      "2026-12-21": { onShift: 1, dayOff: 0, timeOff: 0 },
    },
    employees: [
      {
        userId: "emp-synth-1",
        name: "Synthetic Employee",
        days: {
          "2026-12-20": { status: "day_off" },
          "2026-12-21": { status: "on_shift", startTime: "09:00", endTime: "18:00" },
        },
      },
    ],
  });
  assert.equal(week.employees[0].days[0].status, "day_off");
  assert.equal(week.employees[0].days[1].startTime, "09:00");
  assert.equal(week.dailySummary[1].onShift, 1);
});

test("day override clear uses the backend clear flag", () => {
  assert.deepEqual(
    shifts.buildShiftOverridePayload({
      userId: "emp-synth-1",
      date: "2026-12-21",
      status: "clear",
    }),
    { userId: "emp-synth-1", date: "2026-12-21", clear: true },
  );
});

test("API client puts weeklyPattern on schedule writes", () => {
  assert.match(apiSource, /buildShiftSchedulePayload\(weekly\)/);
  assert.match(apiSource, /buildBulkShiftSchedulePayload\(body\.weekly, userIds\)/);
  assert.doesNotMatch(apiSource, /schedules\/\$\{userId\}`, \{ weekly \}/);
  assert.doesNotMatch(apiSource, /schedules\/bulk`, body/);
});

test("failed schedule saves keep the modal open and show the backend message", () => {
  assert.match(tabSource, /userErrorMessage\(error, "save this schedule"\)/);
  assert.match(tabSource, /userErrorMessage\(error, "apply this schedule"\)/);
  assert.match(tabSource, /userErrorMessage\(error, "update this day"\)/);
  assert.match(tabSource, /setSaveError\(message\)/);
  assert.match(tabSource, /toast\.error\(message\)/);
  assert.match(tabSource, /role="alert"/);
  assert.match(tabSource, /await saveSchedule\.mutateAsync/);
  assert.match(tabSource, /await bulkApply\.mutateAsync/);
  // Success is the only path that closes the editor.
  assert.match(tabSource, /toast\.success\("Weekly schedule saved."\);\s*setEditEmployee\(null\);/);
  assert.match(tabSource, /toast\.success\("Schedule applied."\);\s*setBulkOpen\(false\);/);
});

test("HTTP 400 weeklyPattern errors surface the server message", () => {
  const error = {
    response: {
      status: 400,
      data: { code: 400, message: "weeklyPattern must be an object keyed by day of week 0 through 6." },
    },
  };
  assert.equal(
    userErrorMessage(error, "save this schedule"),
    "weeklyPattern must be an object keyed by day of week 0 through 6.",
  );
  assert.equal(
    userErrorMessage(error, "apply this schedule"),
    "weeklyPattern must be an object keyed by day of week 0 through 6.",
  );
});
