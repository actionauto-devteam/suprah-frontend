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
  const requireLib = (specifier) => {
    if (specifier === '@/lib/sms-consent' || specifier === './sms-consent') return loadLib('sms-consent');
    return loadLib(specifier.replace(/^@\/lib\//, ''));
  };
  new Function('exports', 'require', 'module', outputText)(cjs.exports, requireLib, cjs);
  return cjs.exports;
}

const {
  SMS_CONSENT_FALLBACK_TEXT,
  SMS_CONSENT_TEXT_VERSION,
  resolveSmsConsentCopy,
  smsConsentPayload,
  smsConsentBadgeLabel,
  readSmsConsentBadge,
} = loadLib('sms-consent');

const { financeApplicationPayload } = loadLib('finance-application-payload');

function readSrc(rel) {
  return fs.readFileSync(fileURLToPath(new URL(`../${rel}`, import.meta.url)), 'utf8');
}

test('unchecked consent still sends false and the current text version', () => {
  assert.deepEqual(smsConsentPayload(false), {
    smsConsent: false,
    consentTextVersion: SMS_CONSENT_TEXT_VERSION,
  });
  assert.deepEqual(smsConsentPayload(true, '2026.12.1'), {
    smsConsent: true,
    consentTextVersion: '2026.12.1',
  });
});

test('missing API copy falls back to the published consent text', () => {
  assert.deepEqual(resolveSmsConsentCopy(null), {
    text: SMS_CONSENT_FALLBACK_TEXT,
    version: SMS_CONSENT_TEXT_VERSION,
  });
  assert.equal(
    resolveSmsConsentCopy({ smsConsentText: '  Live consent copy.  ', smsConsentTextVersion: '2026.12.2' }).text,
    'Live consent copy.',
  );
});

test('badge labels match consent status', () => {
  assert.equal(smsConsentBadgeLabel('granted'), 'Texts OK');
  assert.equal(smsConsentBadgeLabel('declined'), 'No text consent');
  assert.equal(smsConsentBadgeLabel('unknown'), 'No text consent');
  assert.equal(smsConsentBadgeLabel('revoked'), 'Opted out');
  assert.equal(readSmsConsentBadge({ status: 'granted', at: null, source: 'webchat' }).status, 'granted');
  assert.equal(readSmsConsentBadge({}), null);
});

const financeForm = {
  personal: { applicationType: 'individual', firstName: 'Ana', lastName: 'Reyes', ssn: '123-45-6789', dob: '1990-04-12', dlNumber: 'D1234567', maritalStatus: 'single' },
  contact: { email: 'ana@example.com', phone: '(801) 555-0100' },
  residence: { address: '12 Main St', city: 'Orem', state: 'UT', zipCode: '84057', housingStatus: 'rent', monthlyPayment: 1200, yearsAtAddress: 2, monthsAtAddress: 3 },
  employment: { employerName: 'Acme', jobTitle: 'Technician', workPhone: '', annualIncome: 62000, incomeFrequency: 'bi-weekly', employmentYears: 3, employmentMonths: 6 },
  reference: { refName: 'Sam', refRelationship: 'Friend', refPhone: '8015550101' },
  tradeIn: { hasTradeIn: false },
};

test('finance payload includes the checkbox value', () => {
  assert.equal(financeApplicationPayload('veh-1', financeForm).smsConsent, false);
  assert.equal(financeApplicationPayload('veh-1', financeForm, { checked: true, version: '2026.12.1' }).smsConsent, true);
  assert.equal(financeApplicationPayload('veh-1', financeForm, { checked: true, version: '2026.12.1' }).consentTextVersion, '2026.12.1');
});

const FORM_FILES = [
  'public/deal-desk-widget.js',
  'src/components/webchat/WebChatWidget.tsx',
  'src/components/customer/BookTestDriveModal.tsx',
  'src/components/vehicle-inquiry-modal.tsx',
  'src/components/finance/FinanceApplicationFlow.tsx',
  'src/components/finance-application-modal.tsx',
  'src/app/referral/[code]/page.tsx',
];

test('public phone forms include an optional SMS consent checkbox and payload fields', () => {
  for (const rel of FORM_FILES) {
    const source = readSrc(rel);
    assert.match(source, /smsConsent/, rel);
    assert.match(source, /consentTextVersion|smsConsentPayload|consentCopy\.version/, rel);
    assert.doesNotMatch(source, /smsConsent.*required|required.*smsConsent/, rel);
  }
  const widget = readSrc('public/deal-desk-widget.js');
  assert.match(widget, /name="smsConsent"/);
  assert.match(widget, /smsConsent: !!s\.smsConsent/);
  assert.doesNotMatch(widget, /if \(!s\.smsConsent\)/);
});

test('deal workspace and lead detail show the consent badge', () => {
  const workspace = readSrc('src/components/deal-desk/DealWorkspace.tsx');
  assert.match(workspace, /SmsConsentBadge/);
  assert.match(workspace, /max-sm:hidden/);
  const phone = readSrc('src/components/leads/LeadPhoneWithConsent.tsx');
  assert.match(phone, /SmsConsentBadge/);
  assert.match(phone, /useLeadSmsConsent/);
  const inquiry = readSrc('src/components/leads/ConversationView.tsx');
  assert.match(inquiry, /LeadPhoneWithConsent/);
  const inbox = readSrc('src/components/conversation-workspace/adapters/lead-inbox-adapter.tsx');
  assert.match(inbox, /LeadPhoneWithConsent/);
  const hub = readSrc('src/components/conversation-workspace/adapters/communication-hub-adapter.tsx');
  assert.match(hub, /LeadPhoneWithConsent/);
  const leadsTab = readSrc('src/components/LeadsTab.tsx');
  assert.match(leadsTab, /smsConsent: details\.fields\.smsConsent \?\? lead\.smsConsent/);
  assert.match(leadsTab, /readSmsConsentBadge\(selectedLead\?\.smsConsent\)/);
});

test('webchat keeps the optional consent checkbox and drops implied consent-by-sending copy', () => {
  const widget = readSrc('src/components/webchat/WebChatWidget.tsx');
  assert.match(widget, /SmsConsentCheckbox/);
  assert.doesNotMatch(widget, /By sending, you agree to get text messages/);
  assert.doesNotMatch(widget, /webchat-text-consent/);
});
