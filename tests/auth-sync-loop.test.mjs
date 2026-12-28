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
const authProvider = fs.readFileSync(
  new URL("../src/providers/AuthProvider.tsx", import.meta.url),
  "utf8",
);

function createIndexedDbMock() {
  const state = {
    opens: 0,
    closes: 0,
    puts: [],
    deletes: [],
    failOpen: false,
    failTx: false,
  };

  globalThis.indexedDB = {
    open() {
      state.opens += 1;
      const request = {
        result: null,
        onupgradeneeded: null,
        onsuccess: null,
        onerror: null,
      };
      queueMicrotask(() => {
        if (state.failOpen) {
          request.onerror?.();
          return;
        }
        const db = {
          objectStoreNames: { contains: (name) => name === "tokens" },
          createObjectStore() {},
          close() {
            state.closes += 1;
          },
          transaction() {
            if (state.failTx) throw new Error("transaction failed");
            const tx = {
              oncomplete: null,
              onerror: null,
              onabort: null,
              objectStore() {
                return {
                  put(value, key) {
                    state.puts.push({ key, value });
                  },
                  delete(key) {
                    state.deletes.push(key);
                  },
                };
              },
            };
            queueMicrotask(() => tx.oncomplete?.());
            return tx;
          },
        };
        request.result = db;
        request.onsuccess?.();
      });
      return request;
    },
  };

  return state;
}

function installSharedStorage() {
  const store = new Map();
  const writes = [];
  const tabs = [];
  let pumping = false;
  const queue = [];

  function emitFrom(writerId, key, oldValue, newValue) {
    queue.push({ writerId, event: { key, oldValue, newValue } });
    if (pumping) return;
    pumping = true;
    let steps = 0;
    while (queue.length) {
      steps += 1;
      if (steps > 25) {
        pumping = false;
        throw new Error(`storage event loop after ${steps} deliveries`);
      }
      const next = queue.shift();
      for (const tab of tabs) {
        if (tab.id !== next.writerId) tab.onStorage(next.event);
      }
    }
    pumping = false;
  }

  globalThis.window = globalThis;
  globalThis.localStorage = {
    getItem: (key) => (store.has(key) ? store.get(key) : null),
    setItem: (key, value) => {
      const oldValue = store.has(key) ? store.get(key) : null;
      store.set(key, String(value));
      writes.push({ key, value: String(value) });
      emitFrom(globalThis.__ACTIVE_TAB_ID__, key, oldValue, String(value));
    },
    removeItem: (key) => {
      const oldValue = store.has(key) ? store.get(key) : null;
      store.delete(key);
      writes.push({ key, value: null });
      emitFrom(globalThis.__ACTIVE_TAB_ID__, key, oldValue, null);
    },
  };

  function createTab(id) {
    const tab = {
      id,
      token: null,
      signedIn: false,
      onStorage(event) {
        if (event.key !== session.AUTH_SYNC_STORAGE_KEY) return;
        const latest = session.readPersistedAccessToken();
        if (latest === tab.token) return;
        const previous = globalThis.__ACTIVE_TAB_ID__;
        globalThis.__ACTIVE_TAB_ID__ = tab.id;
        session.adoptRemoteAccessToken(latest);
        tab.token = latest;
        tab.signedIn = Boolean(latest);
        globalThis.__ACTIVE_TAB_ID__ = previous;
      },
      setAccessToken(token) {
        const previous = globalThis.__ACTIVE_TAB_ID__;
        globalThis.__ACTIVE_TAB_ID__ = tab.id;
        session.writeWindowAccessToken(token);
        session.syncAccessTokenToIndexedDB(token);
        tab.token = token;
        tab.signedIn = Boolean(token);
        globalThis.__ACTIVE_TAB_ID__ = previous;
      },
    };
    tabs.push(tab);
    return tab;
  }

  return { store, writes, createTab };
}

async function flushIndexedDb() {
  await Promise.resolve();
  await Promise.resolve();
  await Promise.resolve();
}

