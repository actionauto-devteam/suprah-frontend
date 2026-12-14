import { test } from "node:test";
import assert from "node:assert/strict";
import { arrangePurpose, isMeetLayout, isMeetTheme, readUpdatedBy, roomChangeNotice, shouldApplyRoomRevision } from "../src/lib/meet-purpose.ts";
import { absoluteShareUrl, isTeamDeal, parseDealContext } from "../src/lib/deal-meeting-context.ts";

const people = [
  { id: "self", self: true, pinned: false, speaking: false, hasVideo: true },
  { id: "host", self: false, pinned: false, speaking: false, hasVideo: true },
  { id: "talking", self: false, pinned: false, speaking: true, hasVideo: false },
  { id: "quiet", self: false, pinned: false, speaking: false, hasVideo: false },
  { id: "pinned", self: false, pinned: true, speaking: false, hasVideo: true },
];

test("shared layouts and themes match the backend contract", () => {
  assert.equal(isMeetLayout("conference"), true);
  assert.equal(isMeetLayout("lounge"), false);
  assert.equal(isMeetLayout("standard"), false);
  assert.equal(isMeetTheme("daylight"), true);
  assert.equal(isMeetTheme("office"), false);
});

test("classroom keeps the pinned person as the presenter", () => {
  const room = arrangePurpose("classroom", people);
  assert.equal(room.presenterId, "pinned");
  assert.equal(room.audienceIds.length, 4);
});

test("conference caps the panel at four", () => {
  const room = arrangePurpose("conference", people);
  assert.equal(room.panelIds.length, 4);
  assert.equal(room.audienceIds.length, 1);
});

test("gallery and together include everyone", () => {
  assert.equal(arrangePurpose("gallery", people).featuredIds.length, people.length);
  assert.equal(arrangePurpose("together", people).featuredIds.length, people.length);
});

test("team deal context keeps amount and email; the customer subset does not", () => {
  const team = parseDealContext({
    id: "deal-1",
    dealNumber: 42,
    customerName: "Jane Doe",
    customerEmail: "jane@example.com",
    vehicleLabel: "2022 Toyota Camry",
    stockNumber: "A12",
    purchaseType: "finance",
    amountFinanced: 21000,
    stage: "in_fi",
    stageLabel: "In F&I",
    salespersonName: "Sam Sales",
    financeManagerName: "Fran Finance",
    shareActive: true,
  });
  assert.equal(isTeamDeal(team), true);
  if (isTeamDeal(team)) {
    assert.equal(team.customerEmail, "jane@example.com");
    assert.equal(team.amountFinanced, 21000);
  }
  const guest = parseDealContext({
    id: "deal-1",
    dealNumber: 42,
    customerName: "Jane Doe",
    vehicleLabel: "2022 Toyota Camry",
    purchaseType: "finance",
  });
  assert.equal(isTeamDeal(guest), false);
  assert.equal(guest && "customerEmail" in guest, false);
});

const room = {
  layout: "conference",
  theme: "default",
  noiseCancellation: true,
  volumeLeveling: true,
  echoReduction: true,
};

test("a layout change names the person who made it", () => {
  assert.equal(roomChangeNotice({
    name: "Jane",
    from: room,
    to: { ...room, layout: "together" },
  }), "Jane changed the layout to Together");
});

test("a theme-only change names the theme", () => {
  assert.equal(roomChangeNotice({
    name: "Jane",
    from: room,
    to: { ...room, theme: "daylight" },
  }), "Jane changed the theme to Daylight");
});

test("turning room audio off names the switch", () => {
  assert.equal(roomChangeNotice({
    name: "Sam",
    from: room,
    to: { ...room, noiseCancellation: false },
  }), "Sam turned off noise cancellation");
  assert.equal(roomChangeNotice({
    name: "Sam",
    from: { ...room, noiseCancellation: false, volumeLeveling: false },
    to: { ...room, noiseCancellation: true, volumeLeveling: false },
  }), "Sam turned on noise cancellation");
});

test("an unchanged room does not announce", () => {
  assert.equal(roomChangeNotice({ name: "Jane", from: room, to: { ...room } }), null);
});

test("an older room update cannot replace the layout already applied", () => {
  assert.equal(shouldApplyRoomRevision(1_000, 2_000, null, false), false);
  assert.equal(shouldApplyRoomRevision(3_000, 2_000, null, false), true);
  assert.equal(shouldApplyRoomRevision(2_000, null, null, false), true);
});

test("a layout change in flight ignores the copy from before the click", () => {
  const baseline = 5_000;
  assert.equal(shouldApplyRoomRevision(baseline, baseline, baseline, false), false);
  assert.equal(shouldApplyRoomRevision(null, baseline, baseline, false), false);
  assert.equal(shouldApplyRoomRevision(baseline + 10, baseline, baseline, false), true);
  assert.equal(shouldApplyRoomRevision(baseline, baseline, baseline, true), true);
});

test("updatedBy is read from layout and audio events", () => {
  assert.deepEqual(
    readUpdatedBy({ layout: "together", updatedBy: { id: "1", name: "Jane" } }),
    { id: "1", name: "Jane" },
  );
  assert.deepEqual(
    readUpdatedBy({ experience: { updatedBy: { id: "1", name: "Jane" } }, audio: { updatedBy: { id: "2", name: "Sam" } } }, "audio"),
    { id: "2", name: "Sam" },
  );
  assert.equal(readUpdatedBy({ updatedBy: null }), null);
});

test("customer links use /meet/d/:token", () => {
  assert.equal(
    absoluteShareUrl({ token: "abc", path: "/meet/d/abc", url: "https://suprah-ai.vercel.app/meet/d/abc" }),
    "https://suprah-ai.vercel.app/meet/d/abc",
  );
});
