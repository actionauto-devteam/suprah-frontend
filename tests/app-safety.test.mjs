import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { fileURLToPath } from "node:url";
import ts from "typescript";

function loadLib(name) {
  const filename = fileURLToPath(new URL(`../src/lib/${name}.ts`, import.meta.url));
  const { outputText } = ts.transpileModule(fs.readFileSync(filename, "utf8"), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  });
  const cjs = { exports: {} };
  const requireLib = (specifier) => {
    if (specifier.startsWith("@/lib/")) return loadLib(specifier.replace(/^@\/lib\//, ""));
    throw new Error(`Unexpected import ${specifier}`);
  };
  new Function("exports", "require", "module", outputText)(cjs.exports, requireLib, cjs);
  return cjs.exports;
}

function readSrc(rel) {
  return fs.readFileSync(fileURLToPath(new URL(`../${rel}`, import.meta.url)), "utf8");
}

const safety = loadLib("app-safety");

test("gated AI URLs match the backend consent contract", () => {
  assert.equal(safety.isGatedAiRequestUrl("/api/supraleo/chat"), true);
  assert.equal(safety.isGatedAiRequestUrl("/api/supraleo/summarize"), true);
  assert.equal(safety.isGatedAiRequestUrl("/api/shop-assistant/chat"), true);
  assert.equal(safety.isGatedAiRequestUrl("/api/leads/abc/ai-draft"), true);
  assert.equal(safety.isGatedAiRequestUrl("/api/leads/abc/ai-summary/regenerate"), true);
  assert.equal(safety.isGatedAiRequestUrl("/api/crm/deal-desk/deals/xyz/analyze"), true);
  assert.equal(safety.isGatedAiRequestUrl("/api/supraspace/conversations"), false);
  assert.equal(safety.isGatedAiRequestUrl("/api/app-safety/ai-consent"), false);
});

test("consent and block errors are recognized from API payloads", () => {
  assert.equal(
    safety.isAiConsentRequiredError({
      response: { status: 403, data: { errorType: "AI_CONSENT_REQUIRED", message: "Allow sharing with AI providers before using this assistant on the mobile app." } },
    }),
    true,
  );
  assert.equal(safety.isUserBlockedError({ response: { data: { errorType: "USER_BLOCKED" } } }), true);
  assert.equal(safety.isAppSafetyUnavailableStatus(404), true);
  assert.equal(safety.isAppSafetyUnavailableStatus(500), false);
});

test("blocked senders are hidden using user and CRM ids", () => {
  const blocked = safety.blockedIdSet([
    {
      id: "b1",
      blockedActorId: "user-2",
      blockedUserId: "user-2",
      blockedCrmUserId: "crm-2",
      label: "Pat",
      createdAt: "2026-12-29T00:00:00.000Z",
    },
  ]);
  const visible = safety.filterBlockedMessages(
    [
      { sender: { _id: "crm-2" }, content: "hidden" },
      { senderId: "user-3", content: "shown" },
    ],
    blocked,
  );
  assert.deepEqual(visible, [{ senderId: "user-3", content: "shown" }]);
});

test("provider names are listed for the consent prompt", () => {
  const names = safety.providerNames(safety.FALLBACK_AI_PROVIDERS);
  for (const name of ["Google Gemini", "OpenAI", "Anthropic", "Grok agent connected by the dealership", "Groq", "AWS Bedrock"]) {
    assert.match(names, new RegExp(name));
  }
});

test("unsaved AI replies get a client- report id", () => {
  assert.equal(safety.isUnsavedAiMessageId("assistant-123"), true);
  assert.equal(safety.isUnsavedAiMessageId(""), true);
  assert.equal(safety.clientReportMessageId("assistant-123"), "client-assistant-123");
  assert.equal(safety.isBackgroundAiRequest("/api/leads/abc/ai-summary", "get"), true);
  assert.equal(safety.isBackgroundAiRequest("/api/supraleo/chat", "post"), false);
});

test("privacy policy names AI providers and mentions reporting and blocking", () => {
  const policy = readSrc("src/app/privacy-policy/page.tsx");
  for (const name of ["Google Gemini", "OpenAI", "Anthropic", "Groq", "AWS Bedrock"]) {
    assert.match(policy, new RegExp(name));
  }
  assert.match(policy, /Grok agent that a/);
  assert.match(policy, /dealership connects/);
  assert.doesNotMatch(policy, /Grok webhook/);
  assert.match(policy, /Organization admins and the Suprah/);
  assert.match(policy, /December 28, 2026/);
});

test("chat surfaces expose report actions and hide controls when the API is missing", () => {
  const actions = readSrc("src/components/app-safety/MessageSafetyActions.tsx");
  assert.match(actions, /if \(!available\) return null/);
  const surfaces = [
    "src/app/(chat)/supraspace/page.tsx",
    "src/components/supraspace/ChatPopupManager.tsx",
    "src/components/dispatch-chat/DispatchChatDialog.tsx",
    "src/components/dispatch-channels/ChannelConversation.tsx",
    "src/components/shipment-chat/ShipmentChatPanel.tsx",
    "src/app/(customer)/customer/support/page.tsx",
    "src/components/CustomersConcernTab.tsx",
    "src/components/webchat/WebChatWidget.tsx",
    "src/app/(dashboard)/crm/supra-leo/page.tsx",
    "src/components/ShopAssistant.tsx",
  ];
  for (const rel of surfaces) {
    assert.match(readSrc(rel), /MessageSafetyActions/);
  }
  assert.doesNotMatch(readSrc("src/app/(dashboard)/crm/supra-leo/page.tsx"), /startsWith\('assistant-'\)/);
  assert.match(readSrc("src/components/app-safety/MessageSafetyActions.tsx"), /clientReportMessageId/);
  const space = readSrc("src/app/(chat)/supraspace/page.tsx");
  assert.match(space, /presentation="host"/);
  assert.match(space, />Report</);
  assert.match(space, />Block</);
  assert.match(space, /label: 'Report'/);
  assert.match(space, /label: 'Block'/);
});

test("native AI calls send the mobile client header and wait for consent", () => {
  const client = readSrc("src/lib/api-client.ts");
  assert.match(client, /X-Suprah-Client/);
  assert.match(client, /AI_CONSENT_REQUIRED/);
  assert.match(readSrc("src/hooks/useSupraLeoChat.ts"), /ensureMobileAiConsent/);
  assert.match(readSrc("src/components/app-safety/AiConsentDialog.tsx"), /Don&apos;t allow/);
  assert.match(readSrc("src/components/app-safety/AiConsentDialog.tsx"), /Allow/);
});
