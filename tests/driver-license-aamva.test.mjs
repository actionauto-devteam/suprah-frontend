import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { fileURLToPath } from "node:url";
import ts from "typescript";

function loadAamva() {
  const filename = fileURLToPath(new URL("../src/lib/driverLicense/aamva.ts", import.meta.url));
  const { outputText } = ts.transpileModule(fs.readFileSync(filename, "utf8"), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  });
  const cjs = { exports: {} };
  new Function("exports", "require", "module", outputText)(cjs.exports, () => ({}), cjs);
  return cjs.exports;
}

const aamva = loadAamva();

const SAMPLE = [
  "@",
  "ANSI 636000090002DL00410288ZA03290015DL",
  "DAQD1234567",
  "DCSLEE",
  "DACJORDAN",
  "DADNONE",
  "DBB04121990",
  "DBA04122029",
  "DAG100 MAIN ST",
  "DAILEHI",
  "DAJUT",
  "DAK84043",
  "DCGUSA",
].join("\n");

test("parseAamvaNameAddress still returns only name and address", () => {
  const parsed = aamva.parseAamvaNameAddress(SAMPLE);
  assert.equal(parsed.status, "complete");
  assert.equal(parsed.fields.firstName, "Jordan");
  assert.equal(parsed.fields.lastName, "Lee");
  assert.equal(parsed.fields.street, "100 Main St");
  assert.equal(parsed.fields.city, "Lehi");
  assert.equal(parsed.fields.state, "UT");
  assert.equal(parsed.fields.postalCode, "84043");
  assert.equal(parsed.fields.dateOfBirth, undefined);
  assert.equal(parsed.fields.licenseNumber, undefined);
});

test("parseAamvaLicense adds date of birth, license number, issuing state, and expiration", () => {
  const parsed = aamva.parseAamvaLicense(SAMPLE);
  assert.equal(parsed.status, "complete");
  assert.equal(parsed.fields.firstName, "Jordan");
  assert.equal(parsed.fields.dateOfBirth, "1990-04-12");
  assert.equal(parsed.fields.licenseNumber, "D1234567");
  assert.equal(parsed.fields.licenseState, "UT");
  assert.equal(parsed.fields.licenseExpiration, "2029-04-12");
});

test("parseAamvaDate accepts Canadian CCYYMMDD dates", () => {
  assert.equal(aamva.parseAamvaDate("19900412"), "1990-04-12");
  assert.equal(aamva.parseAamvaDate("04121990"), "1990-04-12");
});

test("unsupported payloads stay unsupported for both parsers", () => {
  assert.equal(aamva.parseAamvaNameAddress("not a license").status, "unsupported");
  assert.equal(aamva.parseAamvaLicense("not a license").status, "unsupported");
});
