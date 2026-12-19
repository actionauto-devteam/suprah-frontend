import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import ts from 'typescript';

const cache = new Map();

function loadLib(name) {
  if (cache.has(name)) return cache.get(name);
  const filename = fileURLToPath(new URL(`../src/lib/${name}.ts`, import.meta.url));
  const { outputText } = ts.transpileModule(fs.readFileSync(filename, 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  });
  const cjs = { exports: {} };
  const req = (spec) => {
    if (spec.startsWith('./')) {
      const dir = path.posix.dirname(name);
      return loadLib(path.posix.normalize(`${dir}/${spec.replace(/\.ts$/, '')}`));
    }
    return {};
  };
  new Function('exports', 'require', 'module', outputText)(cjs.exports, req, cjs);
  cache.set(name, cjs.exports);
  return cjs.exports;
}

const turn = loadLib('deal-desk/turnCars');
const sold = loadLib('deal-desk/vehicleSold');
const pub = loadLib('deal-desk/turnCarsPublic');

const sampleOption = {
  vehicleId: 'v1',
  stockNumber: 'M23999',
  year: 2021,
  make: 'Honda',
  model: 'CR-V',
  trim: 'EX',
  bodyType: 'SUV',
  miles: 28000,
  price: 21000,
  photoUrl: 'https://example.com/car.jpg',
  bestLender: { id: 'l1', name: 'Credit Union A' },
  rate: 5.99,
  termMonths: 72,
  payment: 455,
  paymentWithBackend: 455,
  paymentWithoutBackend: 389,
  downNeeded: 1500,
  coSignerRequired: false,
  stips: ['Proof of income'],
  ltv: 104.2,
  backendRoom: 800,
  backendRoomLimited: true,
  noBackendRoom: false,
  fitScore: 88,
};

test('formatters render payment, down, rate, miles, and LTV', () => {
  assert.equal(turn.formatPayment(455), '$455/mo');
  assert.equal(turn.formatDown(1500), '$1,500 down');
  assert.equal(turn.formatPaymentDown(455, 1500), 'Est. $455/mo · $1,500 down');
  assert.equal(turn.formatRate(5.99), '5.99%');
  assert.equal(turn.formatMiles(28000), '28,000 mi');
  assert.equal(turn.formatLtv(104.2), '104.2%');
  assert.equal(turn.vehicleTitle(sampleOption), '2021 Honda CR-V EX');
  assert.equal(turn.coSignerLabel(true), 'Co-signer needed');
  assert.equal(turn.formatPayment(null), '—');
});

test('staff query building keeps sort and filters the API accepts', () => {
  assert.deepEqual(turn.staffTurnCarsQuery({ sort: 'payment', maxPayment: 400, maxDown: '1500', noCoSigner: true, bodyType: 'SUV', page: 2, limit: 50 }), {
    sort: 'payment',
    maxPayment: '400',
    maxDown: '1500',
    noCoSigner: 'true',
    bodyType: 'SUV',
    page: '2',
    limit: '50',
  });
  assert.deepEqual(turn.staffTurnCarsQuery({ sort: 'nope' }), {});
  assert.equal(turn.queryString({ sort: 'fit', noCoSigner: false }), '?sort=fit');
});

test('backend-room tiers group limited and none after full room', () => {
  const full = { ...sampleOption, vehicleId: 'a', backendRoomLimited: false, noBackendRoom: false };
  const limited = { ...sampleOption, vehicleId: 'b', backendRoomLimited: true, noBackendRoom: false };
  const none = { ...sampleOption, vehicleId: 'c', backendRoomLimited: false, noBackendRoom: true };
  assert.equal(turn.turnCarTier(full), 'full');
  assert.equal(turn.turnCarTier(limited), 'limited');
  assert.equal(turn.turnCarTier(none), 'none');
  const groups = turn.groupTurnCarsByTier([none, full, limited].map(turn.readTurnCarOption));
  assert.deepEqual(groups.map((g) => g.tier), ['full', 'limited', 'none']);
  assert.equal(groups[1].label, 'Limited backend room');
  assert.equal(groups[2].label, 'No backend room');
});

