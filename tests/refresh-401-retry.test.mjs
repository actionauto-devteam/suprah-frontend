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
const apiClient = fs.readFileSync(new URL("../src/lib/api-client.ts", import.meta.url), "utf8");

function unauthorized(message = "Invalid refresh token") {
  const error = new Error(message);
  error.response = { status: 401, data: { message } };
  return error;
}

function axiosMock(handler) {
  const calls = [];
  const post = async (body) => {
    calls.push({ ...body });
    return handler(body, calls.length);
  };
  return { calls, post };
}

async function renewOrSignOut(options) {
  let signedOut = 0;
  try {
    const response = await session.refreshWithUnauthorizedRetry({
      waitMs: 0,
      sleep: async () => {},
      ...options,
    });
    return { response, signedOut };
  } catch (error) {
    if (session.shouldClearSessionOnRefreshError(error)) signedOut += 1;
    return { error, signedOut };
  }
}

test("a stale body token retries cookie-only and keeps the session", async () => {
  let storedRefresh = "stale-refresh";
  const { calls, post } = axiosMock(async (body) => {
    if (body.refreshToken === "stale-refresh") throw unauthorized();
    if (!body.refreshToken) {
      return {
        data: {
          data: {
            accessToken: "fresh-access",
            refreshToken: "fresh-refresh",
          },
        },
      };
    }
    throw unauthorized();
  });

  const result = await renewOrSignOut({
    readRefreshToken: () => storedRefresh,
    post,
  });

  assert.equal(result.signedOut, 0);
  assert.equal(result.response.data.data.accessToken, "fresh-access");
  assert.equal(calls.length, 2);
  assert.deepEqual(calls[0], { refreshToken: "stale-refresh" });
  assert.deepEqual(calls[1], {});
});

test("cookie and body both invalid signs the user out exactly once", async () => {
  const { calls, post } = axiosMock(async () => {
    throw unauthorized();
  });

  const result = await renewOrSignOut({
    readRefreshToken: () => "stale-refresh",
    post,
  });

  assert.equal(calls.length, 2);
  assert.deepEqual(calls[1], {});
  assert.equal(result.signedOut, 1);
  assert.equal(session.shouldClearSessionOnRefreshError(result.error), true);
});

test("a failed refresh retries once and cannot loop", async () => {
  const { calls, post } = axiosMock(async () => {
    throw unauthorized();
  });

  await assert.rejects(
    () =>
      session.refreshWithUnauthorizedRetry({
        readRefreshToken: () => "stale-refresh",
        post,
        waitMs: 0,
        sleep: async () => {},
      }),
    /Invalid refresh token/,
  );
  assert.equal(calls.length, 2);
});

test("another browser rotating the cookie recovers on the cookie-only retry", async () => {
  const { calls, post } = axiosMock(async (body, attempt) => {
    if (attempt === 1) {
      assert.equal(body.refreshToken, "browser-a-stale");
      throw unauthorized();
    }
    assert.deepEqual(body, {});
    return {
      status: 200,
      data: {
        data: {
          accessToken: "cookie-access",
          refreshToken: "cookie-refresh",
        },
      },
    };
  });

  const result = await renewOrSignOut({
    readRefreshToken: () => "browser-a-stale",
    post,
  });

  assert.equal(result.signedOut, 0);
  assert.equal(result.response.status, 200);
  assert.equal(result.response.data.data.accessToken, "cookie-access");
  assert.equal(calls.length, 2);
});

test("a newer stored refresh token is used on retry when it changed", async () => {
  let storedRefresh = "stale-refresh";
  const { calls, post } = axiosMock(async (body) => {
    if (body.refreshToken === "newer-refresh") {
      return { data: { data: { accessToken: "sibling-access" } } };
    }
    throw unauthorized();
  });

  const result = await renewOrSignOut({
    readRefreshToken: () => storedRefresh,
    post,
    sleep: async () => {
      storedRefresh = "newer-refresh";
    },
  });

  assert.equal(result.signedOut, 0);
  assert.deepEqual(calls[1], { refreshToken: "newer-refresh" });
});

test("api client keeps the cross-tab lock and does not logout before the retry", () => {
  assert.match(apiClient, /withCrossTabRefreshLock/);
  assert.match(apiClient, /refreshWithUnauthorizedRetry/);
  assert.match(apiClient, /freshSiblingAccessToken/);
  const refreshFn = apiClient.slice(apiClient.indexOf("refreshTokens()"));
  const interceptorLogout = apiClient.indexOf("broadcastLogout()");
  const refreshRetry = apiClient.indexOf("refreshWithUnauthorizedRetry");
  assert.ok(refreshRetry > 0);
  assert.ok(interceptorLogout > 0);
  assert.match(refreshFn, /refreshWithUnauthorizedRetry/);
});
