/**
 * How long a large application's styles take to reach the screen.
 *
 * Builds the generated project in `harness.tsx` twice — once against the
 * `@firsthandjs/styled` of a git ref (`main` by default) and once against the
 * working tree — and measures both in one browser session, interleaved, each
 * repetition on a freshly loaded page, because a full load is the case that
 * hurts.
 *
 * Before anything is timed, both have to make the page look the same: a
 * sample of computed styles is compared, so a faster sheet that drops rules
 * cannot win.
 *
 *   node benchmarks/styled/run.mjs
 *   STYLED_SIZES=500,2000 STYLED_REPEATS=10 STYLED_BASELINE=v0.12.3 node benchmarks/styled/run.mjs
 */
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { resolve, dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { cpus, platform, release } from 'node:os';
import * as esbuild from 'esbuild';
import { chromium } from 'playwright';
import { summarise } from '../statistics.mjs';
import { transform } from '../../packages/compiler/dist/index.js';

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, '..', '..');

/** Component counts. About 1.4 rules each, plus globals and keyframes. */
const SIZES = (process.env.STYLED_SIZES ?? '500,2000,5000').split(',').map(Number);
const REPEATS = Number(process.env.STYLED_REPEATS ?? 12);
const WARMUP = 2;
const LATE = 7;
const BASELINE = process.env.STYLED_BASELINE ?? 'main';
/**
 * Above this many components the baseline is measured once. A sheet that
 * re-parses itself on every insert is quadratic: at five thousand components
 * one of its page loads takes minutes, and a dozen of them would say nothing
 * one does not.
 */
const ONCE_ABOVE = Number(process.env.STYLED_ONCE_ABOVE ?? 1000);
/** The look is compared at this size: big enough to cover every shape. */
const CHECK = 500;
const VARIANTS = ['baseline', 'current'];

const git = (...args) => execFileSync('git', args, { cwd: root }).toString();

// --- the baseline's source, taken from git rather than from a copy ---------

const baselineSrc = resolve(here, 'dist', 'baseline-src');
rmSync(baselineSrc, { recursive: true, force: true });
mkdirSync(baselineSrc, { recursive: true });
for (const path of git('ls-tree', '-r', '--name-only', BASELINE, 'packages/styled/src')
  .split('\n')
  .filter(Boolean)) {
  writeFileSync(
    join(baselineSrc, path.slice('packages/styled/src/'.length)),
    git('show', `${BASELINE}:${path}`),
  );
}

const firsthandCompiler = {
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
};

async function bundle(name, styledSrc) {
  await esbuild.build({
    entryPoints: [resolve(here, 'harness.tsx')],
    outfile: resolve(here, 'dist', `${name}.js`),
    bundle: true,
    format: 'esm',
    platform: 'browser',
    target: 'es2022',
    minify: true,
    legalComments: 'none',
    alias: {
      '@firsthandjs/core': resolve(root, 'packages/core/src/index.ts'),
      '@firsthandjs/dom': resolve(root, 'packages/dom/src/index.ts'),
      '@firsthandjs/dom/internal': resolve(root, 'packages/dom/src/internal.ts'),
      '@firsthandjs/styled': join(styledSrc, 'index.ts'),
    },
    plugins: [firsthandCompiler],
  });
}
await bundle('baseline', baselineSrc);
await bundle('current', resolve(root, 'packages/styled/src'));

// --- a server for two pages ------------------------------------------------

const page = (name) =>
  `<!doctype html><html><head><meta charset="utf-8"></head><body><div id="app"></div>` +
  `<script type="module" src="./dist/${name}.js"></script></body></html>`;
const ISOLATION = {
  'cross-origin-opener-policy': 'same-origin',
  'cross-origin-embedder-policy': 'require-corp',
};
const server = createServer((request, response) => {
  const url = (request.url ?? '/').split('?')[0];
  for (const name of VARIANTS) {
    if (url === `/${name}.html`) {
      response.writeHead(200, { 'content-type': 'text/html; charset=utf-8', ...ISOLATION });
      response.end(page(name));
      return;
    }
    if (url === `/dist/${name}.js`) {
      readFile(resolve(here, 'dist', `${name}.js`))
        .then((body) => {
          response.writeHead(200, {
            'content-type': 'text/javascript; charset=utf-8',
            ...ISOLATION,
          });
          response.end(body);
        })
        .catch(() => response.writeHead(500).end('build missing'));
      return;
    }
  }
  response.writeHead(404).end('not found');
});
await new Promise((done) => server.listen(0, '127.0.0.1', done));
const origin = `http://127.0.0.1:${server.address().port}`;

const browser = await chromium.launch();
const tab = await browser.newPage();
tab.on('pageerror', (error) => {
  console.error('page error:', String(error));
  process.exitCode = 1;
});

async function fresh(variant) {
  await tab.goto(`${origin}/${variant}.html`);
  await tab.waitForFunction(() => globalThis.styledHarness !== undefined);
}

// --- the same page, or no numbers ------------------------------------------