test('what-if body and diff summary match the contract copy', () => {
  assert.deepEqual(turn.whatIfBody({ downPayment: '3000', targetPayment: 400, coSigner: { income: 2800, creditScore: 680 }, tradeIn: { present: true, allowance: 4000, payoff: 1500 } }), {
    downPayment: 3000,
    targetPayment: 400,
    coSigner: { income: 2800, creditScore: 680 },
    tradeIn: { present: true, allowance: 4000, payoff: 1500 },
  });
  assert.equal(turn.whatIfSummary({ beforeCount: 14, afterCount: 22, lowestPaymentAfter: 359 }), 'Now qualifies on 22 cars (was 14), from $359/mo');
  const parsed = turn.parseRecalculate({
    preview: true,
    persisted: false,
    total: 22,
    diff: { beforeCount: 14, afterCount: 22, newlyQualified: 8, lowestPaymentBefore: 389, lowestPaymentAfter: 359, summary: 'Now qualifies on 22 cars (was 14), from $359/mo' },
  });
  assert.equal(parsed.preview, true);
  assert.equal(parsed.diff.summary, 'Now qualifies on 22 cars (was 14), from $359/mo');
});

test('turn-cars tab opens from ?tab=turn-cars or when there is no path on the selected car', () => {
  const stuck = { turnCar: { optionsCount: 7 }, lenderMatches: [{ fit: 'fail' }], fourSquare: { purchaseType: 'finance', desiredPayment: 400 } };
  const fits = { turnCar: { optionsCount: 7 }, lenderMatches: [{ fit: 'good' }], fourSquare: { purchaseType: 'finance', desiredPayment: 500 }, selectedLender: { payment: 420 } };
  assert.equal(turn.shouldOpenTurnCarsTab(stuck, null), true);
  assert.equal(turn.shouldOpenTurnCarsTab(fits, null), false);
  assert.equal(turn.shouldOpenTurnCarsTab(fits, 'turn-cars'), true);
  assert.equal(turn.noPathOnSelectedCar({ lenderMatches: [{ fit: 'good' }], fourSquare: { desiredPayment: 400 }, estPayment: 455 }), true);
});

test('share text preview matches the backend SMS body', () => {
  assert.equal(
    turn.turnCarsTextPreview({ firstName: 'Maria', dealershipName: 'Action Auto', url: 'https://www.suprah-app.com/cars/tok' }),
    "Hi Maria, here are cars you're pre-qualified for at Action Auto: https://www.suprah-app.com/cars/tok Estimates are subject to final lender approval. Reply STOP to opt out.",
  );
});

test('accuracy turn-car rate is already a percent from the backend', () => {
  assert.equal(turn.formatTurnCarHitRate(20), '20%');
  assert.equal(turn.formatTurnCarHitRate(33.3), '33.3%');
  const parsed = turn.parseTurnCarAccuracy({
    turnCars: {
      offered: 10,
      chosen: 4,
      sold: 2,
      rate: 20,
      byLender: [{ lenderId: 'l1', lenderName: 'Credit Union A', offered: 3, chosen: 2, sold: 1, rate: 33.3 }],
      customerLink: { created: 5, views: 18, picks: 3, soldAfterPick: 1, byMethod: { text: 2, copy: 2, in_person: 1, unshared: 0 } },
    },
  });
  assert.equal(parsed.offered, 10);
  assert.equal(parsed.customerLink.byMethod.copy, 2);
});

test('vehicle sold banner, badge, and queue query', () => {
  const deal = { vehicleSold: { stockNumber: 'M23011', soldOnDealNumber: 323, at: '2026-12-19T05:00:00.000Z', resolvedAt: null, source: 'deal' } };
  assert.equal(sold.vehicleSoldBannerText(deal), 'Stock M23011 sold on Deal #323');
  assert.equal(sold.isVehicleSold(deal), true);
  assert.equal(sold.isVehicleSold({ vehicleSold: { ...deal.vehicleSold, resolvedAt: '2026-12-19T06:00:00.000Z' } }), false);
  assert.deepEqual(sold.vehicleSoldQueueQuery(true), { vehicleSold: 'true' });
});

