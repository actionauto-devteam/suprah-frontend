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
  isUnassignedDeal,
  canShowSalespersonClaim,
  salespersonClaimPath,
  financeClaimPath,
  salespersonClaimFailure,
  shouldSubmitStartedDeal,
  startedDealHref,
  dealIdFromStartError,
  SALESPERSON_CLAIM_SUCCESS,
  SALESPERSON_CLAIM_CONFLICT,
} = loadLib('deal-desk/salespersonClaim');

const assigned = { id: 'deal-1', stage: 'submitted', salesperson: { id: 'sp-1', name: 'Sam Sales' } };
const unassigned = { id: 'deal-2', stage: 'draft', salesperson: null };
const unassignedById = { id: 'deal-3', stage: 'submitted', salespersonId: null, salesperson: null };

test('Claim Deal shows only when the deal has no salesperson', () => {
  assert.equal(isUnassignedDeal(unassigned), true);
  assert.equal(isUnassignedDeal(unassignedById), true);
  assert.equal(isUnassignedDeal({ salespersonId: '', salesperson: null }), true);
  assert.equal(canShowSalespersonClaim(unassigned), true);
  assert.equal(canShowSalespersonClaim(assigned), false);
  assert.equal(isUnassignedDeal(assigned), false);
  assert.equal(isUnassignedDeal({ salespersonId: 'sp-1', salesperson: null }), false);
  assert.equal(isUnassignedDeal({ salesperson: { name: 'Sam Sales' } }), false);
  assert.equal(canShowSalespersonClaim({ ...unassigned, dead: { at: '2026-12-01' } }), false);
  assert.equal(canShowSalespersonClaim({ ...unassigned, stage: 'cancelled' }), false);
  assert.equal(canShowSalespersonClaim({ ...unassigned, stage: 'funded' }), false);
});

test('salesperson claim posts take-salesperson on the same Deal Desk prefix as F&I claim', () => {
  const api = fs.readFileSync(fileURLToPath(new URL('../src/lib/deal-desk/api.ts', import.meta.url)), 'utf8');
  const http = fs.readFileSync(fileURLToPath(new URL('../src/lib/deal-desk/http.ts', import.meta.url)), 'utf8');
  assert.equal(salespersonClaimPath('abc'), '/deals/abc/take-salesperson');
  assert.equal(financeClaimPath('abc'), '/deals/abc/claim');
  assert.match(api, /claim: \(id: string\) => request<[^>]+>\(`\/deals\/\$\{id\}\/claim`, \{ body: \{\} \}\)/);
  assert.match(api, /takeSalesperson: \(id: string\) => request<[^>]+>\(`\/deals\/\$\{id\}\/take-salesperson`, \{ body: \{\} \}\)/);
  assert.match(http, /export const DEAL_DESK_PREFIX = '\/api\/crm\/deal-desk'/);
  assert.doesNotMatch(api, /takeSalesperson:[\s\S]*\/claim`/);
});

test('F&I Claim stays on the Finance Manager path and is not replaced by salesperson claim', () => {
  const workspace = fs.readFileSync(fileURLToPath(new URL('../src/components/deal-desk/DealWorkspace.tsx', import.meta.url)), 'utf8');
  const queue = fs.readFileSync(fileURLToPath(new URL('../src/components/deal-desk/QueueView.tsx', import.meta.url)), 'utf8');
  const claimUi = fs.readFileSync(fileURLToPath(new URL('../src/components/deal-desk/ClaimSalesperson.tsx', import.meta.url)), 'utf8');
  assert.match(workspace, /dealDeskApi\.claim\(deal\.id\)/);
  assert.match(workspace, /perms\.claim/);
  assert.match(workspace, /Claim deal/);
  assert.match(queue, /dealDeskApi\.claim\(deal\.id\)/);
  assert.match(queue, /label: 'Claim'/);
  assert.match(claimUi, /dealDeskApi\.takeSalesperson\(dealId\)/);
  assert.match(claimUi, /Claim Deal/);
  assert.doesNotMatch(claimUi, /dealDeskApi\.claim\(/);
  assert.match(workspace, /ClaimSalespersonButton/);
  assert.match(queue, /ClaimSalespersonButton/);
  assert.match(queue, /UnassignedBadge/);
});

test('success and 409 claim messages stay distinct from F&I claiming', () => {
  assert.equal(SALESPERSON_CLAIM_SUCCESS, 'Deal claimed — you are now the salesperson on this deal');
  assert.equal(salespersonClaimFailure({ status: 409, message: 'Already claimed by Pat' }).conflict, true);
  assert.equal(salespersonClaimFailure({ status: 409, message: 'Already claimed by Pat' }).message, 'Already claimed by Pat');
  assert.equal(salespersonClaimFailure({ status: 409, message: 'Request failed (409)' }).message, SALESPERSON_CLAIM_CONFLICT);
  assert.equal(salespersonClaimFailure({ status: 500, message: 'Nope' }).conflict, false);
});

test('Start Deal opens a returned unassigned deal instead of treating it as an error', () => {
  const button = fs.readFileSync(fileURLToPath(new URL('../src/components/leads/StartDealButton.tsx', import.meta.url)), 'utf8');
  assert.equal(startedDealHref({ id: 'deal-9' }), '/crm/deal-desk/deal-9');
  assert.equal(shouldSubmitStartedDeal({ id: 'deal-9', stage: 'draft', salesperson: { id: 'sp-1', name: 'Sam' } }), true);
  assert.equal(shouldSubmitStartedDeal({ id: 'deal-9', stage: 'draft', salesperson: null }), false);
  assert.equal(shouldSubmitStartedDeal({ id: 'deal-9', stage: 'submitted', salesperson: null }), false);
  assert.equal(dealIdFromStartError({ payload: { deal: { id: 'deal-9' } } }), 'deal-9');
  assert.equal(dealIdFromStartError({ payload: { data: { dealId: 'deal-8' } } }), 'deal-8');
  assert.match(button, /startedDealHref\(deal\)/);
  assert.match(button, /shouldSubmitStartedDeal\(deal\)/);
  assert.match(button, /dealIdFromStartError\(error\)/);
  assert.match(button, /router\.push\(startedDealHref\(deal\) \|\| href\)/);
  assert.match(button, /missingFromError/);
  assert.match(button, /missingLine/);
});
