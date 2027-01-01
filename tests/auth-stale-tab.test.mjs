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

const session = loadLib("auth-session");
const retry = loadLib("notification-auth-retry");
const authProvider = fs.readFileSync(
  new URL("../src/providers/AuthProvider.tsx", import.meta.url),
  "utf8",
);
const apiClient = fs.readFileSync(
  new URL("../src/lib/api-client.ts", import.meta.url),
  "utf8",
);
const notifications = fs.readFileSync(
  new URL("../src/context/NotificationContext.tsx", import.meta.url),
  "utf8",
);

function installStorage() {
  const store = new Map();
  globalThis.window = globalThis;
  globalThis.localStorage = {
    getItem: (key) => (store.has(key) ? store.get(key) : null),
    setItem: (key, value) => store.set(key, String(value)),
    removeItem: (key) => store.delete(key),
  };
  return store;
}

function jwt(payload) {
  const encode = (value) => Buffer.from(JSON.stringify(value)).toString("base64url");
  return `${encode({ alg: "none", typ: "JWT" })}.${encode(payload)}.sig`;
}

test("a stale tab adopts a newer shared session instead of treating refresh failure as logout", () => {
  installStorage();
  const stale = jwt({ type: "access", exp: Math.floor(Date.now() / 1000) + 60 });
  const newer = jwt({ type: "access", exp: Math.floor(Date.now() / 1000) + 900 });

  session.writeWindowAccessToken(stale);
  session.persistRefreshToken("refresh-old");
  const snapshot = session.captureSessionSnapshot(stale);

  session.persistAuthenticatedSession(newer, "refresh-new");

  assert.equal(session.sharedStorageHasNewerSession(snapshot), true);
  assert.equal(session.newerSharedAccessToken(snapshot), newer);
  assert.equal(session.readPersistedAccessToken(), newer);
  assert.equal(session.readPersistedRefreshToken(), "refresh-new");
});

test("a failed refresh does not clear tokens when shared storage moved on", () => {
  installStorage();
  const stale = jwt({ type: "access", exp: Math.floor(Date.now() / 1000) - 10 });
  const newer = jwt({ type: "access", exp: Math.floor(Date.now() / 1000) + 900 });

  session.writeWindowAccessToken(stale);
  session.persistRefreshToken("refresh-old");
  const snapshot = session.captureSessionSnapshot(stale);
  const startedGeneration = session.readSessionGeneration();

  session.persistAuthenticatedSession(newer, "refresh-new");

  const refreshError = { response: { status: 401, data: { message: "Invalid refresh token" } } };
  assert.equal(session.shouldClearSessionOnRefreshError(refreshError), true);

  const adopted = session.newerSharedAccessToken(snapshot);
  assert.equal(adopted, newer);

  const applied = session.persistRefreshResultIfCurrent({
    startedGeneration,
    accessToken: "stale-refresh-access",
    refreshToken: "stale-refresh-refresh",
  });
  assert.equal(applied.stale, true);
  assert.equal(session.readPersistedAccessToken(), newer);
  assert.equal(session.readPersistedRefreshToken(), "refresh-new");
});

test("a refresh that started under an older generation never overwrites or clears newer tokens", () => {
  installStorage();
  session.persistAuthenticatedSession("login-1", "refresh-1");
  const startedGeneration = session.readSessionGeneration();

  session.persistAuthenticatedSession("login-2", "refresh-2");
  assert.equal(session.readSessionGeneration(), startedGeneration + 1);

  const applied = session.persistRefreshResultIfCurrent({
    startedGeneration,
    accessToken: "refresh-from-login-1",
    refreshToken: "refresh-rotated-from-login-1",
  });

  assert.equal(applied.stale, true);
  assert.equal(applied.accessToken, "login-2");
  assert.equal(applied.refreshToken, "refresh-2");
  assert.equal(session.readPersistedAccessToken(), "login-2");
  assert.equal(session.readPersistedRefreshToken(), "refresh-2");
  assert.equal(session.isSessionGenerationCurrent(startedGeneration), false);
});

test("logout bumps generation so an in-flight refresh cannot restore the old session", () => {
  installStorage();
  session.persistAuthenticatedSession("login-1", "refresh-1");
  const startedGeneration = session.readSessionGeneration();

  session.clearPersistedSession();
  assert.equal(session.readPersistedAccessToken(), null);
  assert.ok(session.readSessionGeneration() > startedGeneration);

  const applied = session.persistRefreshResultIfCurrent({
    startedGeneration,
    accessToken: "restored-access",
    refreshToken: "restored-refresh",
  });
  assert.equal(applied.stale, true);
  assert.equal(session.readPersistedAccessToken(), null);
  assert.equal(session.readPersistedRefreshToken(), null);
});

test("generation stays put across a same-session refresh write", () => {
  installStorage();
  session.persistAuthenticatedSession("login-1", "refresh-1");
  const startedGeneration = session.readSessionGeneration();

  const applied = session.persistRefreshResultIfCurrent({
    startedGeneration,
    accessToken: "login-1-rotated",
    refreshToken: "refresh-1-rotated",
  });
  assert.equal(applied.stale, false);
  assert.equal(session.readSessionGeneration(), startedGeneration);
  assert.equal(session.readPersistedRefreshToken(), "refresh-1-rotated");
});

test("AuthProvider, api-client, and notifications keep the stale-tab guards", () => {
  assert.match(authProvider, /newerSharedAccessToken/);
  assert.match(authProvider, /adoptNewerSharedSession/);
  assert.match(authProvider, /withCrossTabRefreshLock/);
  assert.match(authProvider, /persistAuthenticatedSession/);
  assert.match(authProvider, /shouldSkipSignedOutSignInRefresh/);
  assert.match(authProvider, /_skipAuthRefresh: true/);
  assert.match(apiClient, /persistRefreshResultIfCurrent/);
  assert.match(apiClient, /newerSharedAccessToken\(sessionAtFailure\)/);
  assert.match(apiClient, /readSessionGeneration\(\)/);
  assert.match(notifications, /fetchWithLatestStoredTokenRetry/);
  assert.doesNotMatch(notifications, /signOut\(/);
});

test("notification 401 retries once with the latest stored token and does not sign out", async () => {
  const calls = [];
  const response = await retry.fetchWithLatestStoredTokenRetry({
    initialToken: "stale-access",
    readLatestToken: () => "fresh-access",
    fetchOnce: async (token) => {
      calls.push(token);
      if (token === "stale-access") return { status: 401 };
      return { status: 200, ok: true };
    },
  });

  assert.deepEqual(calls, ["stale-access", "fresh-access"]);
  assert.equal(response.status, 200);
});
