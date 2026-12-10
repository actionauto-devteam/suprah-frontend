// Batch 2026-12-10: CRM message templates are quicker to use (pinned buttons
// above the lead message box and "/" search) and safer (confirm before delete,
// errors shown, missing names read "there", readable text, one name).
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
  const require = (id) => (id.startsWith('@/lib/') ? loadLib(id.slice('@/lib/'.length)) : {});
  new Function('exports', 'require', 'module', outputText)(cjs.exports, require, cjs);
  return cjs.exports;
}

const source = (path) => fs.readFileSync(fileURLToPath(new URL(`../src/${path}`, import.meta.url)), 'utf8');

const {
  MAX_PINNED_TEMPLATES,
  applySlashTemplate,
  fillTemplateText,
  matchTemplates,
  pinnedCount,
  quickTemplates,
  slashQuery,
} = loadLib('template-shortcuts');

const t = (title, extra = {}) => ({ _id: title, title, body: `${title} text`, mine: true, ...extra });

test('missing or placeholder names read "there", and a missing last name leaves no gap', () => {
  const body = 'Hi {{firstName}} {{lastName}}, is the {{vehicle}} still on your list?';
  assert.equal(fillTemplateText(body, { firstName: 'Unknown', lastName: 'Unknown' }), 'Hi there, is the vehicle still on your list?');
  assert.equal(fillTemplateText(body, { firstName: '', lastName: '', vehicle: '2021 Toyota Tacoma' }), 'Hi there, is the 2021 Toyota Tacoma still on your list?');
  assert.equal(fillTemplateText('Hi {{firstName}},', { firstName: '-' }), 'Hi there,');
  assert.equal(fillTemplateText('Hi {{firstName}} {{lastName}}!', { firstName: 'Casey', lastName: 'Driver' }), 'Hi Casey Driver!');
  assert.equal(fillTemplateText('Open until 7 PM.'), 'Open until 7 PM.');
});

test('the buttons show pins in the order they were pinned, up to 5', () => {
  const list = [
    t('Hours', { pinned: true, pinnedAt: '2026-12-10T15:00:00Z' }),
    t('Price', { pinned: true, pinnedAt: '2026-12-10T14:00:00Z' }),
    t('Trade-in'),
    t('Someone else private', { mine: false, sharedWithTeam: false, pinned: true, pinnedAt: '2026-12-10T13:00:00Z' }),
  ];
  const out = quickTemplates(list);
  assert.equal(out.pinned, true);
  assert.deepEqual(out.items.map((x) => x.title), ['Price', 'Hours']);
  assert.equal(pinnedCount(list), 2);
  const many = Array.from({ length: 7 }, (_, i) => t(`P${i}`, { pinned: true, pinnedAt: `2026-12-10T1${i}:00:00Z` }));
  assert.equal(quickTemplates(many).items.length, MAX_PINNED_TEMPLATES);
});

test('with no pins, the buttons show your 3 most used (team order for ties)', () => {
  const out = quickTemplates([t('A'), t('B', { myUsageCount: 2 }), t('C', { myUsageCount: 5 }), t('D'), t('Team', { mine: false, sharedWithTeam: true, myUsageCount: 1 })]);
  assert.equal(out.pinned, false);
  assert.deepEqual(out.items.map((x) => x.title), ['C', 'B', 'Team']);
  assert.deepEqual(quickTemplates([]).items, []);
});

test('"/" opens the search only at the start of a word, never in links or fractions', () => {
  assert.deepEqual(slashQuery('/pri', 4), { start: 0, query: 'pri' });
  assert.deepEqual(slashQuery('Thanks! /hou', 12), { start: 8, query: 'hou' });
  assert.deepEqual(slashQuery('Hi /', 4), { start: 3, query: '' });
  assert.equal(slashQuery('and/or', 6), null);
  assert.equal(slashQuery('1/2', 3), null);
  assert.equal(slashQuery('https://suprah.ai', 17), null);
  assert.equal(slashQuery('/pri ce', 7), null);
  assert.equal(slashQuery('/pri then', 4)?.query, 'pri');
});

test('the "/" search ranks title starts first, then words, then text, and skips others\' private templates', () => {
  const list = [t('Price drop'), t('Store hours'), t('Our hours'), t('Trade-in', { body: 'About your price' }), t('Hidden', { mine: false, sharedWithTeam: false })];
  assert.deepEqual(matchTemplates(list, 'hou').map((x) => x.title), ['Store hours', 'Our hours']);
  assert.deepEqual(matchTemplates(list, 'storeh').map((x) => x.title), ['Store hours']);
  assert.deepEqual(matchTemplates(list, 'price').map((x) => x.title), ['Price drop', 'Trade-in']);
  assert.equal(matchTemplates(list, '').length, 4);
  assert.deepEqual(matchTemplates(list, 'hidden'), []);
});

