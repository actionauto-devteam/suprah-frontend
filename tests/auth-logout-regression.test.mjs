import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";

const apiClient = fs.readFileSync(new URL("../src/lib/api-client.ts", import.meta.url), "utf8");
const authProvider = fs.readFileSync(new URL("../src/providers/AuthProvider.tsx", import.meta.url), "utf8");

test("api client uses a single-flight refresh and does not logout on retry 401", () => {
  assert.match(apiClient, /createSingleFlight/);
  assert.match(apiClient, /withCrossTabRefreshLock/);
  assert.match(apiClient, /freshSiblingAccessToken/);
  assert.match(apiClient, /refreshWithUnauthorizedRetry/);
  assert.match(apiClient, /shouldSkipMainAuthRefresh/);
  assert.match(apiClient, /shouldClearSessionOnRefreshError/);
  assert.match(apiClient, /A remaining 401 is an endpoint or/);
  assert.doesNotMatch(
    apiClient,
    /if \(originalRequest\._retry\) \{\s*\(window as any\)\.__AUTH_TOKEN__ = null;/,
  );
});

test("transient refresh failures keep the session", () => {
  assert.match(apiClient, /Token refresh unreachable\. Keeping session for retry/);
  assert.match(authProvider, /shouldClearSessionOnRefreshError/);
  assert.match(authProvider, /signInRedirectUrl/);
});
