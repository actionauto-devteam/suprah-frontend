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

test('older Grok config payloads keep the current settings screen', () => {
  const config = grok.readGrokAgentConfig({
    data: {
      webhookUrl: 'https://hooks.example.com/grok',
      enabled: true,
      hasSecret: true,
      grokToggleUserIds: [],
      grokToggleUsers: [],
    },
  });
  const view = grok.grokSettingsViewState(config);
  assert.equal(view.legacy, true);
  assert.equal(view.showWebhookFields, true);
  assert.equal(view.showOrgEnabledSwitch, true);
  assert.equal(view.showInheritedStatus, false);
  assert.equal(view.showPlatformDefault, false);
  assert.equal(view.collapseOrgOverride, false);
  assert.equal(view.orgWebhookUrl, 'https://hooks.example.com/grok');
  assert.equal(view.requireOrgWebhookToSave, true);
  assert.equal(grok.buildGrokConfigPutBody({
    webhookUrl: '',
    webhookSecret: '',
    enabled: true,
    grokToggleUserIds: [],
  }).ok, false);
});

test('inherited platform defaults hide webhook fields and never copy the platform URL', () => {
  const config = grok.readGrokAgentConfig({
    data: {
      webhookUrl: 'https://platform.example.com/secret-hook',
      enabled: true,
      hasSecret: true,
      grokToggleUserIds: ['user-1'],
      grokToggleUsers: [{ id: 'user-1', name: 'Casey', email: 'casey@example.com' }],
      platformDefaultActive: true,
      inheritsPlatformDefault: true,
      hideWebhookFields: true,
      canEditWebhook: false,
      canEditPlatformDefault: false,
    },
  });
  const view = grok.grokSettingsViewState(config);
  assert.equal(view.legacy, false);
  assert.equal(view.hideWebhookFields, true);
  assert.equal(view.showWebhookFields, false);
  assert.equal(view.showOrgEnabledSwitch, false);
  assert.equal(view.showInheritedStatus, true);
  assert.equal(view.showToggleUsers, true);
  assert.equal(view.showPlatformDefault, false);
  assert.equal(view.orgWebhookUrl, '');
  assert.equal(view.orgHasSecret, false);
  assert.equal(view.omitOrgWebhookOnSave, true);
  assert.equal(view.allowChannelToggleWithoutOrgConfig, true);
  assert.equal(grok.GROK_INHERITED_STATUS, 'Grok is set up for your dealership. Turn it on or off in each SupraSpace channel.');
  assert.equal(grok.grokChannelToggleNeedsOrgWebhook(config), false);

  const saved = grok.buildGrokConfigPutBody({
    webhookUrl: config.webhookUrl,
    webhookSecret: '',
    enabled: true,
    grokToggleUserIds: ['user-1'],
    requireWebhookUrl: view.requireOrgWebhookToSave,
    omitWebhook: view.omitOrgWebhookOnSave,
  });
  assert.equal(saved.ok, true);
  assert.equal('webhookUrl' in saved.body, false);
  assert.equal('webhookSecret' in saved.body, false);
});

test('super admins edit the platform default and keep the dealership override collapsed', () => {
  const config = grok.readGrokAgentConfig({
    data: {
      webhookUrl: 'https://platform.example.com/secret-hook',
      enabled: true,
      hasSecret: true,
      grokToggleUserIds: [],
      grokToggleUsers: [],
      platformDefaultActive: true,
      inheritsPlatformDefault: true,
      hideWebhookFields: false,
      canEditWebhook: true,
      canEditPlatformDefault: true,
    },
  });
  const view = grok.grokSettingsViewState(config);
  assert.equal(view.canEditPlatformDefault, true);
  assert.equal(view.showPlatformDefault, true);
  assert.equal(view.collapseOrgOverride, true);
  assert.equal(view.showWebhookFields, true);
  assert.equal(view.showOrgEnabledSwitch, false);
  assert.equal(view.orgWebhookUrl, '');
  assert.equal(view.orgHasSecret, false);
  assert.equal(view.requireOrgWebhookToSave, false);
  assert.equal(grok.GROK_PLATFORM_DEFAULT_LABEL, 'Platform default (all dealerships)');
  assert.equal(grok.GROK_ORG_OVERRIDE_SUMMARY, 'Override for this dealership (advanced)');

  const platform = grok.buildGrokPlatformPutBody({
    webhookUrl: ' https://platform.example.com/grok ',
    webhookSecret: '',
  });
  assert.equal(platform.ok, true);
  assert.deepEqual(platform.body, { webhookUrl: 'https://platform.example.com/grok' });
});

test('the Grok settings page keeps the required field ids and platform copy', () => {
  const settings = read('../src/app/(dashboard)/billing/grok/page.tsx');
  for (const id of ['grok-webhook-url', 'grok-webhook-secret', 'grok-enabled', 'grok-config-save', 'grok-toggle-users']) {
    assert.match(settings, new RegExp(`id="${id}"`));
  }
  assert.match(settings, /GROK_INHERITED_STATUS/);
  assert.match(settings, /GROK_ORG_OVERRIDE_SUMMARY/);
  assert.match(settings, /GROK_PLATFORM_DEFAULT_LABEL/);
  assert.match(settings, /scope=platform/);
  assert.match(settings, /grokSettingsViewState/);
});
