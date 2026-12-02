/**
 * Where the time goes once the sheet is no longer the problem.
 *
 * Builds the harness against the working tree without minifying, so function
 * names survive, and records a CPU profile of one page load and one theme
 * switch. Prints self time per function, grouped, largest first.
 *
 *   node benchmarks/styled/profile.mjs [components]
 */
import { createServer } from 'node:http';
import { readFileSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import * as esbuild from 'esbuild';
import { chromium } from 'playwright';
import { transform } from '../../packages/compiler/dist/index.js';

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, '..', '..');
const SIZE = Number(process.argv[2] ?? 2000);

const out = resolve(here, 'dist', 'profile.js');
await esbuild.build({
  entryPoints: [resolve(here, 'harness.tsx')],
  outfile: out,
  bundle: true,
  format: 'esm',
  platform: 'browser',
  target: 'es2022',
  minify: false,
  alias: {
    '@firsthandjs/core': resolve(root, 'packages/core/src/index.ts'),
    '@firsthandjs/dom': resolve(root, 'packages/dom/src/index.ts'),
    '@firsthandjs/dom/internal': resolve(root, 'packages/dom/src/internal.ts'),
    '@firsthandjs/styled': resolve(root, 'packages/styled/src/index.ts'),
  },
  plugins: [
    {
      name: 'firsthand',
      setup(build) {
        build.onLoad({ filter: /harness\.tsx$/ }, (args) => ({
          contents: transform(readFileSync(args.path, 'utf8'), {
            filename: args.path,
            typescript: true,
            packageName: 'firsthand-styled-benchmark',
          }),
          loader: 'tsx',
        }));
      },
    },
  ],
});

const server = createServer((request, response) => {
  if ((request.url ?? '').startsWith('/profile.js')) {
    response.writeHead(200, { 'content-type': 'text/javascript' });
    response.end(readFileSync(out));
    return;
  }
  response.writeHead(200, { 'content-type': 'text/html' });
  response.end(
    '<!doctype html><body><div id="app"></div><script type="module" src="/profile.js"></script>',
  );
});
await new Promise((done) => server.listen(0, '127.0.0.1', done));
const browser = await chromium.launch();
const tab = await browser.newPage();
await tab.goto(`http://127.0.0.1:${server.address().port}/`);
await tab.waitForFunction(() => globalThis.styledHarness !== undefined);

const cdp = await tab.context().newCDPSession(tab);
await cdp.send('Profiler.enable');
await cdp.send('Profiler.setSamplingInterval', { interval: 50 });
await cdp.send('Profiler.start');
const timings = await tab.evaluate((size) => {
  const harness = globalThis.styledHarness;
  const boot = harness.boot(size, 7);
  const theme = harness.theme();
  const again = harness.theme();
  return { ...boot, theme, again };
}, SIZE);
const { profile } = await cdp.send('Profiler.stop');
await browser.close();
server.close();

console.log(JSON.stringify(timings));
const self = new Map();
const byId = new Map(profile.nodes.map((node) => [node.id, node]));
const dt = profile.timeDeltas;
for (let at = 0; at < profile.samples.length; at++) {
  const node = byId.get(profile.samples[at]);
  const frame = node.callFrame;
  const file = frame.url.split('/').pop() || '(native)';
  const key = `${frame.functionName || '(anonymous)'} ${file}:${String(frame.lineNumber + 1)}`;
  self.set(key, (self.get(key) ?? 0) + (dt[at + 1] ?? 0) / 1000);
}
const total = [...self.values()].reduce((a, b) => a + b, 0);
console.log(`total sampled ${total.toFixed(0)} ms`);
for (const [key, ms] of [...self.entries()].sort((a, b) => b[1] - a[1]).slice(0, 30)) {
  console.log(
    `${ms.toFixed(1).padStart(8)} ms  ${((ms / total) * 100).toFixed(1).padStart(5)}%  ${key}`,
  );
}
