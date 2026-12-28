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
  dealLinkedLeadId,
  dealCrmLeadHref,
  DEAL_CRM_UNLINKED_HINT,
} = loadLib('deal-desk/crmConversation');

const read = (rel) => fs.readFileSync(fileURLToPath(new URL(`../${rel}`, import.meta.url)), 'utf8');

test('a deal exposes its linked CRM lead id and ignores blanks', () => {
  assert.equal(dealLinkedLeadId({ customer: { leadId: 'lead-42' } }), 'lead-42');
  assert.equal(dealLinkedLeadId({ customer: { leadId: '  lead-42  ' } }), 'lead-42');
  assert.equal(dealLinkedLeadId({ customer: { leadId: '' } }), null);
  assert.equal(dealLinkedLeadId({ customer: {} }), null);
  assert.equal(dealLinkedLeadId({}), null);
  assert.equal(dealLinkedLeadId(null), null);
});

test('Deal Desk opens the lead inbox with the lead query param', () => {
  assert.equal(dealCrmLeadHref('abc 1'), '/crm/leads?lead=abc%201');
  assert.match(DEAL_CRM_UNLINKED_HINT, /not linked to a CRM lead/);
});

test('the deal workspace wires CRM conversations through the existing lead quick view', () => {
  const workspace = read('src/components/deal-desk/DealWorkspace.tsx');
  const panel = read('src/components/deal-desk/DealCrmConversation.tsx');
  const quickView = read('src/components/leads/LeadQuickView.tsx');
  const conversationApi = read('src/lib/api/leadConversation.ts');
  const composerApi = read('src/lib/api/leadComposer.ts');

  assert.match(workspace, /DealConversationPanel/);
  assert.match(workspace, /DealCrmChatButton/);
  assert.match(workspace, /DealCrmConversationDrawer/);
  assert.match(workspace, /dealLinkedLeadId\(deal\)/);
  assert.match(workspace, /leadId=\{leadId\}/);
  assert.match(workspace, /onOpenCrmChat=\{openCrmChat\}/);

  assert.match(panel, /Deal Thread/);
  assert.match(panel, /CRM Conversation/);
  assert.match(panel, /LeadQuickViewPanel/);
  assert.match(panel, /LeadQuickViewSheet/);
  assert.match(panel, /deal-crm-expand/);
  assert.match(panel, /deal-crm-chat|DealCrmChatButton/);
  assert.match(panel, /DEAL_CRM_UNLINKED_HINT/);
  assert.match(panel, /dealCrmLeadHref/);
  assert.match(panel, /wide/);

  assert.match(quickView, /fetchLeadConversation/);
  assert.match(quickView, /ConversationView/);
  assert.match(quickView, /fetchLeadReplyOptions/);
  assert.match(quickView, /wide \? "sm:max-w-3xl lg:max-w-4xl"/);
  assert.match(conversationApi, /\/api\/leads\/\$\{leadId\}\/conversation/);
  assert.match(composerApi, /\/api\/leads\/\$\{leadId\}\/reply-options/);
});

test('CRM conversation stays disabled when the deal has no linked lead', () => {
  const panel = read('src/components/deal-desk/DealCrmConversation.tsx');
  assert.match(panel, /disabled=\{disabled\}/);
  assert.match(panel, /disabled=\{!crmReady\}/);
  assert.match(panel, /open=\{open && Boolean\(leadId\)\}/);
  assert.match(panel, /deal-crm-unlinked/);
});
