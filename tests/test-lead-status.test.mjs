import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { fileURLToPath } from "node:url";

function readSrc(rel) {
  return fs.readFileSync(fileURLToPath(new URL(`../${rel}`, import.meta.url)), "utf8");
}

const leadStatus = readSrc("src/lib/leadStatus.ts");

test("Test Lead uses the exact backend status value", () => {
  assert.match(leadStatus, /export const TEST_LEAD_STATUS = "Test Lead"/);
  assert.match(leadStatus, /NotALead: \[NOT_A_LEAD_STATUS, TEST_LEAD_STATUS\]/);
  assert.match(leadStatus, /\[TEST_LEAD_STATUS\]: \{ label: "Test Lead"/);
  assert.equal(leadStatus.includes('"test_lead"'), false);
  assert.equal(leadStatus.includes('"TestLead"'), false);
  assert.equal(leadStatus.includes('"TEST_LEAD"'), false);
});

test("Test Lead is excluded from counted lead statuses like Not a Lead", () => {
  assert.match(leadStatus, /NOT_A_LEAD_STATUSES: string\[] = \[NOT_A_LEAD_STATUS, TEST_LEAD_STATUS\]/);
  assert.match(leadStatus, /!NOT_A_LEAD_STATUSES\.includes\(status\)/);
  assert.match(leadStatus, /TEST_LEAD_STATUS,/);
});

test("status pickers and filters include Test Lead from the shared lists", () => {
  const select = readSrc("src/components/leads/atomic/LeadStatusSelect.tsx");
  const details = readSrc("src/components/leads/LeadDetailsPanel.tsx");
  const hub = readSrc("src/components/crm/CommunicationHub.tsx");
  const filters = readSrc("src/components/leads/LeadsFiltersPopover.tsx");
  const table = readSrc("src/components/customer-records/LeadsTableView.tsx");
  const inbox = readSrc("src/components/LeadsTab.tsx");

  assert.match(select, /LEAD_STATUS_CATEGORIES/);
  assert.match(details, /LEAD_STATUS_SELECT_OPTIONS/);
  assert.match(hub, /LEAD_STATUS_SELECT_OPTIONS/);
  assert.match(filters, /NOT_A_LEAD_STATUSES/);
  assert.match(table, /NOT_A_LEAD_STATUSES/);
  assert.match(inbox, /statusGroup: othersView\s*\n\s*\? "NotALead"/);
  assert.match(inbox, /TEST_LEAD_STATUS/);
});

test("lead rows show a Test Lead badge for the Test Lead status", () => {
  const list = readSrc("src/components/leads/LeadsList.tsx");
  assert.match(list, /isTestLeadStatus\(lead\?\.status\)/);
  assert.match(list, /Test Lead/);
  assert.match(list, /data-testid="lead-test-badge"/);
});
