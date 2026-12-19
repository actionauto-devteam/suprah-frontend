import { test } from "node:test";
import assert from "node:assert/strict";
import {
  agingBucket,
  agingTone,
  daysOnLotOf,
  formatLeadAge,
  holdFromNotes,
  leadCountOf,
  matchesAgingBucket,
  matchesHasLeads,
  matchesPriceChip,
  matchesWorkStatus,
  transferRef,
  vinLast8,
  workStatus,
} from "../src/lib/inventory-workbench.ts";
import {
  leadMatchesVehicle,
  newestLeadAt,
  normalizeVehicleLead,
  chunkIds,
  parseLeadSummaries,
  parseVehicleLeadsResponse,
  summariesWithMissingAsZero,
} from "../src/lib/inventory-lead-match.ts";
import {
  activeQuickFilterChips,
  activeQuickFilterCount,
  inventorySummary,
  isHotLead,
  summaryChipLabel,
} from "../src/lib/inventory-workbench.ts";

const car = (overrides = {}) => ({
  id: "veh-1",
  stockNumber: "P2401",
  year: 2021,
  make: "Toyota",
  model: "Tacoma",
  price: 32990,
  mileage: 41000,
  vin: "3TMCZ5AN5MM123456",
  image: "",
  location: "Orem, UT",
  status: "Ready for Sale",
  daysOnLot: 12,
  leadCount: 3,
  ...overrides,
});

test("VIN last 8 is uppercase and stable", () => {
  assert.equal(vinLast8("3tmcz5an5mm123456"), "MM123456");
  assert.equal(vinLast8(""), "—");
});

test("aging buckets and tones cover the lot-age ranges", () => {
  assert.equal(agingBucket(0), "0-14");
  assert.equal(agingBucket(14), "0-14");
  assert.equal(agingBucket(15), "15-30");
  assert.equal(agingBucket(30), "15-30");
  assert.equal(agingBucket(31), "31-60");
  assert.equal(agingBucket(60), "31-60");
  assert.equal(agingBucket(61), "61-90");
  assert.equal(agingBucket(90), "61-90");
  assert.equal(agingBucket(91), "90+");
  assert.equal(agingTone(12), "fresh");
  assert.equal(agingTone(45), "watch");
  assert.equal(agingTone(75), "stale");
  assert.equal(agingTone(120), "aged");
  assert.equal(matchesAgingBucket(car({ daysOnLot: 41 }), "31-60"), true);
  assert.equal(matchesAgingBucket(car({ daysOnLot: 41 }), "0-14"), false);
});

test("price chips and has-leads filters use the in-memory vehicle list", () => {
  assert.equal(matchesPriceChip(car({ price: 9999 }), "under-10"), true);
  assert.equal(matchesPriceChip(car({ price: 10000 }), "10-20"), true);
  assert.equal(matchesPriceChip(car({ price: 32990 }), "30-plus"), true);
  assert.equal(matchesHasLeads(car({ leadCount: 3 }), true, true), true);
  assert.equal(matchesHasLeads(car({ leadCount: 0 }), true, true), false);
  assert.equal(matchesHasLeads(car({ leadCount: 0 }), true, false), true);
  assert.equal(leadCountOf(car({ leadCount: 3 })), 3);
});

test("work status prefers transit, then an unexpired hold, then feed status", () => {
  const until = new Date(Date.now() + 60 * 60 * 1000).toISOString();
  const held = car({
    notes: [{ text: `Reserved for Casey Nguyen until ${until}`, date: new Date().toISOString() }],
  });
  assert.equal(workStatus(car()), "Ready");
  assert.equal(workStatus(car({ status: "In Recon" })), "In recon");
  assert.equal(workStatus(car({ status: "In Transit" })), "In transit");
  assert.equal(workStatus(car({ status: "Sold" })), "Sold pending");
  assert.equal(workStatus(held), "Hold");
  assert.equal(workStatus(held, { onTheWay: true }), "In transit");
  assert.equal(matchesWorkStatus(held, "Hold"), true);
  assert.equal(holdFromNotes(held)?.customerName, "Casey Nguyen");
  assert.equal(
    holdFromNotes(car({ notes: [{ text: "Reserved for Casey Nguyen until 2020-01-01T00:00:00.000Z", date: "2020-01-01" }] })),
    null,
  );
});

test("lead age, transfer ref, and days on lot stay compact for the work row", () => {
  const now = Date.parse("2026-12-19T12:00:00.000Z");
  assert.equal(formatLeadAge("2026-12-19T11:20:00.000Z", now), "40m");
  assert.equal(formatLeadAge("2026-12-19T06:00:00.000Z", now), "6h");
  assert.equal(formatLeadAge("2026-12-16T12:00:00.000Z", now), "3d");
  assert.deepEqual(transferRef(car()), { ref: "P2401", refType: "stock" });
  assert.deepEqual(transferRef(car({ stockNumber: "N/A" })), { ref: "123456", refType: "vin" });
  assert.equal(daysOnLotOf(car({ daysOnLot: 19 })), 19);
});

