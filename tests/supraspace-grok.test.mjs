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

const grok = loadLib('supraspace-grok');
const read = (relativePath) => fs.readFileSync(fileURLToPath(new URL(relativePath, import.meta.url)), 'utf8');

test('the channel icon follows grokEnabled and the switch follows canToggleGrok', () => {
  assert.equal(grok.isGrokEnabled({ grokEnabled: true }), true);
  assert.equal(grok.isGrokEnabled({ grokEnabled: false }), false);
  assert.equal(grok.isGrokEnabled({}), false);
  assert.equal(grok.isGrokEnabled(null), false);

  assert.equal(grok.shouldShowGrokToggle({ canToggleGrok: true }), true);
  assert.equal(grok.shouldShowGrokToggle({ canToggleGrok: false }), false);
  assert.equal(grok.shouldShowGrokToggle({}), false);
  assert.equal(grok.shouldShowGrokToggle(undefined), false);

  assert.equal(grok.grokReadOnlyNotice({ grokEnabled: true, canToggleGrok: false }), grok.GROK_MANAGED_LINE);
  assert.equal(grok.grokReadOnlyNotice({ grokEnabled: true }), grok.GROK_MANAGED_LINE);
  assert.equal(grok.grokReadOnlyNotice({ grokEnabled: true, canToggleGrok: true }), null);
  assert.equal(grok.grokReadOnlyNotice({ grokEnabled: false, canToggleGrok: false }), null);
  assert.equal(grok.GROK_CHANNEL_TOOLTIP, 'Grok is on in this channel');
  assert.equal(grok.GROK_MANAGED_LINE.includes('Jason'), false);
  assert.equal(grok.GROK_MANAGED_LINE.includes('Action Auto'), false);
});

test('a forbidden channel toggle uses the generic admin message', () => {
  assert.equal(
    grok.grokToggleErrorMessage({ response: { status: 403, data: { message: 'nope' } } }),
    'Only people your admin has allowed can turn Grok on or off.',
  );
  assert.equal(
    grok.grokToggleErrorMessage({ response: { status: 500, data: { message: 'Try again later.' } } }),
    'Try again later.',
  );
  assert.equal(grok.grokToggleErrorMessage({}), 'Could not update Grok for this channel.');
});

test('a missing encryption key is a plain settings message', () => {
  assert.equal(
    grok.grokConfigErrorMessage({ response: { status: 503, data: { message: 'AGENT_WEBHOOK_KEY missing' } } }),
    grok.GROK_ENCRYPTION_KEY_MESSAGE,
  );
  assert.equal(grok.GROK_ENCRYPTION_KEY_MESSAGE.toLowerCase().includes('encryption key'), true);
  assert.equal(
    grok.grokConfigErrorMessage({ response: { status: 400, data: { message: 'Webhook URL must use https.' } } }),
    'Webhook URL must use https.',
  );
});

test('the webhook body keeps a blank secret and clears one only when asked', () => {
  const kept = grok.buildGrokConfigPutBody({
    webhookUrl: ' https://hooks.example.com/grok ',
    webhookSecret: '',
    enabled: true,
    grokToggleUserIds: ['a', 'a', ' b '],
  });
  assert.equal(kept.ok, true);
  assert.deepEqual(kept.body, {
    webhookUrl: 'https://hooks.example.com/grok',
    enabled: true,
    grokToggleUserIds: ['a', 'b'],
  });
  assert.equal('webhookSecret' in kept.body, false);

  const cleared = grok.buildGrokConfigPutBody({
    webhookUrl: 'https://hooks.example.com/grok',
    webhookSecret: '',
    clearSecret: true,
    enabled: false,
    grokToggleUserIds: [],
  });
  assert.equal(cleared.body.webhookSecret, '');

  const replaced = grok.buildGrokConfigPutBody({
    webhookUrl: 'https://hooks.example.com/grok',
    webhookSecret: 'new-secret',
    clearSecret: true,
    enabled: true,
    grokToggleUserIds: [],
  });
  assert.equal(replaced.body.webhookSecret, 'new-secret');

  assert.deepEqual(grok.buildGrokConfigPutBody({
    webhookUrl: 'http://hooks.example.com/grok',
    webhookSecret: '',
    enabled: true,
    grokToggleUserIds: [],
  }), { ok: false, message: grok.GROK_WEBHOOK_HTTPS_MESSAGE });
  assert.equal(grok.buildGrokConfigPutBody({
    webhookUrl: '',
    webhookSecret: '',
    enabled: true,
    grokToggleUserIds: [],
  }).ok, false);
  assert.equal(grok.isHttpsWebhookUrl('https://hooks.example.com/grok'), true);
  assert.equal(grok.isHttpsWebhookUrl('not a url'), false);
});

