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
  new Function("exports", "require", "module", "process", outputText)(
    cjs.exports,
    () => ({}),
    cjs,
    { env: { NEXT_PUBLIC_API_URL: "https://api.suprah-app.com" } },
  );
  return cjs.exports;
}

function readSrc(rel) {
  return fs.readFileSync(fileURLToPath(new URL(`../${rel}`, import.meta.url)), "utf8");
}

test("socket base URL uses the API host, never the frontend origin", () => {
  const { resolveSocketBaseUrl } = loadLib("socket-url");
  assert.equal(resolveSocketBaseUrl(), "https://api.suprah-app.com");
});

test("socket clients no longer fall back to an empty same-origin URL", () => {
  const files = [
    "src/lib/feed-notification-store.ts",
    "src/app/(dashboard)/crm/feeds/page.tsx",
    "src/lib/dashboardSocket.ts",
    "src/lib/deal-desk/socket.ts",
  ];
  for (const file of files) {
    const source = readSrc(file);
    assert.equal(source.includes('NEXT_PUBLIC_SOCKET_URL || ""'), false, file);
    assert.equal(source.includes("resolveSocketBaseUrl"), true, file);
  }
});

test("Thunder is not loaded from Google Fonts", () => {
  const css = readSrc("src/app/globals.css");
  assert.equal(css.includes("family=Thunder"), false);
  assert.equal(css.includes("fonts.googleapis.com/css2?family=Thunder"), false);
});

test("noise texture is a local asset", () => {
  assert.equal(fs.existsSync(fileURLToPath(new URL("../public/noise.svg", import.meta.url))), true);
  const verify = readSrc("src/app/verify-email/page.tsx");
  const auth = readSrc("src/components/auth/AuthSplitLayout.tsx");
  assert.equal(verify.includes("/noise.svg"), true);
  assert.equal(auth.includes("/noise.svg"), true);
  assert.equal(verify.includes("grainy-gradients"), false);
  assert.equal(auth.includes("bytehavenai"), false);
});

test("failed avatar URLs are remembered so the browser does not retry", () => {
  const { rememberFailedAvatar, hasFailedAvatar, clearFailedAvatars } = loadLib("avatar-failure");
  clearFailedAvatars();
  const src = "https://api.suprah-app.com/api/crm/avatars/db-abc?v=123";
  assert.equal(hasFailedAvatar(src), false);
  rememberFailedAvatar(src);
  assert.equal(hasFailedAvatar("https://api.suprah-app.com/api/crm/avatars/db-abc?v=999"), true);
});

test("shared AvatarImage drops failed CRM photos instead of retrying", () => {
  const source = readSrc("src/components/ui/avatar.tsx");
  assert.equal(source.includes("rememberFailedAvatar"), true);
  assert.equal(source.includes("hasFailedAvatar"), true);
});

test("service worker navigation is network-first with an offline fallback", () => {
  const source = readSrc("src/sw.ts");
  assert.equal(source.includes("request.mode === \"navigate\""), true);
  assert.equal(source.includes("handlerDidError"), true);
  assert.equal(source.includes("setCatchHandler"), true);
  assert.equal(source.includes('typeof serwist.setCatchHandler === "function"'), true);
  assert.equal(source.includes("offlineNavigationResponse"), true);
});

test("inventory shows a first page before the full dataset", () => {
  const source = readSrc("src/app/(dashboard)/inventory/page.tsx");
  assert.equal(source.includes("fetchVehiclePreview"), true);
  assert.equal(source.includes('all: "true"'), true);
});
