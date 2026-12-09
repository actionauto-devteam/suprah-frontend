import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import typescript from 'typescript';

const react = {
  createElement(type, props, ...children) {
    return { type, props: { ...props, children: children.length === 1 ? children[0] : children } };
  },
};

function loadChatFormat() {
  const source = fs.readFileSync(new URL('../src/lib/chatFormat.tsx', import.meta.url), 'utf8');
  const compiled = typescript.transpileModule(source, {
    compilerOptions: {
      module: typescript.ModuleKind.CommonJS,
      target: typescript.ScriptTarget.ES2022,
      jsx: typescript.JsxEmit.React,
    },
  }).outputText;
  const loadedModule = { exports: {} };
  vm.runInNewContext(compiled, {
    module: loadedModule,
    exports: loadedModule.exports,
    require: specifier => {
      if (specifier === 'react') return react;
      throw new Error(`Unexpected import ${specifier}`);
    },
  });
  return loadedModule.exports;
}

const { linkifyText } = loadChatFormat();

const anchorsOf = nodes => nodes.filter(node => node && typeof node === 'object' && node.type === 'a');
const visibleText = nodes => nodes.map(node => (typeof node === 'string' ? node : node.props.children)).join('');

function check(label, input, expectedLinks) {
  const nodes = linkifyText(input, 'case');
  const anchors = anchorsOf(nodes);
  assert.equal(visibleText(nodes), input, `${label}: visible text must stay exactly as typed`);
  assert.equal(anchors.length, expectedLinks.length, `${label}: link count`);
  anchors.forEach((anchor, index) => {
    const [href, shown] = expectedLinks[index];
    assert.equal(anchor.props.href, href, `${label}: href ${index}`);
    assert.equal(anchor.props.children, shown, `${label}: visible link text ${index}`);
    assert.match(anchor.props.href, /^https?:\/\//i, `${label}: href must be http(s)`);
    assert.equal(anchor.props.target, '_blank', `${label}: opens in a new tab`);
    assert.equal(anchor.props.rel, 'noopener noreferrer', `${label}: rel`);
  });
  const result = anchors.map(anchor => `${anchor.props.href} (shows "${anchor.props.children}")`);
  console.log(`ok  ${label}: ${JSON.stringify(input)} -> ${result.length ? result.join(', ') : 'no link'}`);
  return nodes;
}

check('plain https link', 'See https://example.com/cars/123 today', [
  ['https://example.com/cars/123', 'https://example.com/cars/123'],
]);
check('plain http link', 'http://example.com/a', [['http://example.com/a', 'http://example.com/a']]);
check('link followed by period', 'Here it is https://example.com/a.', [['https://example.com/a', 'https://example.com/a']]);
check('link followed by comma', 'Look at https://example.com/a, then call me', [['https://example.com/a', 'https://example.com/a']]);
check('link inside parentheses', '(see https://example.com/a)', [['https://example.com/a', 'https://example.com/a']]);
check('link in angle brackets', 'Carfax <https://x.com/a>', [['https://x.com/a', 'https://x.com/a']]);
check('angle brackets with no space', 'Carfax<https://x.com/a>thanks', [['https://x.com/a', 'https://x.com/a']]);
check('link ending with brace or star', '{https://x.com/a} *https://x.com/b*', [
  ['https://x.com/a', 'https://x.com/a'],
  ['https://x.com/b', 'https://x.com/b'],
]);
check('link with query string', 'https://example.com/v?id=5&color=red#top!', [
  ['https://example.com/v?id=5&color=red#top', 'https://example.com/v?id=5&color=red#top'],
]);
check('www link', 'www.example.com/inv', [['https://www.example.com/inv', 'www.example.com/inv']]);
check('www link in a sentence', 'Our lot: www.example.com/inv.', [['https://www.example.com/inv', 'www.example.com/inv']]);
check('www link upper case', 'Visit WWW.Example.com today', [['https://WWW.Example.com', 'WWW.Example.com']]);
check('www link in angle brackets', 'site <www.example.com/a>', [['https://www.example.com/a', 'www.example.com/a']]);
check('https link that has www', 'https://www.example.com/a', [['https://www.example.com/a', 'https://www.example.com/a']]);
check('javascript text is not a link', 'javascript:alert(1)', []);
check('data text is not a link', 'data:text/html,<b>hi</b>', []);
check('bare domain is not a link', 'Go to example.com for details', []);
check('plain email is not a link', 'Email bob@example.com', []);
check('phone number is not a link', 'Call 801-555-0100', []);
check('www after a dot is not a link', 'a.www.example.com', []);
check('www inside a path is not a link', 'example.com/www.other.com', []);
check('www with nothing after it is not a link', 'www. and www.', []);
check('two links', 'First https://one.example.com/x and then www.two.example.com/y.', [
  ['https://one.example.com/x', 'https://one.example.com/x'],
  ['https://www.two.example.com/y', 'www.two.example.com/y'],
]);
check('email with www host stays plain text', 'email me at bob@www.example.com', []);
check('multi line text', 'Line one\nwww.example.com\nhttps://example.com/b', [
  ['https://www.example.com', 'www.example.com'],
  ['https://example.com/b', 'https://example.com/b'],
]);

assert.equal(linkifyText('').length, 0, 'empty text returns no nodes');
console.log('ok  empty string: "" -> [] (callers show their own fallback text)');

const twoLinks = linkifyText('https://a.example.com/1 https://b.example.com/2', 'msg-42-text');
const keys = anchorsOf(twoLinks).map(anchor => anchor.props.key);
assert.deepEqual([...keys], ['msg-42-text-0', 'msg-42-text-1'], 'each link gets a unique key with the given prefix');
console.log('ok  keys use the given prefix:', keys.join(', '));

const noLink = linkifyText('Just a normal message', 'p');
assert.equal(noLink.length, 1);
assert.equal(noLink[0], 'Just a normal message');
console.log('ok  text with no link comes back as the same single string');

console.log('Lead message link checks passed.');
