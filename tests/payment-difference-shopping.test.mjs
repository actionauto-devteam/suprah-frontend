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
  assert.equal(lib.paymentDifferenceCaption(vehicle), "$60/mo more");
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
  assert.equal(lib.paymentChangeHeadline(-25.4), "$25/mo less");
  assert.equal(lib.paymentChangeHeadline(60.12), "$60/mo more");
  assert.equal(lib.paymentChangeHeadline(0), "About the same");
});

test("reads staff lists from the backend envelope", () => {
  const customers = lib.staffListFromEnvelope({
    success: true,
    data: {
      customers: [{ userId: "u1", name: "Alex Buyer", email: "alex@example.com" }],
      total: 1,
      pagination: { page: 1, limit: 25, total: 1, totalPages: 1 },
    },
  });
  assert.equal(customers.length, 1);
  assert.equal(customers[0].userId, "u1");

  const held = lib.staffListFromEnvelope({
    success: true,
    data: [{ id: "h1", customer: { userId: "u1", name: "Alex Buyer", email: "alex@example.com" }, previousValue: 9800 }],
  });
  assert.equal(held[0].previousValue, 9800);

  const alreadyUnwrapped = lib.staffListFromEnvelope({
    customers: [{ userId: "u2" }],
    pagination: { page: 1, limit: 25, total: 1, totalPages: 1 },
  });
  assert.equal(alreadyUnwrapped[0].userId, "u2");
});

test("falls back when staff labels are missing", () => {
  assert.equal(lib.staffPersonLabel(null, "user-1"), "Customer name unavailable");
  assert.equal(lib.staffPersonLabel({ name: "Alex Rivera", email: "alex.rivera@example.com" }), "Alex Rivera · alex.rivera@example.com");
  assert.equal(lib.staffVehicleLabel(null), "Vehicle unavailable");
  assert.equal(lib.staffVehicleLabel({ year: "2019", make: "Honda", model: "Civic", trim: "LX" }), "2019 Honda Civic LX");
  assert.equal(lib.staffQueueReasonLabel("mileage_changed"), "Mileage changed");
});

test("keeps preview fixtures behind a production not-found guard", () => {
  const page = fs.readFileSync(fileURLToPath(new URL("../src/app/dev/payment-difference-preview/page.tsx", import.meta.url)), "utf8");
  const layout = fs.readFileSync(fileURLToPath(new URL("../src/app/dev/layout.tsx", import.meta.url)), "utf8");
  assert.match(page, /NODE_ENV === "production"/);
  assert.match(page, /notFound/);
  assert.match(layout, /NODE_ENV === "production"/);
  assert.match(layout, /notFound/);
});

test("parses mileage and rejects impossible readings", () => {
  assert.equal(lib.parseMileageInput("41,880"), 41880);
  assert.equal(lib.parseMileageInput("-1"), null);
  assert.equal(lib.parseMileageInput("abc"), null);
});
