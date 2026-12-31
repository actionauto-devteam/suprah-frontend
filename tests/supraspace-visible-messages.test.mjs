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
  new Function("exports", "require", "module", outputText)(cjs.exports, () => {
    throw new Error("unexpected import");
  }, cjs);
  return cjs.exports;
}

const { visibleSupraSpaceMessages } = loadLib("supraspace-visible-messages");

const thread = [
  { _id: "1", sender: { _id: "alice" }, content: "hi" },
  { _id: "2", sender: { _id: "bob" }, content: "blocked" },
  { _id: "3", sender: { _id: "alice" }, content: "again" },
];

test("returns the original thread when nobody is blocked", () => {
  const visible = visibleSupraSpaceMessages(thread, new Set());
  assert.equal(visible, thread);
});

test("reuses one empty array when the conversation has no messages yet", () => {
  const first = visibleSupraSpaceMessages(undefined, new Set());
  const second = visibleSupraSpaceMessages(undefined, new Set(["bob"]));
  assert.equal(first, second);
  assert.deepEqual(first, []);
});

test("hides blocked senders using sender._id only", () => {
  const visible = visibleSupraSpaceMessages(thread, new Set(["bob"]));
  assert.deepEqual(visible.map((message) => message._id), ["1", "3"]);
  assert.notEqual(visible, thread);
});

test("keeps a message whose sender id is missing", () => {
  const rows = [{ _id: "sys", sender: {}, content: "joined" }];
  assert.equal(visibleSupraSpaceMessages(rows, new Set(["bob"])).length, 1);
});

test("SupraSpace timeline reads the memoized visible thread", () => {
  const space = fs.readFileSync(fileURLToPath(new URL("../src/app/(chat)/supraspace/page.tsx", import.meta.url)), "utf8");
  assert.match(space, /visibleSupraSpaceMessages\(activeSourceMsgs, blockedIds\)/);
  assert.doesNotMatch(space, /\(msgs\[activeId\] \|\| \[\]\)\.filter\(message => !blockedIds/);
});
