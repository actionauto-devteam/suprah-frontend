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

const {
  leadRepId,
  salespersonIdFromLead,
  salespersonNameFromLead,
  startFromLeadBody,
} = loadLib('deal-desk/leadSalesperson');

test('lead salesperson prefers assignedTo, then salesRep, then onlineRep', () => {
  assert.equal(salespersonIdFromLead({ assignedTo: 'rep-sales', salesRep: 'rep-alt', onlineRep: 'rep-online' }), 'rep-sales');
  assert.equal(salespersonIdFromLead({ salesRep: 'rep-alt', onlineRep: 'rep-online' }), 'rep-alt');
  assert.equal(salespersonIdFromLead({ onlineRep: 'rep-online' }), 'rep-online');
  assert.equal(salespersonIdFromLead({ assignedTo: { _id: 'rep-obj', name: 'Sam Sales' } }), 'rep-obj');
  assert.equal(salespersonIdFromLead({}), '');
  assert.equal(salespersonIdFromLead(null), '');
});

test('start-from-lead body sends the lead rep and never invents a current user', () => {
  assert.deepEqual(startFromLeadBody('rep-sales'), { salespersonId: 'rep-sales' });
  assert.deepEqual(startFromLeadBody(''), {});
  assert.deepEqual(startFromLeadBody(null), {});
  assert.equal(leadRepId({ id: 'rep-id' }), 'rep-id');
  assert.equal(salespersonNameFromLead({ assignedTo: { _id: 'rep-sales', name: 'Sam Sales' } }), 'Sam Sales');
});

test('Start Deal and the lead form do not default salesperson to the signed-in user', () => {
  const button = fs.readFileSync(fileURLToPath(new URL('../src/components/leads/StartDealButton.tsx', import.meta.url)), 'utf8');
  const form = fs.readFileSync(fileURLToPath(new URL('../src/components/deal-desk/DealForm.tsx', import.meta.url)), 'utf8');
  const api = fs.readFileSync(fileURLToPath(new URL('../src/lib/deal-desk/api.ts', import.meta.url)), 'utf8');
  assert.match(button, /salespersonIdFromLead/);
  assert.match(button, /startFromLeadBody\(salespersonId\)/);
  assert.doesNotMatch(button, /actor\.id|currentUser/);
  assert.match(api, /salespersonId: body\.salespersonId/);
  assert.match(form, /salesRepName: fromLead/);
  assert.match(form, /p\('salesRepName'\) \|\| ''/);
  assert.match(form, /Never default to the signed-in user/);
});
