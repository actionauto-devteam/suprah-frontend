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
  new Function("exports", "require", "module", outputText)(cjs.exports, () => ({}), cjs);
  return cjs.exports;
}

function read(rel) {
  return fs.readFileSync(fileURLToPath(new URL(`../${rel}`, import.meta.url)), "utf8");
}

const locations = loadLib("crmLocations");

test("store address text and stored-address check use street and city", () => {
  const orem = { streetAddress: "100 Example Blvd", city: "Orem", state: "UT", zip: "84057", phone: "8015550100" };
  assert.equal(locations.locationAddressText(orem), "100 Example Blvd, Orem, UT 84057");
  assert.equal(locations.locationHasStoredAddress(orem), true);
  assert.equal(locations.locationHasStoredAddress({ streetAddress: "100 Example Blvd", city: "" }), false);
  assert.equal(locations.locationHasStoredAddress({ hasAddress: false, streetAddress: "100 Example Blvd", city: "Orem" }), false);
});

test("address validation matches the backend ZIP, state, and phone rules", () => {
  assert.equal(locations.validateLocationAddress({ streetAddress: "100 Example Blvd", city: "Orem", state: "UT", zip: "84057", phone: "801-555-0100" }).length, 0);
  assert.match(locations.validateLocationAddress({ streetAddress: "", city: "", state: "Utah", zip: "", phone: "" })[0].message, /two-letter/);
  assert.match(locations.validateLocationAddress({ streetAddress: "", city: "", state: "", zip: "8405", phone: "" })[0].message, /ZIP/);
  assert.match(locations.validateLocationAddress({ streetAddress: "", city: "", state: "", zip: "", phone: "555" })[0].message, /10-digit/);
});

test("assignment counts copy names agents without a store and locations without an address", () => {
  assert.equal(
    locations.assignmentCountsCopy({
      agents: { total: 12, withAssignedStore: 9, withoutAssignedStore: 3 },
      locations: { active: 2, withAddress: 1, withoutAddress: 1 },
    }),
    "3 agents without a store, 1 location without an address",
  );
  assert.match(
    locations.assignmentCountsCopy({
      agents: { total: 4, withAssignedStore: 4, withoutAssignedStore: 0 },
      locations: { active: 2, withAddress: 2, withoutAddress: 0 },
    }),
    /Every agent has a store/,
  );
});

test("assigned store id accepts a string or a populated record", () => {
  assert.equal(locations.assignedLocationIdFrom("loc-orem"), "loc-orem");
  assert.equal(locations.assignedLocationIdFrom({ _id: "loc-lehi" }), "loc-lehi");
  assert.equal(locations.assignedLocationIdFrom(null), null);
});

test("admin location and user screens call the new store endpoints", () => {
  const editor = read("src/components/crm/locations/LocationEditorSheet.tsx");
  const page = read("src/app/(dashboard)/crm/settings/locations/page.tsx");
  const modal = read("src/components/crm/EditUserModal.tsx");
  assert.match(editor, /\/address/);
  assert.match(editor, /streetAddress/);
  assert.match(editor, /expectedRevision/);
  assert.match(page, /assignment-counts|useCrmLocationAssignmentCounts/);
  assert.match(page, /locationAddressText/);
  assert.match(modal, /assigned-location/);
  assert.match(modal, /Assigned Store/);
  assert.match(read("src/hooks/useCrmLocations.ts"), /\/api\/crm\/locations\/assignment-counts/);
});