await fresh('baseline');
if (!(await tab.evaluate(() => globalThis.crossOriginIsolated))) {
  console.error('Not cross-origin isolated: the clock would be clamped.');
  process.exit(1);
}
const looks = {};
for (const variant of VARIANTS) {
  await fresh(variant);
  looks[variant] = await tab.evaluate((size) => {
    const harness = globalThis.styledHarness;
    const booted = harness.boot(size, 7);
    const before = harness.fingerprint();
    harness.late(3);
    harness.theme();
    const after = harness.fingerprint();
    return { before, after, rules: booted.rules };
  }, CHECK);
}
if (
  looks.baseline.before !== looks.current.before ||
  looks.baseline.after !== looks.current.after
) {
  console.error('The two sheets do not style the page the same way.');
  const a = looks.baseline.before.split('\n');
  const b = looks.current.before.split('\n');
  const at = a.findIndex((line, i) => line !== b[i]);
  console.error(
    `first difference at sample ${String(at)}:\n  baseline ${a[at]}\n  current  ${b[at]}`,
  );
  process.exit(1);
}
console.log(`Both style the page identically (${String(looks.current.rules)} rules sampled).\n`);

// --- measured ----------------------------------------------------------------

const results = {};
for (const size of SIZES) {
  const samples = Object.fromEntries(
    VARIANTS.map((one) => [
      one,
      { boot: [], define: [], mount: [], style: [], late: [], theme: [], again: [] },
    ]),
  );
  let shape = null;
  for (let repeat = 0; repeat < WARMUP + REPEATS; repeat++) {
    for (const variant of repeat % 2 === 0 ? VARIANTS : [...VARIANTS].reverse()) {
      if (variant === 'baseline' && size > ONCE_ABOVE && repeat !== WARMUP) {
        continue;
      }
      await fresh(variant);
      const reading = await tab.evaluate(
        ({ size, late, seed }) => {
          const harness = globalThis.styledHarness;
          const booted = harness.boot(size, seed);
          const lates = [];
          for (let n = 0; n < 5; n++) {
            lates.push(harness.late(late));
          }
          const themes = [];
          for (let n = 0; n < 4; n++) {
            themes.push(harness.theme());
          }
          const median = (list) => [...list].sort((x, y) => x - y)[Math.floor(list.length / 2)];
          // The first switch makes the rules; the ones after it find them.
          return {
            ...booted,
            late: median(lates),
            theme: themes[0],
            again: median(themes.slice(1)),
          };
        },
        { size, late: LATE, seed: 7 },
      );
      shape ??= { rules: reading.rules, bytes: reading.bytes, elements: reading.elements };
      if (repeat >= WARMUP) {
        for (const key of ['boot', 'define', 'mount', 'style', 'late', 'theme', 'again']) {
          samples[variant][key].push(key === 'boot' ? reading.elapsed : reading[key]);
        }
      }
    }
  }
  results[size] = {
    ...shape,
    variants: Object.fromEntries(
      VARIANTS.map((one) => [
        one,
        Object.fromEntries(
          Object.entries(samples[one]).map(([key, list]) => [key, summarise(list)]),
        ),
      ]),
    ),
  };
  report(size, results[size]);
}

await browser.close();
server.close();

const result = {
  measuredAt: new Date().toISOString(),
  commit: git('rev-parse', 'HEAD').trim(),
  baseline: `${BASELINE} (${git('rev-parse', '--short', BASELINE).trim()})`,
  dirty: git('status', '--porcelain', 'packages/styled').trim() !== '',
  environment: {
    platform: `${platform()} ${release()}`,
    cpu: cpus()[0]?.model ?? 'unknown',
    cores: cpus().length,
    browser: `chromium ${browser.version()}`,
  },
  parameters: {
    sizes: SIZES,
    repeats: REPEATS,
    warmup: WARMUP,
    late: LATE,
    baselineOnceAbove: ONCE_ABOVE,
  },
  results,
};
mkdirSync(resolve(root, 'benchmarks', 'results'), { recursive: true });
writeFileSync(
  resolve(root, 'benchmarks', 'results', 'styled-sheet.json'),
  `${JSON.stringify(result, null, 2)}\n`,
);
console.log('Written to benchmarks/results/styled-sheet.json.');

function report(size, entry) {
  const pad = (text, width) => String(text).padEnd(width);
  const ms = (value) => `${value.toFixed(value < 10 ? 2 : 1)} ms`;
  console.log(
    `${String(size)} components: ${String(entry.rules)} rules, ` +
      `${(entry.bytes / 1024).toFixed(0)} KB of CSS, ${String(entry.elements)} elements`,
  );
  console.log(
    `  ${pad('', 10)}${pad('boot', 13)}${pad('(style)', 13)}${pad(`late ×${String(LATE)}`, 13)}${pad('theme', 13)}theme again`,
  );
  for (const one of VARIANTS) {
    const v = entry.variants[one];
    console.log(
      `  ${pad(one, 10)}${pad(ms(v.boot.median), 13)}${pad(ms(v.style.median), 13)}` +
        `${pad(ms(v.late.median), 13)}${pad(ms(v.theme.median), 13)}${ms(v.again.median)}`,
    );
  }
  const base = entry.variants.baseline;
  const now = entry.variants.current;
  const x = (key) => `${(base[key].median / now[key].median).toFixed(1)}×`;
  console.log(
    `  ${pad('speed-up', 10)}${pad(x('boot'), 13)}${pad(x('style'), 13)}${pad(x('late'), 13)}${pad(x('theme'), 13)}${x('again')}\n`,
  );
}
