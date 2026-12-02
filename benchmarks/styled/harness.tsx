/**
 * A large application's styles, generated: what `@firsthandjs/styled` does
 * when a page loads with hundreds to thousands of rules.
 *
 * Every component is written the way an application writes one — a tagged
 * template with nesting, media queries, pseudo-elements, theme reads and
 * variant blocks — but generated from a seed, so a project of any size is one
 * number away and every implementation gets exactly the same CSS.
 *
 * Three moments are timed, each up to the point where the browser has styled
 * and laid out the page, because that is what a user waits for:
 *
 * - `boot`: declaring every component and mounting the whole page;
 * - `late`: a few components seen for the first time, long after the load —
 *   opening a dialog that nothing rendered before;
 * - `theme`: switching a theme that variant blocks read, which produces a new
 *   rule for every distinct combination at once.
 */
import { createRoot } from '@firsthandjs/core';
import { component, provide, signal, type Component } from '@firsthandjs/dom';
import { createComponent, insert } from '@firsthandjs/dom/internal';
import { createGlobalStyle, css, keyframes, styled, ThemeContext } from '@firsthandjs/styled';

type Props = { $variant?: string; $size?: string; children?: unknown };
type Made = { C: Component<Props>; uses: Props[] };

/** mulberry32: small, seeded, and the same in every browser. */
function random(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** A tagged-template call from plain arrays: what the compiler would emit. */
function template(parts: string[]): TemplateStringsArray {
  return Object.assign([...parts], { raw: [...parts] }) as unknown as TemplateStringsArray;
}

const TAGS = ['div', 'section', 'button', 'span', 'li', 'article', 'header', 'label'] as const;

function define(index: number, next: () => number): Made {
  const pick = (n: number): number => Math.floor(next() * n);
  const hex = (): string => pick(0xffffff).toString(16).padStart(6, '0');
  const px = (low: number, span: number): string => `${String(low + pick(span))}px`;
  const tag = TAGS[index % TAGS.length] as (typeof TAGS)[number];
  const tier = index % 10;
  const factory = styled[tag] as unknown as (
    strings: TemplateStringsArray,
    ...values: unknown[]
  ) => Component<Props>;

  if (tier < 4) {
    // A plain block: a handful of declarations, one rule, no interpolations.
    const C = factory(
      template([
        `display: block; padding: ${px(2, 12)} ${px(4, 16)}; margin: 0 0 ${px(0, 8)};
         color: #${hex()}; font-size: ${px(11, 6)}; line-height: 1.${String(pick(9))};
         border-bottom: 1px solid #${hex()};`,
      ]),
    );
    return { C, uses: [{}] };
  }

  if (tier < 8) {
    // A component: theme values, states, a breakpoint and a child selector.
    // Value slots become custom properties, so this is still one rule.
    const C = factory(
      template([
        `display: flex; align-items: center; gap: ${px(2, 10)};
         padding: ${px(4, 8)} ${px(6, 14)}; border-radius: ${px(2, 10)};
         color: `,
        `; background: `,
        `; border: 1px solid `,
        `;
         font: 500 ${px(12, 4)}/1.4 system-ui, sans-serif; letter-spacing: 0.0${String(pick(5))}em;
         transition: background-color 120ms ease, box-shadow 120ms ease;
         &:hover { background: #${hex()}; box-shadow: 0 1px 3px rgba(0, 0, 0, 0.${String(1 + pick(3))}); }
         &:focus-visible { outline: 2px solid #${hex()}; outline-offset: 2px; }
         & > span + span { margin-left: ${px(2, 8)}; opacity: 0.8; }
         @media (max-width: ${String(480 + pick(6) * 120)}px) {
           padding: ${px(2, 4)} ${px(4, 6)};
           & > span:last-child { display: none; }
         }`,
      ]),
      (p: { theme: Record<string, string> }) => p.theme['text'],
      (p: { theme: Record<string, string> }) => p.theme['surface'],
      (p: { theme: Record<string, string> }) => p.theme['line'],
    );
    return { C, uses: [{}, {}] };
  }

  // A design-system primitive: variants and sizes as blocks, plus a block that
  // reads the theme. A rule per distinct combination, as in styled-components.
  // Chosen once: an interpolation that drew a new colour on every run would
  // make a new rule on every run, which is a bug in the application, not load.
  const [accent, hover, dashed, outline] = [hex(), hex(), hex(), hex()];
  const C = factory(
    template([
      `position: relative; display: inline-flex; align-items: center; justify-content: center;
       min-height: ${px(24, 16)}; border-radius: ${px(3, 8)}; cursor: pointer; user-select: none;
       font: 600 ${px(12, 4)}/1 system-ui, sans-serif; color: #${hex()};
       background: linear-gradient(180deg, #${hex()} 0%, #${hex()} 100%);
       box-shadow: 0 1px 2px rgba(0, 0, 0, 0.12), 0 ${px(2, 6)} ${px(8, 12)} rgba(0, 0, 0, 0.08);
       transition: transform 120ms ease, background-color 120ms ease, box-shadow 160ms ease;
       &::before { content: ''; position: absolute; inset: 0; border-radius: inherit;
         background: radial-gradient(circle at 30% 20%, rgba(255, 255, 255, 0.${String(1 + pick(4))}), transparent 60%);
         pointer-events: none; }
       &:hover { transform: translateY(-1px); box-shadow: 0 2px 4px rgba(0, 0, 0, 0.16), 0 8px 20px rgba(0, 0, 0, 0.1); }
       &:active { transform: translateY(0); }
       &[aria-disabled='true'] { opacity: 0.5; pointer-events: none; filter: grayscale(0.4); }
       & > svg, & > span:first-child { width: 1em; height: 1em; flex: none; margin-right: 0.4em; }
       @media (prefers-reduced-motion: reduce) { transition: none; &:hover { transform: none; } }
       @media (max-width: ${String(400 + pick(5) * 160)}px) { min-height: ${px(20, 8)}; }
       `,
      `
       `,
      `
       `,
      ``,
    ]),
    (p: Props) =>
      p.$variant === 'primary'
        ? css`
            background: #${accent};
            color: #fff;
            &:hover {
              background: #${hover};
            }
          `
        : p.$variant === 'ghost'
          ? css`
              background: transparent;
              box-shadow: none;
              border: 1px dashed #${dashed};
            `
          : css`
              border: 1px solid #${outline};
            `,
    (p: Props) =>
      p.$size === 'lg'
        ? css`
            font-size: 18px;
            padding: 10px 20px;
          `
        : css`
            font-size: 13px;
            padding: 4px 10px;
          `,
    (p: Props & { theme: Record<string, unknown> }) =>
      p.theme['dense'] === true
        ? css`
            gap: 2px;
            padding-block: 2px;
            @media (min-width: 1200px) {
              gap: 4px;
            }
          `
        : css`
            gap: 8px;
            padding-block: 6px;
            @media (min-width: 1200px) {
              gap: 12px;
            }
          `,
  );
  const variants = ['primary', 'ghost', 'outline'];
  const sizes = ['sm', 'lg'];
  const uses = Array.from({ length: 3 }, () => ({
    $variant: variants[pick(3)] as string,
    $size: sizes[pick(2)] as string,
  }));
  return { C, uses };
}

/** Global styles and animations, as a large application has a few dozen of. */
function globals(count: number, next: () => number): Component<Record<string, never>>[] {
  const made: Component<Record<string, never>>[] = [];
  for (let at = 0; at < count; at++) {
    const spin = keyframes(
      template([
        `from { transform: rotate(0deg) scale(1); opacity: 0.${String(5 + Math.floor(next() * 4))}; }
         50% { transform: rotate(180deg) scale(1.0${String(Math.floor(next() * 9))}); }
         to { transform: rotate(360deg) scale(1); opacity: 1; }`,
      ]) as never,
    );
    const scope = `g${String(at)}`;
    made.push(
      createGlobalStyle(
        template([
          `.${scope} a { color: `,
          `; text-decoration: underline; text-underline-offset: 2px; }
           .${scope} a:hover { text-decoration-thickness: 2px; }
           .${scope} p + p { margin-top: 0.75em; }
           .${scope} code { font-family: ui-monospace, monospace; background: `,
          `; padding: 0 3px; border-radius: 3px; }
           .${scope} .spinner { animation: ${spin} 900ms linear infinite; }`,
        ]),
        (p: { theme: Record<string, string> }) => p.theme['accent'],
        (p: { theme: Record<string, string> }) => p.theme['surface'],
      ),
    );
  }
  return made;
}

const light = {
  text: '#1d1d1f',
  surface: '#ffffff',
  line: '#d2d2d7',
  accent: '#0a6cff',
  dense: false,
};
const dense = { ...light, dense: true };

const theme = signal<Record<string, unknown>>(light);
let disposer: (() => void) | null = null;
let host: HTMLElement | null = null;
let lateSeed = 1_000_000;

/** Renders components into the page's host, inside the theme. */
function render(
  target: HTMLElement,
  made: Made[],
  global: Component<Record<string, never>>[],
): void {
  const App = component(() => {
    provide(ThemeContext, theme);
    return (
      <main>
        {global.map((G) => (
          <G />
        ))}
        {made.map(({ C, uses }) =>
          uses.map((use) => (
            <C {...use}>
              <span>a</span>
              <span>b</span>
            </C>
          )),
        )}
      </main>
    );
  });
  createRoot((dispose) => {
    const previous = disposer;
    disposer = () => {
      previous?.();
      dispose();
    };
    const view = createComponent(App as never, {});
    if (typeof view === 'function') {
      insert(target, view);
    } else {
      target.append(view as Node);
    }
  });
}

/** Forces the style recalculation and layout a user would wait for. */
function settle(): void {
  void document.body.offsetHeight;
}

/** What the sheet holds, whichever way the rules got there. */
function sheetSize(): { rules: number; bytes: number } {
  let rules = 0;
  let bytes = 0;
  for (const element of document.querySelectorAll('style')) {
    const list = element.sheet?.cssRules;
    if (list === undefined) {
      continue;
    }
    rules += list.length;
    for (const rule of list) {
      bytes += rule.cssText.length;
    }
  }
  return { rules, bytes };
}

/**
 * A fingerprint of what the page looks like: computed styles of a sample of
 * elements. Two implementations that differ here are not the same library.
 */
function fingerprint(): string {
  const all = document.querySelectorAll('main > *');
  const step = Math.max(1, Math.floor(all.length / 60));
  const out: string[] = [];
  for (let at = 0; at < all.length; at += step) {
    const style = getComputedStyle(all[at] as Element);
    out.push(
      [
        style.color,
        style.backgroundColor,
        style.backgroundImage.slice(0, 40),
        style.paddingTop,
        style.paddingLeft,
        style.gap,
        style.fontSize,
        style.borderTopWidth,
        style.borderRadius,
        style.boxShadow.slice(0, 40),
      ].join('|'),
    );
  }
  // And a global rule actually applied.
  const probe = document.createElement('div');
  probe.className = 'g0';
  probe.innerHTML = '<a href="#x">x</a>';
  document.body.append(probe);
  out.push(getComputedStyle(probe.firstElementChild as Element).color);
  probe.remove();
  return out.join('\n');
}

(globalThis as unknown as { styledHarness: unknown }).styledHarness = {
  boot(components: number, seed: number) {
    document.body.innerHTML = '<div id="app"></div>';
    host = document.getElementById('app') as HTMLElement;
    const next = random(seed);
    const started = performance.now();
    const made = Array.from({ length: components }, (_, at) => define(at, next));
    const global = globals(Math.max(4, Math.round(components / 40)), next);
    const defined = performance.now();
    render(host, made, global);
    const mounted = performance.now();
    settle();
    const done = performance.now();
    return {
      elapsed: done - started,
      define: defined - started,
      mount: mounted - defined,
      style: done - mounted,
      elements: host.querySelectorAll('*').length,
      ...sheetSize(),
    };
  },

  /** `count` components never seen before, mounted after the load. */
  late(count: number) {
    const next = random(lateSeed++);
    const target = document.createElement('div');
    document.body.append(target);
    const started = performance.now();
    const made = Array.from({ length: count }, (_, at) => define(4 + (at % 4), next));
    render(target, made, []);
    settle();
    return performance.now() - started;
  },

  /** Switches the theme that every primitive's variant block reads. */
  theme() {
    const started = performance.now();
    theme.value = theme.value === light ? dense : light;
    settle();
    return performance.now() - started;
  },

  fingerprint,
  sheetSize,
};
