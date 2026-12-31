import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import typescript from 'typescript';

const source = fs.readFileSync(new URL('../src/lib/supraspace-mention-groups.ts', import.meta.url), 'utf8');
const compiled = typescript.transpileModule(source, { compilerOptions: { module: typescript.ModuleKind.CommonJS, target: typescript.ScriptTarget.ES2022 } }).outputText;
const loadedModule = { exports: {} };
vm.runInNewContext(compiled, { module: loadedModule, exports: loadedModule.exports });
const groups = loadedModule.exports;

const finance = { _id: 'g1', name: 'Lehi FMs', handle: 'lehi-fms', memberIds: ['u1', 'u2'] };
assert.equal(groups.mentionGroupSearchScore(finance, 'lehi fm'), 1);
assert.equal(groups.mentionGroupSearchScore(finance, "lehi fm's"), 0);
assert.equal(groups.mentionGroupSearchScore(finance, 'provo'), null);
assert.equal(groups.formatSupraSpaceGroupMention(finance), '@[Lehi FMs](group:g1)');
assert.equal(groups.formatSupraSpaceGroupMentionLabel(finance), 'Lehi FMs');
assert.equal(groups.serializeSupraSpaceGroupMentions('Please review @Lehi FMs today', [finance]), 'Please review @[Lehi FMs](group:g1) today');
assert.equal(groups.unwrapSupraSpaceMentionTokens('Please review @[Lehi FMs](group:g1) today'), 'Please review @Lehi FMs today');
assert.equal(groups.contentMentionsGroup('Please review @lehi-fms today', finance), true);
assert.equal(groups.contentMentionsGroup('Please review @Lehi FMs today', finance), true);
assert.equal(groups.userBelongsToMentionedGroup('Need eyes @lehi-fms', 'u2', [finance]), true);
assert.equal(groups.userBelongsToMentionedGroup('Need eyes @lehi-fms', 'u9', [finance]), false);
assert.equal(groups.canManageSupraSpaceMentionGroups('manager'), true);
assert.equal(groups.canManageSupraSpaceMentionGroups('employee'), false);
assert.deepEqual(
  Array.from(groups.filterMentionGroups([
    { name: 'Service Desk', handle: 'service' },
    finance,
  ], 'lehi').map(group => group.name)),
  ['Lehi FMs'],
);
console.log('SupraSpace mention-group checks passed.');
