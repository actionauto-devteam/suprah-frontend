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

const { membershipPathLabel, membershipUseAnyway, membershipOf } = loadLib('deal-desk/lenderRules');

test('membership path labels cover each status', () => {
  assert.equal(membershipPathLabel({ membership: { status: 'qualifies', path: 'Lives in Utah County' } }), 'Lives in Utah County');
  assert.equal(membershipPathLabel({ membership: { status: 'association', path: 'Community Recreation Association · $5', associationName: 'Community Recreation Association', associationFee: 5 } }), 'Community Recreation Association · $5');
  assert.equal(membershipPathLabel({ membership: { status: 'unknown', path: 'Membership: confirm' } }), 'Membership: confirm');
  assert.equal(membershipOf({ membership: { status: 'qualifies', path: 'Lives in Salt Lake County · via co-borrower, confirm with lender', viaCoBorrower: true } })?.viaCoBorrower, true);
});

test('use anyway is only for a soft membership miss', () => {
  assert.equal(membershipUseAnyway({ membership: { status: 'not_eligible', path: 'Not eligible', soft: true }, eligibility: { status: 'unknown' } }), true);
  assert.equal(membershipUseAnyway({ membership: { status: 'not_eligible', path: 'Not eligible', soft: true }, eligibility: { status: 'ineligible' } }), false);
  assert.equal(membershipUseAnyway({ membership: { status: 'unknown', path: 'Membership: confirm' } }), false);
});