test('config and user search payloads unwrap ids and names without the secret', () => {
  const config = grok.readGrokAgentConfig({
    data: {
      webhookUrl: 'https://hooks.example.com/grok',
      enabled: true,
      hasSecret: true,
      webhookSecret: 'should-not-be-kept',
      updatedBy: { id: 'admin-1', name: 'Avery Admin' },
      updatedAt: '2026-12-19T00:00:00.000Z',
      grokToggleUserIds: ['user-2', 'user-1'],
      grokToggleUsers: [
        { id: 'user-1', name: 'Casey', email: 'casey@example.com' },
        { _id: 'user-2', fullName: 'Riley', email: 'riley@example.com' },
      ],
    },
  });
  assert.equal(config.webhookUrl, 'https://hooks.example.com/grok');
  assert.equal(config.hasSecret, true);
  assert.equal(config.webhookSecret, undefined);
  assert.deepEqual(config.grokToggleUserIds, ['user-2', 'user-1']);
  assert.equal(config.grokToggleUsers[1].name, 'Casey');
  assert.equal(config.updatedBy.name, 'Avery Admin');
  assert.equal(grok.readGrokAgentConfig({ data: { ok: true } }), null);

  const users = grok.readGrokUserSearchResults({
    data: {
      users: [
        { _id: 'user-3', fullName: 'Jordan Lee', email: 'jordan@example.com' },
        { id: 'user-3', name: 'Duplicate' },
        { name: 'No id' },
      ],
    },
  });
  assert.deepEqual(users, [{ id: 'user-3', name: 'Jordan Lee', email: 'jordan@example.com' }]);
});

test('picker edits and conversation updates stay local until the server agrees', () => {
  const casey = { id: 'user-1', name: 'Casey', email: 'casey@example.com' };
  const added = grok.addGrokToggleUser([casey], { id: 'user-1', name: 'Casey again', email: '' });
  assert.equal(added.length, 1);
  const withRiley = grok.addGrokToggleUser(added, { _id: 'ignored', id: 'user-2', name: ' Riley ', email: ' r@example.com ' });
  assert.deepEqual(grok.grokToggleUserIds(withRiley), ['user-1', 'user-2']);
  assert.deepEqual(grok.removeGrokToggleUser(withRiley, 'user-1').map((user) => user.id), ['user-2']);

  const conversations = [
    { _id: 'c1', grokEnabled: false, canToggleGrok: true, name: 'Sales' },
    { _id: 'c2', grokEnabled: true },
  ];
  const updated = grok.mergeConversationUpdate(conversations, { _id: 'c1', grokEnabled: true });
  assert.equal(updated[0].grokEnabled, true);
  assert.equal(updated[0].name, 'Sales');
  assert.equal(updated[0].canToggleGrok, true);
  assert.equal(grok.mergeConversationUpdate(conversations, { grokEnabled: true }), conversations);
  assert.equal(grok.isBotMessageAuthor({ isBot: true, fullName: 'Suprah Web Dev' }), true);
  assert.equal(grok.isBotMessageAuthor({ fullName: 'Suprah Web Dev' }), false);
  assert.equal(grok.formatGrokUpdatedLine({ name: 'Avery Admin' }, 'Dec 19, 2026, 1:00 AM'), 'Last updated by Avery Admin on Dec 19, 2026, 1:00 AM.');
});

test('the billing page is the Grok settings screen and the channel chrome shows the badge', () => {
  const settings = read('../src/app/(dashboard)/billing/grok/page.tsx');
  const billing = read('../src/app/(dashboard)/billing/page.tsx');
  const channel = read('../src/app/(chat)/supraspace/page.tsx');
  const dropdown = read('../src/components/supraspace/MessengerDropdown.tsx');
  const popup = read('../src/components/supraspace/ChatPopupManager.tsx');
  const badge = read('../src/components/supraspace/GrokChannelBadge.tsx');
  for (const id of ['grok-webhook-url', 'grok-webhook-secret', 'grok-enabled', 'grok-config-save', 'grok-toggle-users']) {
    assert.match(settings, new RegExp(`id="${id}"`));
  }
  assert.match(settings, /name="grok-webhook-url"/);
  assert.match(settings, /name="grok-webhook-secret"/);
  assert.match(settings, /name="grok-enabled"/);
  assert.match(settings, /name="grok-toggle-users"/);
  assert.match(settings, /Grok access/);
  assert.match(settings, /canManagePayments/);
  assert.match(settings, /\/api\/integrations\/agent\/config/);
  assert.match(settings, /\/api\/integrations\/agent\/users/);
  assert.match(billing, /settings\?\.canManagePayments[\s\S]{0,500}\/billing\/grok/);
  assert.match(channel, /ss4-conv-name/);
  assert.match(channel, /GrokChannelBadge/);
  assert.match(channel, /GrokChannelControl/);
  assert.match(channel, /BotAuthorTag/);
  assert.match(dropdown, /GrokChannelBadge/);
  assert.match(popup, /GrokChannelBadge/);
  assert.match(popup, /GrokChannelControl/);
  assert.match(popup, /BotAuthorTag/);
  assert.match(badge, /GROK_CHANNEL_TOOLTIP/);
});
