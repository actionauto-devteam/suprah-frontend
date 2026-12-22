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

const { customerConversationHref } = loadLib('deal-desk/customerConversation');

test('a linked lead opens the existing CRM conversation deep-link', () => {
  assert.equal(
    customerConversationHref({ leadId: 'lead_abc', phone: '+18018825077' }),
    '/crm/leads?leadId=lead_abc',
  );
  assert.equal(
    customerConversationHref({ leadId: '  id/with space  ' }),
    '/crm/leads?leadId=id%2Fwith%20space',
  );
});

test('with no lead id, a customer phone falls back to CRM search', () => {
  assert.equal(
    customerConversationHref({ phone: '+18018825077' }),
    '/crm/leads?leadSearch=%2B18018825077',
  );
  assert.equal(customerConversationHref({ leadId: '  ', phone: ' 8018825077 ' }), '/crm/leads?leadSearch=8018825077');
});

test('the link is hidden when the deal has neither a lead nor a phone', () => {
  assert.equal(customerConversationHref(null), null);
  assert.equal(customerConversationHref({}), null);
  assert.equal(customerConversationHref({ leadId: '', phone: '   ' }), null);
});

test('the Live conversation panel wires the new-tab CRM link on desktop and phone', () => {
  const workspace = fs.readFileSync(fileURLToPath(new URL('../src/components/deal-desk/DealWorkspace.tsx', import.meta.url)), 'utf8');
  const link = fs.readFileSync(fileURLToPath(new URL('../src/components/deal-desk/CustomerConversationLink.tsx', import.meta.url)), 'utf8');
  const leads = fs.readFileSync(fileURLToPath(new URL('../src/components/LeadsTab.tsx', import.meta.url)), 'utf8');

  assert.match(workspace, /title="Live conversation"/);
  assert.match(workspace, /<CustomerConversationLink customer=\{deal\.customer\} \/>/);
  assert.equal((workspace.match(/<CustomerConversationLink customer=\{deal\.customer\} \/>/g) || []).length, 2);
  assert.match(workspace, /flex-wrap/);

  assert.match(link, /Customer conversation/);
  assert.match(link, /target="_blank"/);
  assert.match(link, /rel="noopener noreferrer"/);
  assert.match(link, /truncate/);
  assert.match(link, /if \(!href\) return null/);

  assert.match(leads, /params\.get\("leadId"\)/);
  assert.match(leads, /params\.get\("leadSearch"\)/);
  assert.match(leads, /You don't have access to this lead/);
});
