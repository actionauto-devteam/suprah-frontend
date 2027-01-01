import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import ts from 'typescript';

function loadLib(name) {
  const filename = fileURLToPath(new URL(`../src/lib/${name}.ts`, import.meta.url));
  const { outputText } = ts.transpileModule(fs.readFileSync(filename, 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  });
  const cjs = { exports: {} };
  new Function('exports', 'require', 'module', outputText)(cjs.exports, () => ({}), cjs);
  return cjs.exports;
}

function readSrc(rel) {
  return fs.readFileSync(fileURLToPath(new URL(`../${rel}`, import.meta.url)), 'utf8');
}

const { dealMatchesQueueQuery, scopeUsesOpenQueueFilters } = loadLib('deal-desk/queueSearch');

const closedDeal = {
  dealNumber: 1842,
  customerName: 'Jordan Hale',
  vehicleLabel: '2019 Honda Civic',
  stockNumber: 'L23374',
  vin: '2HGFC2F59KH123456',
};

test('queue search matches stock number, VIN, deal number and customer name', () => {
  assert.equal(dealMatchesQueueQuery(closedDeal, 'L23374'), true);
  assert.equal(dealMatchesQueueQuery(closedDeal, 'l23374'), true);
  assert.equal(dealMatchesQueueQuery(closedDeal, 'KH123456'), true);
  assert.equal(dealMatchesQueueQuery(closedDeal, '#1842'), true);
  assert.equal(dealMatchesQueueQuery(closedDeal, 'Hale'), true);
  assert.equal(dealMatchesQueueQuery(closedDeal, 'Civic'), true);
  assert.equal(dealMatchesQueueQuery(closedDeal, 'L99999'), false);
});

test('open-only queue chips stay off Closed, Dead and Duplicates', () => {
  assert.equal(scopeUsesOpenQueueFilters('open'), true);
  assert.equal(scopeUsesOpenQueueFilters('needs_me'), true);
  assert.equal(scopeUsesOpenQueueFilters('closed'), false);
  assert.equal(scopeUsesOpenQueueFilters('dead'), false);
  assert.equal(scopeUsesOpenQueueFilters('duplicates'), false);
});

test('the queue searches the server with no recency cap and keeps Closed free of DC contracted', () => {
  const queue = readSrc('src/components/deal-desk/QueueView.tsx');
  const hooks = readSrc('src/lib/deal-desk/hooks.ts');
  assert.match(hooks, /dealMatchesQueueQuery/);
  assert.match(hooks, /limit: filters\.q \? undefined : 500/);
  assert.match(queue, /Search customer, VIN, stock or #deal/);
  assert.match(queue, /search by name, deal #, VIN or stock number/);
  assert.match(queue, /!loading && !q && total > deals.length/);
  assert.match(queue, /scopeUsesOpenQueueFilters/);
  assert.match(queue, /changeScope/);
  assert.match(queue, /openQueueFilters &&/);
});
