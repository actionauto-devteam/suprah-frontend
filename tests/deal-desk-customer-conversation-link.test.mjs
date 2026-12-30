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

const { dealLinkedLeadId, dealCrmLeadHref } = loadLib('deal-desk/crmConversation');
const read = (rel) => fs.readFileSync(fileURLToPath(new URL(`../${rel}`, import.meta.url)), 'utf8');

test('the customer conversation link targets the linked lead in the Lead Inbox', () => {
  const leadId = dealLinkedLeadId({ customer: { leadId: 'lead 7' } });
  assert.equal(dealCrmLeadHref(leadId), '/crm/leads?lead=lead%207');
  assert.equal(dealLinkedLeadId({ customer: { phone: '8015550100' } }), null);
  assert.equal(dealLinkedLeadId({ customer: {} }), null);
});

test('the conversation panel header shows the link on desktop and the phone Thread tab, and hides it without a lead', () => {
  const panel = read('src/components/deal-desk/DealCrmConversation.tsx');
  const workspace = read('src/components/deal-desk/DealWorkspace.tsx');
  const leads = read('src/components/LeadsTab.tsx');

  // one shared panel renders in the desktop sidebar and the mobile Thread tab
  assert.equal((workspace.match(/<DealConversationPanel /g) || []).length, 2);
  assert.match(workspace, /leadId=\{leadId\}/);
  assert.match(panel, /<CustomerConversationLink leadId=\{leadId\} \/>/);
  assert.match(panel, /if \(!leadId\) return null;/);
  assert.match(panel, /href=\{dealCrmLeadHref\(leadId\)\}/);
  assert.match(panel, /target="_blank"/);
  assert.match(panel, /rel="noopener noreferrer"/);
  assert.match(panel, /Customer conversation/);
  assert.match(panel, /truncate/);
  assert.match(panel, /flex flex-wrap items-center justify-between/);

  // the Lead Inbox opens the lead from ?lead=
  assert.match(leads, /params\.get\("lead"\)/);
});
