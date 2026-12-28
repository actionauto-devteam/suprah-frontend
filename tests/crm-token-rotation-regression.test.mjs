import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";

const dashboardLayout = fs.readFileSync(new URL("../src/app/(dashboard)/layout.tsx", import.meta.url), "utf8");
const chatLayout = fs.readFileSync(new URL("../src/app/(chat)/layout.tsx", import.meta.url), "utf8");
const apiClient = fs.readFileSync(new URL("../src/lib/api-client.ts", import.meta.url), "utf8");
const dealDeskHttp = fs.readFileSync(new URL("../src/lib/deal-desk/http.ts", import.meta.url), "utf8");
const supraSpace = fs.readFileSync(new URL("../src/app/(chat)/supraspace/page.tsx", import.meta.url), "utf8");
const useCrmToken = fs.readFileSync(new URL("../src/hooks/useCrmToken.ts", import.meta.url), "utf8");
const crmToken = fs.readFileSync(new URL("../src/lib/crm-token.ts", import.meta.url), "utf8");

test("dashboard CRM renewal no longer fires on every page load", () => {
  assert.match(dashboardLayout, /startCrmTokenRefreshLoop/);
  assert.doesNotMatch(dashboardLayout, /void refresh\(\)/);
  assert.match(crmToken, /isCrmTokenNearExpiry/);
  assert.match(chatLayout, /startCrmTokenRefreshLoop/);
});

test("renewed CRM tokens propagate through the shared store", () => {
  assert.match(useCrmToken, /subscribeCrmToken/);
  assert.match(crmToken, /BroadcastChannel/);
  assert.match(crmToken, /CRM_TOKEN_SYNC_KEY/);
});

test("CRM 401s recover once and retry instead of failing closed", () => {
  assert.match(apiClient, /recoverCrmToken/);
  assert.match(apiClient, /_crmRetry/);
  assert.match(dealDeskHttp, /recoverCrmToken/);
  assert.match(dealDeskHttp, /retried/);
});

test("SupraSpace does not spin forever without a CRM token", () => {
  assert.match(supraSpace, /setInitFailed\(true\)/);
  assert.match(supraSpace, /Could not restore your Space session/);
  assert.match(supraSpace, /recoverCrmToken/);
  assert.doesNotMatch(
    supraSpace,
    /if \(!sharedCrmToken\) return;/,
  );
});
