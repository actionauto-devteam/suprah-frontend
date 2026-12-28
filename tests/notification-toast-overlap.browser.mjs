import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';

// Open the Notifications panel over a meeting toast and confirm the toast
// stack steps aside instead of covering the panel header and close button.
const require = createRequire(import.meta.url);
const root = fileURLToPath(new URL('../', import.meta.url));
const { chromium } = await import(process.env.PLAYWRIGHT_MODULE
  ? pathToFileURL(path.join(process.env.PLAYWRIGHT_MODULE, 'index.mjs')).href : 'playwright');
const temp = await fs.mkdtemp(path.join(os.tmpdir(), 'notification-toast-overlap-'));
let browser;

try {
  await fs.writeFile(path.join(temp, 'loader.cjs'), `
    const ts = require(${JSON.stringify(require.resolve('typescript'))});
    module.exports = source => ts.transpileModule(source, { compilerOptions: {
      target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext, jsx: ts.JsxEmit.ReactJSX,
    }}).outputText;
  `);
  await fs.writeFile(path.join(temp, 'entry.tsx'), `
    import * as React from 'react';
    import { createRoot } from 'react-dom/client';
    import { toast } from 'sonner';
    import { HeaderDrawer } from ${JSON.stringify(path.join(root, 'src/components/layout/HeaderDrawer.tsx'))};
    import { ToastDeck } from ${JSON.stringify(path.join(root, 'src/components/ui/toast-deck.tsx'))};

    function Harness() {
      const [open, setOpen] = React.useState(false);
      const triggerRef = React.useRef(null);
      return (
        <>
          <button ref={triggerRef} type="button" onClick={() => setOpen(value => !value)}>
            Toggle notifications
          </button>
          <button type="button" onClick={() => toast('Suprah Meet: Parts/Mechanic Daily Huddle', {
            description: 'Your meeting has an open room · MEET-7175',
            duration: 60_000,
            action: { label: 'Join now', onClick: () => {} },
          })}>
            Show meeting toast
          </button>
          <HeaderDrawer id="notification-drawer" title="Notifications" open={open}
            onOpenChange={setOpen} triggerRef={triggerRef}>
            <p>All caught up</p>
          </HeaderDrawer>
          <ToastDeck position="top-right" closeButton />
        </>
      );
    }

    createRoot(document.getElementById('root')).render(<Harness />);
  `);

  await new Promise((resolve, reject) => {
    require('next/dist/compiled/webpack/webpack').webpack({
      mode: 'development',
      devtool: false,
      entry: path.join(temp, 'entry.tsx'),
      output: { path: temp, filename: 'bundle.js' },
      resolve: {
        extensions: ['.tsx', '.ts', '.js'],
        alias: { '@': path.join(root, 'src') },
        modules: [path.join(root, 'node_modules'), 'node_modules'],
      },
      module: { rules: [{ test: /\.tsx?$/, use: path.join(temp, 'loader.cjs') }] },
    }, (error, stats) => error || stats.hasErrors()
      ? reject(error ?? new Error(stats.toString({ all: false, errors: true }))) : resolve());
  });

  const globals = await fs.readFile(path.join(root, 'src/app/globals.css'), 'utf8');
  const hideRule = globals.match(/html\[data-notification-drawer="open"\] \[data-toast-deck\] \{[^}]+\}/)?.[0];
  assert.ok(hideRule, 'globals.css hides the toast stack while the Notifications panel is open');
  const themeRules = [...globals.matchAll(/(?:^|\n)(?::root|\.dark|@theme inline)\s*\{[^}]*\}/g)]
    .map(match => match[0]).join('\n');
  const css = await require('postcss')([require('@tailwindcss/postcss')({ base: root })]).process(`
    @import "tailwindcss" source(none);
    @custom-variant dark (&:is(.dark *));
    @source "${path.join(root, 'src/components/layout/HeaderDrawer.tsx').replaceAll('\\', '/')}";
    @source "${path.join(root, 'src/components/ui/toast-deck.tsx').replaceAll('\\', '/')}";
    @source "${path.join(root, 'src/components/ui/sheet.tsx').replaceAll('\\', '/')}";
    ${themeRules}
    ${hideRule}
    body { background: var(--background); color: var(--foreground); }
  `, { from: path.join(root, 'notification-toast-overlap-test.css') });

  browser = await chromium.launch({
    headless: true,
    executablePath: process.env.PLAYWRIGHT_EXECUTABLE_PATH || '/usr/bin/google-chrome',
  });

  for (const width of [390, 800, 1280]) {
    const page = await browser.newPage({ viewport: { width, height: 800 } });
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.setContent('<meta name="viewport" content="width=device-width,initial-scale=1"><div id="root"></div>');
    await page.addStyleTag({ content: css.css });
    await page.addScriptTag({ path: path.join(temp, 'bundle.js') });
    await page.getByRole('button', { name: 'Show meeting toast' }).click();
    const toast = page.getByText('Your meeting has an open room · MEET-7175');
    await toast.waitFor();
    const toastBox = await page.locator('[data-toast-deck]').boundingBox();
    assert.ok(toastBox, `toast stack is on screen at ${width}px`);

    await page.getByRole('button', { name: 'Toggle notifications' }).click();
    const panel = page.locator('#notification-drawer');
    await panel.waitFor();
    const title = panel.locator('h2:not(.sr-only)');
    await title.waitFor();
    const close = page.getByRole('button', { name: 'Close Notifications' });
    await close.waitFor();

    const deck = page.locator('[data-toast-deck]');
    assert.equal(await deck.count(), 0, `toast stack unmounts while the panel is open at ${width}px`);
    assert.equal(await toast.count(), 0, `meeting toast is not shown over the panel at ${width}px`);

    const closeBox = await close.boundingBox();
    const titleBox = await title.boundingBox();
    assert.ok(closeBox && titleBox, `panel header is measurable at ${width}px`);
    const closeHit = await page.evaluate(({ x, y }) => {
      const node = document.elementFromPoint(x, y);
      return node?.closest('button')?.getAttribute('aria-label') ?? node?.textContent ?? null;
    }, { x: closeBox.x + closeBox.width / 2, y: closeBox.y + closeBox.height / 2 });
    assert.equal(closeHit, 'Close Notifications', `close button is not covered at ${width}px`);
    const titleHit = await page.evaluate(({ x, y }) => {
      const node = document.elementFromPoint(x, y);
      return node?.closest('#notification-drawer') ? 'panel' : node?.textContent ?? null;
    }, { x: titleBox.x + Math.min(12, titleBox.width / 2), y: titleBox.y + titleBox.height / 2 });
    assert.equal(titleHit, 'panel', `panel title is not covered at ${width}px`);
    await close.click();
    await toast.waitFor();
    assert.equal(await deck.count(), 1, `undismissed toast returns after the panel closes at ${width}px`);
    assert.deepEqual(errors, []);
    await page.close();
  }
} finally {
  await browser?.close();
  await fs.rm(temp, { recursive: true, force: true });
}
