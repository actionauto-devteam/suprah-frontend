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

function jwt(payload) {
  const encode = (value) =>
    Buffer.from(JSON.stringify(value)).toString("base64url");
  return `${encode({ alg: "none", typ: "JWT" })}.${encode(payload)}.sig`;
}

test("concurrent refresh callers share one in-flight request", async () => {
  const flight = session.createSingleFlight();
  let calls = 0;
  const refresh = () =>
    flight.run(async () => {
      calls += 1;
      await new Promise((resolve) => setTimeout(resolve, 30));
      return "token-1";
    });

  const results = await Promise.all([refresh(), refresh(), refresh(), refresh()]);
  assert.equal(calls, 1);
  assert.deepEqual(results, ["token-1", "token-1", "token-1", "token-1"]);
});

test("network, timeout, and 5xx refresh failures do not clear the session", () => {
  assert.equal(session.shouldClearSessionOnRefreshError({ code: "ERR_NETWORK", message: "Network Error" }), false);
  assert.equal(session.shouldClearSessionOnRefreshError({ code: "ECONNABORTED", message: "timeout of 15000ms exceeded" }), false);
  assert.equal(session.shouldClearSessionOnRefreshError({ response: { status: 500 } }), false);
  assert.equal(session.shouldClearSessionOnRefreshError({ response: { status: 503 } }), false);
  assert.equal(session.shouldClearSessionOnRefreshError({ response: { status: 429 } }), false);
  assert.equal(session.shouldClearSessionOnRefreshError({ message: "canceled" }), false);
});

test("only a definitive refresh-token rejection clears the session", () => {
  assert.equal(session.shouldClearSessionOnRefreshError({ response: { status: 401 } }), true);
  assert.equal(session.shouldClearSessionOnRefreshError({ response: { status: 403 } }), true);
  assert.equal(
    session.shouldClearSessionOnRefreshError({
      response: { status: 401, data: { message: "Refresh token missing" } },
    }),
    true,
  );
});

test("a 401 after a successful refresh does not force logout", () => {
  assert.equal(session.shouldForceLogoutAfterUnauthorizedRetry({ refreshRejected: false }), false);
  assert.equal(session.shouldForceLogoutAfterUnauthorizedRetry({ refreshRejected: true }), true);
});

test("CRM bearer tokens skip main-app refresh and logout", () => {
  const crmToken = jwt({ type: "crm", exp: Math.floor(Date.now() / 1000) + 3600 });
  const mainToken = jwt({ type: "access", exp: Math.floor(Date.now() / 1000) + 3600 });

  assert.equal(session.isCrmAccessToken(crmToken), true);
  assert.equal(session.isCrmAccessToken(mainToken), false);
  assert.equal(
    session.shouldSkipMainAuthRefresh({
      requestUrl: "/api/crm/me",
      authorizationHeader: `Bearer ${crmToken}`,
    }),
    true,
  );
  assert.equal(
    session.shouldSkipMainAuthRefresh({
      requestUrl: "/api/leads",
      authorizationHeader: `Bearer ${mainToken}`,
    }),
    false,
  );
});

test("Bearer null is treated as a missing token", () => {
  assert.equal(session.readBearerToken("Bearer null"), null);
  assert.equal(session.readBearerToken("Bearer undefined"), null);
  assert.equal(session.readBearerToken("Bearer abc.def.ghi"), "abc.def.ghi");
});

test("a sibling tab's fresh access token is reused instead of rotating again", () => {
  const previous = jwt({ type: "access", exp: Math.floor(Date.now() / 1000) - 10 });
  const sibling = jwt({ type: "access", exp: Math.floor(Date.now() / 1000) + 900 });
  assert.equal(session.freshSiblingAccessToken(previous, sibling), sibling);
  assert.equal(session.freshSiblingAccessToken(sibling, sibling), null);
  assert.equal(session.freshSiblingAccessToken(previous, previous), null);
});

test("two tabs refreshing about 30 minutes in share one lock", async () => {
  const store = new Map();
  const storage = {
    getItem: (key) => (store.has(key) ? store.get(key) : null),
    setItem: (key, value) => store.set(key, String(value)),
    removeItem: (key) => store.delete(key),
  };

  let inFlight = 0;
  let maxInFlight = 0;
  let calls = 0;
  const refresh = () =>
    session.withCrossTabRefreshLock(async () => {
      calls += 1;
      inFlight += 1;
      maxInFlight = Math.max(maxInFlight, inFlight);
      await new Promise((resolve) => setTimeout(resolve, 40));
      inFlight -= 1;
      return `token-${calls}`;
    }, { locks: null, storage });

  const [first, second] = await Promise.all([refresh(), refresh()]);
  assert.equal(maxInFlight, 1);
  assert.equal(calls, 2);
  assert.deepEqual([first, second].sort(), ["token-1", "token-2"]);
});

test("sign-in redirects preserve the original CRM lead URL", () => {
  assert.equal(
    session.signInRedirectUrl("/crm/leads", "?lead=6b25ef0cdf88f6d600507f29"),
    "/sign-in?redirect_url=%2Fcrm%2Fleads%3Flead%3D6b25ef0cdf88f6d600507f29",
  );
  assert.equal(session.signInRedirectUrl("/sign-in", "?redirect_url=%2Fcrm"), "/sign-in");
});
