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

const lib = loadLib("payment-difference-shopping");

test("falls back to the regular Shop when the feature is off or incomplete", () => {
  assert.equal(lib.shouldUseRegularShop({ state: "feature_off", featureEnabled: false }, false), true);
  assert.equal(lib.shouldUseRegularShop({ state: "settings_incomplete", featureEnabled: false }, false), true);
  assert.equal(lib.shouldUseRegularShop(null, false), true);
  assert.equal(lib.shouldUseRegularShop({ state: "ready", featureEnabled: true }, true), true);
  assert.equal(lib.shouldUseRegularShop({ state: "ready", featureEnabled: true }, false), false);
});

test("treats pending and held valuations as waiting, then browse", () => {
  assert.equal(lib.isWaitingForValuation("valuation_pending"), true);
  assert.equal(lib.isWaitingForValuation("valuation_held"), true);
  assert.equal(lib.canBrowseDifferenceInventory("ready"), true);
  assert.equal(lib.canBrowseDifferenceInventory("valuation_pending"), true);
  assert.equal(lib.canBrowseDifferenceInventory("mileage_required"), false);
});

test("strips price leaks from shopping queries, titles, and alt text", () => {
  const params = lib.stripPriceFromShopParams(
    new URLSearchParams("sortBy=price&sortOrder=asc&minPrice=10000&search=rav4"),
  );
  assert.equal(params.get("sortBy"), null);
  assert.equal(params.get("minPrice"), null);
  assert.equal(params.get("search"), "rav4");

  const query = lib.shoppingQueryFromParams(
    new URLSearchParams("page=2&limit=12&sortBy=price&sortOrder=desc&make=Toyota&minPrice=1"),
  );
  assert.equal(query.sortBy, undefined);
  assert.equal(query.minPrice, undefined);
  assert.equal(query.make, "Toyota");

  const vehicle = lib.toPriceSafeVehicle({
    id: "v1",
    year: 2022,
    make: "Toyota",
    model: "RAV4",
    trim: "XLE",
    price: 28995,
    memberPrice: 27995,
    paymentDifference: 60.12,
    paymentDifferenceLabel: "+$60/mo",
    estimateAvailable: true,
    image: "/car.jpg",
  });
  assert.equal("price" in vehicle, false);
  assert.equal("memberPrice" in vehicle, false);
  assert.equal(lib.vehicleTitle(vehicle), "2022 Toyota RAV4 XLE");
  assert.equal(lib.vehicleAltText(vehicle), "2022 Toyota RAV4");
  assert.equal(lib.paymentDifferenceCaption(vehicle), "+$60/mo");
  assert.equal(lib.SHOPPING_SORT_OPTIONS.some((option) => /price/i.test(option.label)), false);
});

test("labels estimates without promissory or MMR wording", () => {
  const disclaimer = lib.estimateDisclaimer();
  assert.match(disclaimer, /pending inspection/i);
  assert.match(disclaimer, /not an offer to lend/i);
  assert.equal(lib.customerCopyMentionsForbiddenTerms(disclaimer), false);
  assert.deepEqual(lib.assumptionsCopy({ termMonths: 72, assumedAprPercent: 7.5 }), [
    "72-month term",
    "7.5% assumed APR",
    "$0 down",
  ]);
  assert.equal(lib.formatPaymentDifferenceLabel(-25.4), "-$25/mo");
  assert.equal(lib.formatPaymentDifferenceLabel(0), "$0/mo");
});

test("parses mileage and rejects impossible readings", () => {
  assert.equal(lib.parseMileageInput("41,880"), 41880);
  assert.equal(lib.parseMileageInput("-1"), null);
  assert.equal(lib.parseMileageInput("abc"), null);
});