test("AuthProvider storage handler adopts in memory and does not write back", () => {
  assert.match(authProvider, /adoptRemoteAccessToken\(latest\)/);
  assert.match(authProvider, /if \(latest === accessTokenRef\.current\) return;/);
  assert.doesNotMatch(
    authProvider,
    /if \(event\.key === AUTH_SYNC_STORAGE_KEY\) \{\s*const latest = readPersistedAccessToken\(\);\s*if \(latest\) setAccessToken\(latest\);/,
  );
});

test("persistAccessToken is a no-op when the stored token already matches", () => {
  const { writes } = installSharedStorage();
  createIndexedDbMock();

  session.persistAccessToken("token-a");
  const writesAfterFirst = writes.length;
  const stamp = localStorage.getItem(session.AUTH_SYNC_STORAGE_KEY);
  assert.equal(writesAfterFirst, 2);

  session.persistAccessToken("token-a");
  assert.equal(writes.length, writesAfterFirst);
  assert.equal(localStorage.getItem(session.AUTH_SYNC_STORAGE_KEY), stamp);
  assert.equal(session.readPersistedAccessToken(), "token-a");
});

test("two tabs adopt a renewed token without a write-back loop", async () => {
  const idb = createIndexedDbMock();
  const { writes, createTab } = installSharedStorage();
  const tabA = createTab("A");
  const tabB = createTab("B");

  tabA.setAccessToken("token-1");
  assert.equal(tabB.token, "token-1");

  const writesBeforeRenewal = writes.length;
  tabA.setAccessToken("token-2");
  await flushIndexedDb();

  const renewalWrites = writes.length - writesBeforeRenewal;
  assert.ok(renewalWrites <= 2, `expected bounded writes, got ${renewalWrites}`);
  assert.equal(tabA.token, "token-2");
  assert.equal(tabB.token, "token-2");
  assert.equal(session.readPersistedAccessToken(), "token-2");
  assert.equal(idb.closes, idb.opens);
});

test("sign-out in one tab still signs the other tab out", async () => {
  createIndexedDbMock();
  const { writes, createTab } = installSharedStorage();
  const tabA = createTab("A");
  const tabB = createTab("B");

  tabA.setAccessToken("token-1");
  assert.equal(tabB.token, "token-1");
  assert.equal(tabB.signedIn, true);

  const writesBeforeSignOut = writes.length;
  tabA.setAccessToken(null);
  await flushIndexedDb();

  const signOutWrites = writes.length - writesBeforeSignOut;
  assert.ok(signOutWrites <= 2, `expected bounded sign-out writes, got ${signOutWrites}`);
  assert.equal(tabA.token, null);
  assert.equal(tabB.token, null);
  assert.equal(tabA.signedIn, false);
  assert.equal(tabB.signedIn, false);
  assert.equal(session.readPersistedAccessToken(), null);
});

test("IndexedDB connections close after a successful token sync", async () => {
  const idb = createIndexedDbMock();
  installSharedStorage();

  session.syncAccessTokenToIndexedDB("token-1");
  await flushIndexedDb();
  assert.equal(idb.opens, 1);
  assert.equal(idb.closes, 1);
  assert.deepEqual(idb.puts, [{ key: "accessToken", value: "token-1" }]);

  session.syncAccessTokenToIndexedDB(null);
  await flushIndexedDb();
  assert.equal(idb.opens, 2);
  assert.equal(idb.closes, 2);
  assert.deepEqual(idb.deletes, ["accessToken"]);
});

test("IndexedDB connections close on transaction and open error paths", async () => {
  const idb = createIndexedDbMock();
  installSharedStorage();

  idb.failTx = true;
  session.syncAccessTokenToIndexedDB("token-1");
  await flushIndexedDb();
  assert.equal(idb.opens, 1);
  assert.equal(idb.closes, 1);

  idb.failTx = false;
  idb.failOpen = true;
  session.syncAccessTokenToIndexedDB("token-1");
  await flushIndexedDb();
  assert.equal(idb.opens, 2);
  // A failed open has no result to close; the helper must not throw.
  assert.equal(idb.closes, 1);
});