test("leads match a vehicle by id, VIN, or stock and ignore unrelated search hits", () => {
  const vehicle = car();
  assert.equal(leadMatchesVehicle({ vehicleId: "veh-1" }, vehicle), "vehicleId");
  assert.equal(leadMatchesVehicle({ vehicle: { vin: "3tmcz5an5mm123456" } }, vehicle), "vin");
  assert.equal(leadMatchesVehicle({ vehicle: { stock: "p2401" } }, vehicle), "stock");
  assert.equal(leadMatchesVehicle({ firstName: "P2401", vehicle: { vin: "OTHER" } }, vehicle), null);

  const lead = normalizeVehicleLead({
    id: "lead-1",
    firstName: "Alex",
    lastName: "Rivera",
    source: "Cars.com",
    status: "Working",
    assignedTo: "665f0c2a9b1e4a0012ab11bb",
    salesperson: "Jordan Hale",
    phone: "8015550100",
    createdAt: "2026-12-18T16:04:00.000Z",
    lastContactAt: "2026-12-18T18:22:00.000Z",
    match: "vehicleId",
  });
  assert.equal(lead?.salesperson, "Jordan Hale");
  assert.equal(lead?.assignedTo, "665f0c2a9b1e4a0012ab11bb");
  assert.equal(lead?.lastContactAt, "2026-12-18T18:22:00.000Z");
  assert.equal(lead?.match, "vehicleId");
  assert.equal(
    newestLeadAt([
      { ...lead, createdAt: "2026-12-17T00:00:00.000Z" },
      { ...lead, id: "lead-2", createdAt: "2026-12-18T16:04:00.000Z" },
    ]),
    "2026-12-18T16:04:00.000Z",
  );
});

test("quick filter summaries count and label the active chips", () => {
  const filters = { location: "Lehi", aging: "31-60", hasLeads: true };
  assert.equal(activeQuickFilterCount(filters), 3);
  assert.deepEqual(
    activeQuickFilterChips(filters).map((chip) => chip.label),
    ["Lehi", "31–60d", "Has leads"],
  );
  assert.equal(summaryChipLabel("location", filters), "Lehi");
  assert.equal(summaryChipLabel("aging", {}), "Age");
  assert.equal(activeQuickFilterCount({}), 0);
});

test("hot leads and the summary strip count aged, interested, and in-transit cars", () => {
  const now = Date.parse("2026-12-19T12:00:00.000Z");
  assert.equal(isHotLead("2026-12-19T03:00:00.000Z", now), true);
  assert.equal(isHotLead("2026-12-17T12:00:00.000Z", now), false);
  const summary = inventorySummary([
    car({ daysOnLot: 104, leadCount: 0, status: "Ready for Sale" }),
    car({ id: "veh-2", daysOnLot: 8, leadCount: 2, status: "In Transit" }),
    car({ id: "veh-3", daysOnLot: 12, leadCount: 3, status: "Ready for Sale" }),
  ]);
  assert.deepEqual(summary, { total: 3, aged90: 1, withLeads: 2, inTransit: 1 });
});

test("photo lead badges use the summary count and treat a missing car as zero", () => {
  const summaries = summariesWithMissingAsZero(
    ["veh-1", "veh-2"],
    [{ vehicleId: "veh-1", leadCount: 7, newestLeadAt: "2026-12-19T10:00:00.000Z" }],
  );
  assert.equal(summaries[0].leadCount, 7);
  assert.equal(summaries[1].leadCount, 0);
});

test("lead summary ids are chunked and omitted vehicles count as zero", () => {
  const ids = Array.from({ length: 51 }, (_, index) => `veh-${index + 1}`);
  const chunks = chunkIds(ids);
  assert.equal(chunks.length, 2);
  assert.equal(chunks[0].length, 50);
  assert.equal(chunks[1].length, 1);

  const parsed = parseLeadSummaries({
    data: { summaries: [{ vehicleId: "veh-1", leadCount: 3, newestLeadAt: "2026-12-18T16:04:00.000Z" }] },
  });
  assert.deepEqual(summariesWithMissingAsZero(["veh-1", "veh-2"], parsed), [
    { vehicleId: "veh-1", leadCount: 3, newestLeadAt: "2026-12-18T16:04:00.000Z" },
    { vehicleId: "veh-2", leadCount: 0, newestLeadAt: null },
  ]);

  const list = parseVehicleLeadsResponse(
    {
      data: {
        vehicleId: "veh-1",
        stockNumber: "P2401",
        vin: "3TMCZ5AN5MM123456",
        leadCount: 1,
        newestLeadAt: "2026-12-18T16:04:00.000Z",
        page: 1,
        limit: 50,
        total: 1,
        leads: [{ id: "lead-1", firstName: "Alex", lastName: "Rivera", source: "Cars.com", status: "Working", salesperson: "Jordan Hale", match: "vin" }],
      },
    },
    car(),
  );
  assert.equal(list.leadCount, 1);
  assert.equal(list.leads[0].salesperson, "Jordan Hale");
  assert.equal(list.leads[0].match, "vin");
});
