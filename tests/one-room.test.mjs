import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import ts from 'typescript';

// Loads a src/lib TypeScript file the same way the other tests do.
function loadLib(name) {
  const filename = fileURLToPath(new URL(`../src/lib/${name}.ts`, import.meta.url));
  const { outputText } = ts.transpileModule(fs.readFileSync(filename, 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  });
  const cjs = { exports: {} };
  new Function('exports', 'require', 'module', outputText)(cjs.exports, () => ({}), cjs);
  return cjs.exports;
}

const { splitMentions } = loadLib('one-room');
const mentioned = (text, names) => splitMentions(text, names).map((part) => part.name).filter(Boolean);

test('One Room: only the people named with @ are mentioned (2026-12-04)', () => {
  const team = ['Ann', 'Ann Lee', 'J.R. (Lot)', 'José'];
  assert.deepEqual(mentioned('@Ann Lee can you wash it?', team), ['Ann Lee']);
  assert.deepEqual(mentioned('Thanks @Ann, and @José!', team), ['Ann', 'José']);
  assert.deepEqual(mentioned('@J.R. (Lot) the keys are inside', team), ['J.R. (Lot)']);
  assert.deepEqual(mentioned('@Anna is the customer. Ann knows her.', team), []);
  assert.deepEqual(mentioned('@Ann', []), []);
});

test('One Room: a message keeps all of its text', () => {
  const text = 'Hi @Ann Lee,\nthe truck (A123) is ready. @Ann';
  assert.equal(splitMentions(text, ['Ann', 'Ann Lee']).map((part) => part.text).join(''), text);
  assert.equal(splitMentions(text, []).map((part) => part.text).join(''), text);
});
