// Batch 2026-12-10: CRM message templates are quicker to use (pinned buttons
// above the lead message box and "/" search) and safer (confirm before delete,
// errors shown, missing names read "there", readable text, one name).
// 2026-12-11: staff with Finance access can delete team templates others made,
// each template shows the initials of the person who added it (and who last
// edited it), the template list scrolls inside a smaller box, and the templates
// row sits under the Text/Email line (which holds Draft with Anna and Anna's
// status), in Text and Email alike.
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
  canDeleteTemplate,
  fillTemplateText,
  matchTemplates,
  nameInitials,
  pinnedCount,
  quickTemplates,
  slashQuery,
  templateEditedNote,
  templateMaker,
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

test('message box rows: the Text/Email line (with Draft with Anna and Anna\'s status) first, then the templates row, above Subject and the message box', () => {
  const reply = source('components/leads/ReplySection.tsx');
  const channels = reply.indexOf('aria-label="Send as"');
  const draft = reply.indexOf('data-testid="composer-draft-with-ai"');
  const chip = reply.indexOf('{aiStatusChip ? <span');
  const notices = reply.indexOf('composerMode === "reply" && sendNotice && (');
  const row = reply.indexOf('data-testid="composer-templates-row"');
  const quick = reply.indexOf('<QuickTemplateButtons', row);
  const picker = reply.indexOf('<CannedReplyPicker', row);
  const subject = reply.indexOf('composerMode === "reply" && emailSubject && (');
  const box = reply.indexOf('ref={textareaRef}');
  assert.ok(channels > 0 && draft > 0 && row > 0, 'both rows exist');
  assert.ok(channels < draft && draft < chip && chip < notices, 'first line: Text/Email, To, Draft with Anna, then Anna\'s status');
  assert.ok(notices < row && row < quick && quick < picker && picker < subject && subject < box, 'then the template buttons and Templates, above Subject (Email) and the message box (Text)');
  assert.equal((reply.match(/<CannedReplyPicker/g) || []).length, 1, 'Templates appears once (not also in the bottom bar)');
  assert.equal((reply.match(/\{aiStatusChip \? <span/g) || []).length, 1, 'Anna\'s status shows once, on the Text/Email line');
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

test('each template shows the initials of the person who added it, with the full name on hover or hold', () => {
  assert.equal(nameInitials('Jasmin Reyes'), 'JR');
  assert.equal(nameInitials('  rj  '), 'R');
  assert.equal(nameInitials('Mary Ann de la Cruz'), 'MC');
  assert.equal(nameInitials(''), '?');
  assert.equal(nameInitials(null), '?');
  assert.deepEqual(templateMaker(t('Mine', { createdByName: 'Casey Driver' })), { initials: 'CD', label: 'Added by you (Casey Driver)' });
  assert.deepEqual(templateMaker(t('Mine, no name')), { initials: 'Y', label: 'Added by you' });
  assert.deepEqual(templateMaker(t('Theirs', { mine: false, createdByName: 'Jasmin Reyes' })), { initials: 'JR', label: 'Added by Jasmin Reyes' });
  assert.deepEqual(templateMaker(t('Gone', { mine: false, createdByName: null })), { initials: '?', label: 'Added by someone who is no longer on the team' });

  const picker = source('components/leads/CannedReplyPicker.tsx');
  assert.match(picker, /<TemplateMakerAvatar reply=\{reply\} \/>/);
  assert.match(picker, /const LONG_PRESS_MS = \d+;/, 'phones open the name with a long press');
  assert.match(picker, /onContextMenu=/, 'holding the avatar does not open the phone menu');
  assert.match(picker, /<TooltipContent[^>]*className="z-\[210\]/, 'the name shows above the template box');
  assert.match(source('hooks/useCannedReplies.ts'), /createdByName\?: string \| null;/);
});

test('the Delete button follows the server: Finance staff can delete team templates others made', () => {
  assert.equal(canDeleteTemplate(t('Mine')), true);
  assert.equal(canDeleteTemplate(t('Old server', { mine: false, canEdit: false })), false);
  assert.equal(canDeleteTemplate(t('Old server, editable', { mine: false, canEdit: true })), true);
  assert.equal(canDeleteTemplate(t('Finance', { mine: false, canEdit: false, canDelete: true })), true);
  assert.equal(canDeleteTemplate(t('No access', { mine: false, canEdit: true, canDelete: false })), false);

  const picker = source('components/leads/CannedReplyPicker.tsx');
  assert.match(picker, /\{canDeleteTemplate\(reply\) && \(/);
  assert.match(picker, /Staff with Finance access can also delete it\./);
  assert.match(source('hooks/useCannedReplies.ts'), /canDelete\?: boolean;/);
});

test('the template box stays small and scrolls on computers and phones', () => {
  const picker = source('components/leads/CannedReplyPicker.tsx');
  assert.match(picker, /max-h-\[min\(26rem,65dvh,var\(--radix-popover-content-available-height\)\)\]/);
  assert.match(picker, /max-w-\[calc\(100vw-1\.5rem\)\]/);
  assert.doesNotMatch(picker, /34rem/);
  assert.equal((picker.match(/min-h-0 flex-1[^"]*overflow-y-auto overscroll-contain/g) || []).length, 2, 'the list and the edit form both scroll');
  const list = picker.indexOf('<TooltipProvider');
  const tip = picker.indexOf('Pin up to');
  assert.ok(list > 0 && tip > list && tip < picker.indexOf('</TooltipProvider>'), 'the pin tip scrolls with the list');
});

test('the initials popup also says who last edited the template, and when', () => {
  const now = new Date('2026-12-20T12:00:00Z');
  const at = '2026-12-11T15:00:00Z';
  assert.equal(templateEditedNote(t('Team', { mine: false, lastEditedAt: at, lastEditedByName: 'Jasmin Reyes' }), now), 'Last edited by Jasmin Reyes, Dec 11');
  assert.equal(templateEditedNote(t('Mine', { lastEditedAt: at, lastEditedByName: 'Casey Neal', lastEditedByYou: true }), now), 'Last edited by you, Dec 11');
  assert.equal(templateEditedNote(t('Gone', { mine: false, lastEditedAt: at, lastEditedByName: null }), now), 'Last edited by someone who is no longer on the team, Dec 11');
  assert.equal(templateEditedNote(t('Last year', { lastEditedAt: '2025-06-15T15:00:00Z', lastEditedByName: 'Jasmin Reyes' }), now), 'Last edited by Jasmin Reyes, Jun 15, 2025');
  assert.equal(templateEditedNote(t('Never edited'), now), null);
  assert.equal(templateEditedNote(t('Bad date', { lastEditedAt: 'not a date' }), now), null);

  const picker = source('components/leads/CannedReplyPicker.tsx');
  assert.match(picker, /const edited = templateEditedNote\(reply\);/);
  assert.match(picker, /\{edited && <span className="block">\{edited\}<\/span>\}/);
  assert.match(source('hooks/useCannedReplies.ts'), /lastEditedByName\?: string \| null;/);
});

test('a locked message box (for example, texting not set up) hides the templates and does not offer "/"', () => {
  const reply = source('components/leads/ReplySection.tsx');
  assert.match(reply, /const slashHint = shortcutTemplates\.length > 0 && !replyBlocked \?/);
  assert.match(reply, /\{composerMode === "reply" && !replyBlocked && \(\s*<div\s+className="[^"]*"\s+data-testid="composer-templates-row"/);
  assert.match(reply, /enabled: composerMode === "reply" && !replyBlocked && !isSending/);
});
