import test from "node:test";
import assert from "node:assert/strict";

function formatShiftHours(start, end) {
  if (!start && !end) return "";
  const fmt = (value) => {
    if (!value) return "";
    const match = value.match(/^(\d{1,2}):(\d{2})/);
    if (!match) return value;
    let hour = Number(match[1]);
    const minute = match[2];
    const suffix = hour >= 12 ? "p" : "a";
    hour = hour % 12 || 12;
    return minute === "00" ? `${hour}${suffix}` : `${hour}:${minute}${suffix}`;
  };
  const a = fmt(start);
  const b = fmt(end);
  if (a && b) return `${a}–${b}`;
  return a || b;
}

function startOfWeekIso(iso) {
  const [y, m, d] = iso.split("-").map(Number);
  const date = new Date(Date.UTC(y, (m || 1) - 1, d || 1));
  date.setUTCDate(date.getUTCDate() - date.getUTCDay());
  return date.toISOString().slice(0, 10);
}

test("formats compact shift hours", () => {
  assert.equal(formatShiftHours("09:00", "18:00"), "9a–6p");
  assert.equal(formatShiftHours("09:30", "13:00"), "9:30a–1p");
});

test("week starts on Sunday", () => {
  assert.equal(startOfWeekIso("2026-12-22"), "2026-12-20");
});
