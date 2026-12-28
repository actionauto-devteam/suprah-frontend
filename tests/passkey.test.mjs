import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { fileURLToPath } from "node:url";
import ts from "typescript";

function loadPasskeyLib() {
  const filename = fileURLToPath(new URL("../src/lib/passkey.ts", import.meta.url));
  const source = fs.readFileSync(filename, "utf8");
  const { outputText } = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  });
  const cjs = { exports: {} };
  const requireStub = (specifier) => {
    if (specifier === "@simplewebauthn/browser") {
      return {
        browserSupportsWebAuthn: () => true,
        platformAuthenticatorIsAvailable: async () => true,
        startAuthentication: async () => {
          throw new Error("startAuthentication stub");
        },
        startRegistration: async () => {
          throw new Error("startRegistration stub");
        },
      };
    }
    if (specifier === "@/lib/api-client") {
      return { apiClient: {} };
    }
    if (specifier === "@/lib/auth-session") {
      return {
        extractAccessToken: (payload) => payload?.data?.accessToken || payload?.accessToken || null,
      };
    }
    throw new Error(`Unexpected import ${specifier}`);
  };
  new Function("exports", "require", "module", outputText)(cjs.exports, requireStub, cjs);
  return cjs.exports;
}

const passkey = loadPasskeyLib();

test("passkey login requests options, authenticates, and verifies", async () => {
  const calls = [];
  const api = {
    post: async (url, body) => {
      calls.push({ url, body });
      if (url.endsWith("/login/options")) {
        return { data: { success: true, data: { challengeId: "chal-1", options: { challenge: "abc" } } } };
      }
      return {
        data: {
          success: true,
          data: {
            user: { _id: "u1", email: "jason@example.com", role: "admin" },
            accessToken: "access-1",
            refreshToken: "refresh-1",
          },
        },
      };
    },
  };

  const result = await passkey.loginWithPasskey("jason@example.com", {
    api,
    startAuthentication: async ({ optionsJSON }) => {
      assert.equal(optionsJSON.challenge, "abc");
      return { id: "cred-1", response: { clientDataJSON: "x" } };
    },
  });

  assert.equal(calls[0].url, "/api/auth/passkey/login/options");
  assert.deepEqual(calls[0].body, { email: "jason@example.com" });
  assert.equal(calls[1].url, "/api/auth/passkey/login/verify");
  assert.equal(calls[1].body.challengeId, "chal-1");
  assert.equal(result.accessToken, "access-1");
  assert.equal(result.user.email, "jason@example.com");
});

test("passkey registration requests options, creates a credential, and verifies", async () => {
  const calls = [];
  const api = {
    post: async (url, body) => {
      calls.push({ url, body });
      if (url.endsWith("/register/options")) {
        return { data: { success: true, data: { challengeId: "reg-1", options: { challenge: "xyz" } } } };
      }
      return {
        data: {
          success: true,
          data: { passkey: { credentialId: "cred-9", deviceName: "Mac" } },
        },
      };
    },
  };

  const passkeyRecord = await passkey.registerPasskey("Mac", {
    api,
    startRegistration: async ({ optionsJSON }) => {
      assert.equal(optionsJSON.challenge, "xyz");
      return { id: "cred-9" };
    },
  });

  assert.equal(calls[0].url, "/api/auth/passkey/register/options");
  assert.equal(calls[1].url, "/api/auth/passkey/register/verify");
  assert.equal(calls[1].body.challengeId, "reg-1");
  assert.equal(calls[1].body.deviceName, "Mac");
  assert.equal(passkeyRecord.credentialId, "cred-9");
});

test("user cancellation is treated as a quiet abort", () => {
  assert.equal(passkey.isPasskeyCancellation({ name: "NotAllowedError" }), true);
  assert.equal(passkey.isPasskeyCancellation({ name: "AbortError" }), true);
  assert.equal(passkey.isPasskeyCancellation({ name: "UnknownError", message: "boom" }), false);
});

test("missing backend endpoints degrade without treating them as a login failure", () => {
  assert.equal(passkey.isPasskeyUnsupported({ response: { status: 404 } }), true);
  assert.equal(passkey.isPasskeyUnsupported({ response: { status: 501 } }), true);
  assert.equal(passkey.isPasskeyUnsupported({ response: { status: 401 } }), false);
});