test('using a "/" result swaps the typed search for the message and puts the cursor after it', () => {
  const text = 'Thanks! /hou and more';
  const out = applySlashTemplate(text, 8, 12, 'We are open 9 to 7.');
  assert.equal(out.value, 'Thanks! We are open 9 to 7. and more');
  assert.equal(out.caret, 8 + 'We are open 9 to 7.'.length);
});

test('the message box offers the buttons and "/" search, and Enter picks a template instead of sending', () => {
  const reply = source('components/leads/ReplySection.tsx');
  assert.match(reply, /<QuickTemplateButtons/);
  assert.match(reply, /<TemplateSlashMenu/);
  assert.match(reply, /if \(slash\.handleKeyDown\(event\)\) return;\s*\n\s*if \(isSendShortcut/);
  assert.match(reply, /Type \/ for a template\./);
});

test('the top row holds the template buttons and Templates; the AI chip sits beside Draft', () => {
  const reply = source('components/leads/ReplySection.tsx');
  const top = reply.indexOf('data-testid="composer-templates-row"');
  assert.ok(top > 0, 'templates row exists');
  const quick = reply.indexOf('<QuickTemplateButtons', top);
  const picker = reply.indexOf('<CannedReplyPicker', top);
  const channels = reply.indexOf('aria-label="Send as"');
  const draftRow = reply.indexOf('(showDraftChip || aiStatusChip)');
  const box = reply.indexOf('ref={textareaRef}');
  assert.ok(top < quick && quick < picker && picker < channels, 'template buttons, then Templates, in the first row');
  assert.ok(channels < draftRow && draftRow < box, 'Draft row comes after, above the message box');
  assert.equal((reply.match(/<CannedReplyPicker/g) || []).length, 1, 'Templates appears once (not also in the bottom bar)');
  assert.equal((reply.match(/\{aiStatusChip\}/g) || []).length, 1, 'the AI chip appears once, in the Draft row');
});

test('templates work on phones: finger-sized buttons, no zoom while typing, a list that fits above the keyboard, taps that land', () => {
  const picker = source('components/leads/CannedReplyPicker.tsx');
  assert.match(picker, /var\(--radix-popover-content-available-height\)/);
  assert.doesNotMatch(picker, /max-h-72/);
  assert.equal((picker.match(/text-\[16px\][^"]*sm:text-\[13px\]/g) || []).length, 3, 'title, message and search boxes are 16px on phones');
  assert.match(picker, /"flex h-9 w-9 shrink-0/);
  assert.doesNotMatch(picker, /min-h-8 rounded-md(?! sm)/);
  const shortcuts = source('components/leads/TemplateShortcuts.tsx');
  assert.match(shortcuts, /min-h-9/);
  assert.match(shortcuts, /closeSoon/);
  assert.match(source('components/leads/ReplySection.tsx'), /onBlur=\{slash\.closeSoon\}/);
});

test('the template list confirms before deleting, shows errors, wraps titles and keeps text at 11px or larger', () => {
  const picker = source('components/leads/CannedReplyPicker.tsx');
  assert.match(picker, /Delete &ldquo;\{reply\.title\}&rdquo;\?/);
  assert.match(picker, /It's removed for everyone on the team\./);
  assert.match(picker, /userErrorMessage\(error, "save the template"\)/);
  assert.match(picker, /userErrorMessage\(error, "delete the template"\)/);
  assert.doesNotMatch(picker, /\btruncate\b/);
  for (const file of ['components/leads/CannedReplyPicker.tsx', 'components/leads/TemplateShortcuts.tsx']) {
    assert.doesNotMatch(source(file), /text-\[(?:[0-9]|10)(?:\.\d)?px\]/, `${file} has text under 11px`);
  }
});

test('the feature has one name: Templates', () => {
  const files = ['components/leads/CannedReplyPicker.tsx', 'components/crm/aiHub/automation/AutomationMessageTools.tsx'];
  for (const file of files) assert.doesNotMatch(source(file), /Quick repl|Saved repl|[Cc]anned repl(?!y\w)/, file);
  assert.match(source('components/leads/CannedReplyPicker.tsx'), /aria-label="Templates"/);
});
