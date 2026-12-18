import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";
import { test } from "node:test";
import ts from "typescript";

const sourceUrl = new URL("../src/components/loading/PunchLoader.tsx", import.meta.url);
const source = fs.readFileSync(sourceUrl, "utf8");
const compiled = ts.transpileModule(source, {
  compilerOptions: {
    module: ts.ModuleKind.CommonJS,
    target: ts.ScriptTarget.ES2022,
    jsx: ts.JsxEmit.React,
  },
}).outputText;

function renderLoader(props) {
  const react = {
    createElement: (type, props, ...children) => ({ type, props, children }),
  };
  const context = {
    exports: {},
    React: react,
    require: (name) => {
      if (name === "react") return react;
      throw new Error(`Unexpected import ${name}`);
    },
  };
  vm.runInNewContext(compiled, context);
  return context.exports.PunchLoader(props);
}

function textOf(node) {
  if (node == null || typeof node === "boolean") return "";
  if (typeof node === "string" || typeof node === "number") return String(node);
  if (Array.isArray(node)) return node.map(textOf).join("");
  return textOf(node.children);
}

test("workspace loader keeps variant labels for assistive tech", () => {
  const preparing = renderLoader({});
  const reconnecting = renderLoader({ variant: "reconnecting" });
  assert.equal(preparing.props.role, "status");
  assert.equal(preparing.props["aria-live"], "polite");
  assert.equal(preparing.props["aria-label"], "Preparing your workspace");
  assert.equal(reconnecting.props["aria-label"], "Reconnecting to your workspace");
  assert.equal(renderLoader({ variant: "preparing" }).props["aria-label"], "Preparing your workspace");
});

test("workspace loader shows a 2026 send-off into 2027", () => {
  const tree = renderLoader({});
  const text = textOf(tree);
  assert.match(text, /2026/);
  assert.match(text, /2027/);
  assert.match(text, /Thank you/);
  assert.match(text, /Happy New Year/);
  assert.equal(tree.props["aria-label"].includes("2026"), false);
});

test("workspace loader stays decorative motion with a reduced-motion settle", () => {
  assert.match(source, /prefers-reduced-motion:\s*reduce/);
  assert.match(source, /animation:\s*none !important/);
  assert.doesNotMatch(source, /useEffect|useState|useLayoutEffect|setTimeout|requestAnimationFrame/);
  assert.doesNotMatch(source, /ptl-bob|macaque|orangutan/);
});
