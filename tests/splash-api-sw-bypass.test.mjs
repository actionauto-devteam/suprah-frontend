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
  new Function("exports", "require", "module", outputText)(cjs.exports, () => ({}), cjs);
  return cjs.exports;
}

function readSrc(rel) {
  return fs.readFileSync(fileURLToPath(new URL(`../${rel}`, import.meta.url)), "utf8");
}

test("backend matcher covers production API, socket.io, and local API hosts", () => {
  const { isBackendNetworkRequest } = loadLib("sw-backend-bypass");
  const api = "https://api.suprah-app.com";
  const page = "https://www.suprah-app.com";

  assert.equal(isBackendNetworkRequest(new URL("https://api.suprah-app.com/api/users/me"), api, page), true);
  assert.equal(isBackendNetworkRequest(new URL("https://api.suprah-app.com/api/crm/notifications?limit=50"), api, page), true);
  assert.equal(isBackendNetworkRequest(new URL("https://api.suprah-app.com/api/dashboard/metrics?period=1Y"), api, page), true);
  assert.equal(isBackendNetworkRequest(new URL("https://api.suprah-app.com/socket.io/?EIO=4"), api, page), true);
  assert.equal(isBackendNetworkRequest(new URL("https://www.suprah-app.com/api/users/me"), api, page), true);
  assert.equal(isBackendNetworkRequest(new URL("http://localhost:5000/api/auth/refresh-tokens"), api, page), true);
  assert.equal(isBackendNetworkRequest(new URL("http://127.0.0.1:18642/auth"), api, page), true);

  assert.equal(isBackendNetworkRequest(new URL("https://www.suprah-app.com/"), api, page), false);
  assert.equal(isBackendNetworkRequest(new URL("https://www.suprah-app.com/crm/deal-desk"), api, page), false);
  assert.equal(isBackendNetworkRequest(new URL("https://www.suprah-app.com/_next/static/chunk.js"), api, page), false);
  assert.equal(isBackendNetworkRequest(new URL("https://www.suprah-app.com/_next/static/css/app.css"), api, page), false);
  assert.equal(isBackendNetworkRequest(new URL("https://www.suprah-app.com/icon-192x192.png"), api, page), false);
  assert.equal(isBackendNetworkRequest(new URL("https://www.suprah-app.com/offline"), api, page), false);
  assert.equal(isBackendNetworkRequest(new URL("https://www.suprah-app.com/sw.js"), api, page), false);
  assert.equal(isBackendNetworkRequest(new URL("https://fonts.googleapis.com/css2?family=Geist"), api, page), false);
});

test("bypass does not catch same-origin pages even if the API URL is mis-set to the app origin", () => {
  const { isBackendNetworkRequest } = loadLib("sw-backend-bypass");
  const page = "https://www.suprah-app.com";
  assert.equal(isBackendNetworkRequest(new URL("https://www.suprah-app.com/crm/dashboard"), page, page), false);
  assert.equal(isBackendNetworkRequest(new URL("https://www.suprah-app.com/_next/static/chunk.js"), page, page), false);
  assert.equal(isBackendNetworkRequest(new URL("https://www.suprah-app.com/api/users/me"), page, page), true);
});

test("workspace boot helper holds the loader for auth and org gates", () => {
  const { shouldHoldWorkspaceBoot, WORKSPACE_BOOT_TIMEOUT_MS } = loadLib("workspace-boot");
  assert.equal(WORKSPACE_BOOT_TIMEOUT_MS, 15000);
  assert.equal(shouldHoldWorkspaceBoot({
    hasResolvedOrgAccess: false,
    isCustomer: false,
    isDriver: false,
    organization: { _id: "org" },
    isEmployee: true,
    isSuperAdmin: false,
    isRedirecting: false,
    authIndeterminate: false,
  }), true);
  assert.equal(shouldHoldWorkspaceBoot({
    hasResolvedOrgAccess: true,
    isCustomer: false,
    isDriver: false,
    organization: { _id: "org" },
    isEmployee: true,
    isSuperAdmin: false,
    isRedirecting: false,
    authIndeterminate: false,
  }), false);
  assert.equal(shouldHoldWorkspaceBoot({
    hasResolvedOrgAccess: true,
    isCustomer: false,
    isDriver: false,
    organization: { _id: "org" },
    isEmployee: true,
    isSuperAdmin: false,
    isRedirecting: false,
    authIndeterminate: true,
  }), true);
});

test("dashboard layout dismisses the 2027 loader with a timeout fallback", () => {
  const source = readSrc("src/app/(dashboard)/layout.tsx");
  assert.equal(source.includes("WORKSPACE_BOOT_TIMEOUT_MS"), true);
  assert.equal(source.includes("WorkspaceBootFallback"), true);
  assert.equal(source.includes("bootTimedOut"), true);
  assert.equal(source.includes("shouldHoldWorkspaceBoot"), true);
  assert.equal(source.includes("workspaceBootScreen"), true);
});

test("workspace opens on its own after the fallback if auth and org later resolve", () => {
  const { workspaceBootScreen } = loadLib("workspace-boot");
  assert.equal(workspaceBootScreen(true, false), "loader");
  assert.equal(workspaceBootScreen(true, true), "fallback");
  // Auth/org finished after the fallback appeared. No Retry click is required.
  assert.equal(workspaceBootScreen(false, true), "ready");
  const layout = readSrc("src/app/(dashboard)/layout.tsx");
  assert.match(layout, /bootScreen === "fallback"/);
  assert.match(layout, /bootScreen === "loader"/);
  assert.doesNotMatch(layout, /bootTimedOut\) \{\s*return <WorkspaceBootFallback/);
});

test("service worker does not intercept backend API traffic", () => {
  const source = readSrc("src/sw.ts");
  assert.equal(source.includes("isBackendNetworkRequest"), true);
  assert.equal(source.includes("stopImmediatePropagation"), true);
  assert.equal(source.includes("sameOrigin && pathname.startsWith(\"/api/\")"), false);
  const bypassAt = source.indexOf("isBackendNetworkRequest(url, process.env.NEXT_PUBLIC_API_URL, self.location.origin)");
  const serwistAt = source.indexOf("serwist.addEventListeners()");
  assert.equal(bypassAt > 0 && serwistAt > bypassAt, true);
  // Worker-initiated fetches (push subscribe, notification actions) never
  // enter the fetch event, so the bypass cannot block them.
  assert.equal(source.includes("fetch(`${API_BASE_URL}/api/push/subscribe`"), true);
  assert.equal(source.includes("fetch(`${API_BASE_URL}/api/crm/timeproof/push/subscribe`"), true);
});

test("built sw.js registers the backend bypass before Serwist fetch handling", () => {
  const builtPath = fileURLToPath(new URL("../public/sw.js", import.meta.url));
  if (!fs.existsSync(builtPath)) return;
  const built = fs.readFileSync(builtPath, "utf8");
  const bypassAt = built.indexOf("stopImmediatePropagation");
  const serwistInvokeAt = built.lastIndexOf(".addEventListeners()");
  assert.equal(bypassAt > 0, true);
  assert.equal(serwistInvokeAt > bypassAt, true);
  const bypassListenerAt = built.lastIndexOf('addEventListener("fetch"', bypassAt);
  assert.equal(bypassListenerAt > 0 && bypassListenerAt < serwistInvokeAt, true);
});
