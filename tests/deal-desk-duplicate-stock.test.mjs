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

const { formatDuplicateStockWarning, formatDuplicateStockWarnings } = loadLib('deal-desk/duplicateStock');

const jane = {
  dealId: 'deal-193',
  dealNumber: 193,
  customerName: 'Jane Doe',
  salespersonName: 'X',
  stage: 'Y',
};

test('formats the stock warning and links the deal', () => {
  const row = formatDuplicateStockWarning('M21690', jane);
  assert.equal(row.text, 'Stock M21690 is already on Deal #193 (Jane Doe, salesperson X, stage Y)');
  assert.equal(row.href, '/crm/deal-desk/deal-193');
  assert.equal(row.dealNumber, '193');
  assert.equal(row.detail, 'Jane Doe, salesperson X, stage Y');
  assert.deepEqual(formatDuplicateStockWarnings(' M21690 ', [jane]), [row]);
});

test('each other deal is its own line', () => {
  const rows = formatDuplicateStockWarnings('M21690', [
    jane,
    { dealId: 'deal-200', dealNumber: '200', customerName: 'Sam Lee', salespersonName: 'Pat', stage: 'In review' },
  ]);
  assert.deepEqual(rows.map((row) => row.text), [
    'Stock M21690 is already on Deal #193 (Jane Doe, salesperson X, stage Y)',
    'Stock M21690 is already on Deal #200 (Sam Lee, salesperson Pat, stage In review)',
  ]);
  assert.deepEqual(rows.map((row) => row.href), ['/crm/deal-desk/deal-193', '/crm/deal-desk/deal-200']);
});

test('a turned-off check, a missing list, or a blank stock number shows nothing', () => {
  assert.deepEqual(formatDuplicateStockWarnings('M21690', [jane], false), []);
  assert.deepEqual(formatDuplicateStockWarnings('M21690', [jane], null), [formatDuplicateStockWarning('M21690', jane)]);
  assert.deepEqual(formatDuplicateStockWarnings('M21690', undefined), []);
  assert.deepEqual(formatDuplicateStockWarnings('M21690', null), []);
  assert.deepEqual(formatDuplicateStockWarnings('M21690', []), []);
  assert.deepEqual(formatDuplicateStockWarnings('   ', [jane]), []);
  assert.deepEqual(formatDuplicateStockWarnings(undefined, [jane]), []);
});

test('incomplete hits and the deal being edited are left out', () => {
  assert.equal(formatDuplicateStockWarning('M21690', { ...jane, dealId: '' }), null);
  assert.equal(formatDuplicateStockWarning('M21690', { ...jane, dealNumber: null }), null);
  assert.equal(formatDuplicateStockWarning('', jane), null);
  const rows = formatDuplicateStockWarnings('M21690', [
    jane,
    { dealId: 'deal-193', dealNumber: 999, customerName: 'Duplicate row' },
    { customerName: 'No id' },
    null,
    { dealId: 'self', dealNumber: 1, customerName: 'This deal' },
  ], true, 'self');
  assert.deepEqual(rows.map((row) => row.dealId), ['deal-193']);
});

test('missing names still read as a warning', () => {
  assert.equal(
    formatDuplicateStockWarning('M21690', { dealId: 'a', dealNumber: 4, salespersonName: 'X', stage: 'Y' }).text,
    'Stock M21690 is already on Deal #4 (salesperson X, stage Y)',
  );
  assert.equal(
    formatDuplicateStockWarning('M21690', { dealId: 'a', dealNumber: 4, customerName: 'Jane Doe' }).text,
    'Stock M21690 is already on Deal #4 (Jane Doe)',
  );
  assert.equal(
    formatDuplicateStockWarning('M21690', { dealId: 'a', dealNumber: 4 }).text,
    'Stock M21690 is already on Deal #4 (another deal)',
  );
});
