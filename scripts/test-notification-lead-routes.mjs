import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import typescript from 'typescript';

function loadTypeScriptModule(relativePath, dependencies = {}) {
  const source = fs.readFileSync(new URL(relativePath, import.meta.url), 'utf8');
  const compiled = typescript.transpileModule(source, {
    compilerOptions: {
      module: typescript.ModuleKind.CommonJS,
      target: typescript.ScriptTarget.ES2022,
    },
  }).outputText;
  const loadedModule = { exports: {} };
  vm.runInNewContext(compiled, {
    URL,
    URLSearchParams,
    module: loadedModule,
    exports: loadedModule.exports,
    require: specifier => dependencies[specifier],
  });
  return loadedModule.exports;
}

function loadServiceWorkerLeadLinkHelper() {
  const source = fs.readFileSync(new URL('../src/sw.ts', import.meta.url), 'utf8');
  const start = source.indexOf('function getLeadLinkId');
  const end = source.indexOf('function getNotificationIcon', start);
  assert.notEqual(start, -1);
  assert.notEqual(end, -1);
  const compiled = typescript.transpileModule(`${source.slice(start, end)}\nmodule.exports = { getLeadLinkId };`, {
    compilerOptions: {
      module: typescript.ModuleKind.CommonJS,
      target: typescript.ScriptTarget.ES2022,
    },
  }).outputText;
  const loadedModule = { exports: {} };
  vm.runInNewContext(compiled, {
    URL,
    module: loadedModule,
    exports: loadedModule.exports,
    self: { location: { origin: 'https://www.suprah-app.com' } },
  });
  return loadedModule.exports;
}

const iconStub = new Proxy({}, { get: () => function Icon() {} });
const leadRoute = loadTypeScriptModule('../src/lib/notification-lead-route.ts');
const shipmentTracking = loadTypeScriptModule('../src/lib/customer-shipment-tracking.ts');
const mentions = loadTypeScriptModule('../src/lib/deal-desk/mentions.ts');
const utils = loadTypeScriptModule('../src/components/notifications/notification-utils.ts', {
  'lucide-react': iconStub,
  '@/lib/customer-shipment-tracking': shipmentTracking,
  '@/lib/notification-lead-route': leadRoute,
  '@/lib/deal-desk/mentions': mentions,
  './notification-preference-categories': {
    notificationPreferenceCategories: [],
    adminNotificationPreferenceCategories: [],
  },
});

const leadId = '64b7f0c2a1b2c3d4e5f60718';
const noteId = '64b7f0c2a1b2c3d4e5f60799';
const leadLink = `/crm/leads?leadId=${leadId}`;
const route = (type, metadata, pathname = '/crm/dashboard') =>
  utils.getNotificationRoute({ _id: 'n1', type, title: 'Test', message: 'Test', metadata, isRead: false, createdAt: '', updatedAt: '' }, pathname);

assert.equal(route('new_lead', { leadId }), leadLink, 'new lead with a lead and no route opens the lead');
assert.equal(route('new_lead', { leadId, route: '/crm' }), leadLink, 'new lead with the old sign-in route opens the lead');
assert.equal(route('lead_status_changed', { leadId }), leadLink, 'status change opens the lead');
assert.equal(route('lead_assigned', { leadId, route: '/crm/dashboard' }), leadLink, 'assignment on the dashboard route opens the lead');
assert.equal(route('reminder', { leadId, route: '/crm' }), leadLink, 'reminder with the old sign-in route opens the lead');
assert.equal(route('ai_agent_handoff_needed', { leadId, route: '/crm/leads', conversationId: 'abc' }), leadLink, 'AI handoff opens the lead');
assert.equal(route('missed_call', { leadId, route: '/crm/leads' }), leadLink, 'missed call with a lead opens the lead');

const noteRoute = `/crm/leads?leadId=${leadId}&note=${noteId}`;
assert.equal(route('lead_note_mention', { leadId, route: noteRoute }), noteRoute, 'note mention link with a note is kept');
assert.equal(route('lead_inquiry_review', { leadId, route: '/crm/leads?review=1' }), '/crm/leads?review=1', 'inquiry review link is kept');
assert.equal(route('lead_inquiry_review', { leadId }), '/crm/leads?review=1', 'inquiry review fallback is kept');
assert.equal(route('crm_task_assigned', { leadId, route: '/crm/customers/abc' }), '/crm/customers/abc', 'specific task link is kept');

assert.equal(route('missed_call', {}), '/crm/leads', 'missed call without a lead opens the Lead Inbox');
assert.equal(route('new_lead', {}), '/crm/leads', 'new lead without a lead opens the Lead Inbox');
assert.equal(route('lead_assigned', undefined), '/crm/leads', 'assignment without metadata opens the Lead Inbox');
assert.equal(route('lead_status_changed', {}), '/crm/leads', 'status change without a lead opens the Lead Inbox');
assert.equal(route('reminder', {}), '/crm/leads', 'reminder without a lead opens the Lead Inbox');
assert.equal(route('crm_task_assigned', {}), '/crm/leads', 'task without a lead opens the Lead Inbox');
assert.equal(route('crm_task_due', {}), '/crm/leads', 'due task without a lead opens the Lead Inbox');

assert.equal(route('appointment_created', { leadId }), '/crm/appointments', 'appointments are unchanged');
assert.equal(route('appointment_created', { leadId, route: '/crm/appointments?id=1' }), '/crm/appointments?id=1', 'appointment links are unchanged');
assert.equal(route('crm_message', { leadId, conversationId: 'c1' }), '/crm/supra-space?conversationId=c1', 'SupraSpace messages are unchanged');

assert.equal(route('new_lead', { leadId: 'x' }), '/crm/leads', 'a bad lead id is not used');
assert.equal(route('new_lead', { leadId: 'x', route: '/crm' }), '/crm', 'a bad lead id keeps the stored route');
assert.equal(leadRoute.leadNotificationRoute('lead_message', { leadId: ` ${leadId} ` }), leadLink, 'a lead id with spaces is trimmed');
assert.equal(leadRoute.leadNotificationRoute('general', { leadId }), null, 'other types are not changed');

const sw = loadServiceWorkerLeadLinkHelper();
assert.equal(sw.getLeadLinkId(leadLink), leadId, 'push lead link is detected');
assert.equal(sw.getLeadLinkId(`https://www.suprah-app.com${leadLink}`), leadId, 'full push lead link is detected');
assert.equal(sw.getLeadLinkId(noteRoute), leadId, 'push lead link with a note is detected');
assert.equal(sw.getLeadLinkId('/crm/leads'), '', 'Lead Inbox without a lead is not a lead link');
assert.equal(sw.getLeadLinkId('/crm/supra-space?conversationId=abc'), '', 'SupraSpace link is not a lead link');
assert.equal(sw.getLeadLinkId(undefined), '', 'missing link is not a lead link');

console.log('Notification lead route checks passed.');
