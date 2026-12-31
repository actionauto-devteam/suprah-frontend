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

const read = (rel) => fs.readFileSync(fileURLToPath(new URL('../src/' + rel, import.meta.url)), 'utf8');
const { movedOffReasonLabel, restoreThreadLine, withRestoreThreadMessages } = loadLib('deal-desk/fmMovedOff');

test('Moved off me is a My Deals tab that lists the leave reason and Take back', () => {
  const queue = read('components/deal-desk/QueueView.tsx');
  assert.match(queue, /Moved off me/);
  assert.match(queue, /scope === 'moved_off'/);
  assert.match(queue, /Take back/);
  assert.match(queue, /Moved to \{moved\.toFm\?\.name/);
  assert.match(queue, /dealDeskApi\.assign\(d\.id, 'fm', meId\)/);
  assert.match(queue, /Take deal #\$\{d\.dealNumber\} back from/);
  const api = read('lib/deal-desk/api.ts');
  assert.match(api, /movedOffMe/);
  const hooks = read('lib/deal-desk/hooks.ts');
  assert.match(hooks, /movedOffMe: movedOffTab \? '1'/);
});

test('restore events get a thread line when the deal thread has none', () => {
  assert.equal(movedOffReasonLabel('clock'), 'Clock');
  assert.equal(movedOffReasonLabel('restore'), 'Restore');
  assert.equal(movedOffReasonLabel('reassigned by Bea FM'), 'Reassigned by Bea FM');
  assert.equal(restoreThreadLine({ action: 'fm_clock_restored', createdAt: '2026-12-30T23:24:00.000Z', meta: { fromName: 'Nick', toName: 'Steena' } }), 'Finance Manager restored from Nick to Steena.');
  const messages = withRestoreThreadMessages(
    [{ id: '1', dealId: 'd1', kind: 'user', body: 'On it', createdAt: '2026-12-30T23:00:00.000Z' }],
    [{ id: 'e1', action: 'fm_clock_restored', createdAt: '2026-12-30T23:24:00.000Z', meta: { toName: 'Steena' } }],
    'd1',
  );
  assert.equal(messages.length, 2);
  assert.equal(messages[1].kind, 'system');
  assert.match(messages[1].body, /Finance Manager restored to Steena/);
  const workspace = read('components/deal-desk/DealWorkspace.tsx');
  assert.match(workspace, /fm-restore-line/);
  assert.match(workspace, /withRestoreThreadMessages/);
});