test('409 create errors keep alternatives and allow a manager override', () => {
  const err = {
    status: 409,
    message: 'Stock M23011 sold on Deal #323. Pick a different unit.',
    payload: {
      errors: [{
        code: 'VEHICLE_UNAVAILABLE',
        soldOnDealNumber: 323,
        alternatives: [{ vehicleId: 'v2', stockNumber: 'M23999', year: 2021, make: 'Honda', model: 'CR-V', price: 21000, payment: 389, rate: 5.99 }],
      }],
    },
  };
  const parsed = sold.parseVehicleUnavailable(err, { isManager: true });
  assert.equal(parsed.alternatives[0].stockNumber, 'M23999');
  assert.equal(parsed.canOverride, true);
  const fi = sold.parseVehicleUnavailable({ status: 409, message: 'Stock M23011 sold on Deal #323. Reassign a vehicle or mark Deal #301 Dead before moving to F&I.' });
  assert.equal(sold.isFiBlockedBySoldVehicle({ status: 409, message: fi.message }), true);
  assert.equal(fi.canOverride, false);
});

test('reassign dialog shows the top 3 first, then the rest', () => {
  const options = [1, 2, 3, 4, 5].map((n) => ({ vehicleId: `v${n}`, stockNumber: `M${n}`, year: 2020, make: 'Honda', model: 'CR-V' }));
  const parsed = sold.parseReassignOptions({ enabled: true, total: 5, top: options.slice(0, 3), options });
  assert.equal(sold.reassignDialogRows(parsed, false).length, 3);
  assert.equal(sold.reassignDialogRows(parsed, true).length, 5);
});

test('public query building and greeting stay on the customer contract', () => {
  assert.deepEqual(pub.publicTurnCarsQuery({ q: 'honda', bodyType: 'SUV', make: 'Honda', maxPayment: 450, maxDown: 2000, maxMiles: 40000, minYear: 2018, noCoSigner: true, sort: 'payment_asc', page: 2 }), {
    q: 'honda',
    bodyType: 'SUV',
    make: 'Honda',
    maxPayment: '450',
    maxDown: '2000',
    maxMiles: '40000',
    minYear: '2018',
    noCoSigner: 'true',
    sort: 'payment_asc',
    page: '2',
  });
  assert.equal(pub.greetingFor('Maria'), "Hi Maria, here are cars you're pre-qualified for");
  assert.equal(pub.pickThanks('Action Auto'), 'Thanks! Action Auto will reach out.');
  const ready = pub.readPublicTurnCars(200, {
    success: true,
    data: {
      dealershipName: 'Action Auto',
      customerFirstName: 'Maria',
      disclaimer: 'Estimates are subject to final lender approval.',
      cars: [{ vehicleId: 'v1', year: 2021, make: 'Honda', model: 'CR-V', trim: 'EX', miles: 28000, price: 21000, estimatedPayment: 455, estimatedDown: 1500, isNew: true }],
      facets: { bodyTypes: ['SUV'], makes: ['Honda'], totalCount: 1, filteredCount: 1 },
    },
  });
  assert.equal(ready.kind, 'ready');
  assert.equal(ready.view.cars[0].isNew, true);
  assert.equal(ready.view.cars[0].rate, undefined);
  assert.equal(pub.readPublicTurnCars(404, { message: 'This cars link is not valid.' }).kind, 'expired');
});

test('the deal page, queue, public route, and accuracy view wire the new surfaces', () => {
  const root = fileURLToPath(new URL('..', import.meta.url));
  const read = (rel) => fs.readFileSync(path.join(root, rel), 'utf8');
  assert.match(read('src/components/deal-desk/DealWorkspace.tsx'), /Cars they qualify for/);
  assert.match(read('src/components/deal-desk/DealWorkspace.tsx'), /VehicleSoldBanner/);
  assert.match(read('src/components/deal-desk/QueueView.tsx'), /Vehicle sold — reassign/);
  assert.match(read('src/components/deal-desk/TurnCarsPanel.tsx'), /Switch to this car/);
  assert.match(read('src/components/deal-desk/TurnCarsPanel.tsx'), /Text it/);
  assert.match(read('src/app/cars/\[token\]/page.tsx'), /I like this one/);
  assert.match(read('src/providers/AuthProvider.tsx'), /path === "\/cars"/);
  assert.match(read('src/components/deal-desk/AccuracyView.tsx'), /Turn cars offered/);
});
