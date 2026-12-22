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

function jwt(payload) {
  const encode = (value) => Buffer.from(JSON.stringify(value)).toString("base64url");
  return `${encode({ alg: "none", typ: "JWT" })}.${encode(payload)}.sig`;
}

function installDom() {
  const store = new Map();
  const listeners = new Map();
  globalThis.window = globalThis;
  globalThis.localStorage = {
    getItem: (key) => (store.has(key) ? store.get(key) : null),
    setItem: (key, value) => store.set(key, String(value)),
    removeItem: (key) => store.delete(key),
  };
  globalThis.CustomEvent = class CustomEvent {
    constructor(type, init) {
      this.type = type;
      this.detail = init?.detail;
    }
  };
  globalThis.window.addEventListener = (type, handler) => {
    const list = listeners.get(type) || [];
    list.push(handler);
    listeners.set(type, list);
  };
  globalThis.window.dispatchEvent = (event) => {
    for (const handler of listeners.get(event.type) || []) handler(event);
    return true;
  };
  globalThis.window.location = { pathname: "/crm/leads", search: "", assign() {} };
  return store;
}

const crmToken = loadLib("crm-token");

test("fresh CRM tokens are not near expiry", () => {
  const token = jwt({ type: "crm", exp: Math.floor(Date.now() / 1000) + 10 * 3600 });
  assert.equal(crmToken.isCrmTokenNearExpiry(token), false);
  assert.equal(crmToken.isUsableCrmToken(token), true);
});

test("CRM tokens inside the two-hour window are near expiry", () => {
  const token = jwt({ type: "crm", exp: Math.floor(Date.now() / 1000) + 30 * 60 });
  assert.equal(crmToken.isCrmTokenNearExpiry(token), true);
});

test("adopting a renewed token notifies holders and writes localStorage", () => {
  installDom();
  crmToken.resetCrmTokenStateForTests();
  const first = jwt({ type: "crm", exp: Math.floor(Date.now() / 1000) + 3600, jti: "one" });
  const second = jwt({ type: "crm", exp: Math.floor(Date.now() / 1000) + 7200, jti: "two" });
  const seen = [];
  const unsubscribe = crmToken.subscribeCrmToken((token) => seen.push(token));

  crmToken.writeCrmToken(first);
  crmToken.writeCrmToken(second);
  unsubscribe();

  assert.deepEqual(seen, [first, second]);
  assert.equal(crmToken.readStoredCrmToken(), second);
  assert.equal(globalThis.localStorage.getItem("crm_token"), second);
});

test("refresh is skipped when the stored token is not near expiry", async () => {
  installDom();
  crmToken.resetCrmTokenStateForTests();
  const token = jwt({ type: "crm", exp: Math.floor(Date.now() / 1000) + 10 * 3600 });
  crmToken.writeCrmToken(token);

  let calls = 0;
  globalThis.fetch = async () => {
    calls += 1;
    throw new Error("refresh should not run");
  };

  const result = await crmToken.refreshCrmTokenIfNeeded();
  assert.equal(result, token);
  assert.equal(calls, 0);
});

test("near-expiry refresh stores the rotated token once", async () => {
  installDom();
  crmToken.resetCrmTokenStateForTests();
  const current = jwt({ type: "crm", exp: Math.floor(Date.now() / 1000) + 20 * 60, sid: "abc" });
  const renewed = jwt({ type: "crm", exp: Math.floor(Date.now() / 1000) + 12 * 3600, sid: "abc" });
  crmToken.writeCrmToken(current);

  let calls = 0;
  globalThis.fetch = async (url) => {
    calls += 1;
    assert.match(String(url), /\/api\/crm\/token-refresh$/);
    return {
      ok: true,
      status: 200,
      json: async () => ({ data: { token: renewed } }),
    };
  };

  const [first, second] = await Promise.all([
    crmToken.refreshCrmTokenIfNeeded(),
    crmToken.refreshCrmTokenIfNeeded(),
  ]);
  assert.equal(first, renewed);
  assert.equal(second, renewed);
  assert.equal(calls, 1);
  assert.equal(crmToken.readStoredCrmToken(), renewed);
});

test("401 recovery prefers a newer stored token over a session-token exchange", async () => {
  installDom();
  crmToken.resetCrmTokenStateForTests();
  const failed = jwt({ type: "crm", exp: Math.floor(Date.now() / 1000) + 3600, jti: "old" });
  const latest = jwt({ type: "crm", exp: Math.floor(Date.now() / 1000) + 3600, jti: "new" });
  crmToken.writeCrmToken(latest);

  let calls = 0;
  globalThis.fetch = async () => {
    calls += 1;
    throw new Error("session-token should not run");
  };

  const recovered = await crmToken.recoverCrmToken(failed);
  assert.equal(recovered, latest);
  assert.equal(calls, 0);
});
