/**
 * One stylesheet, one rule per distinct piece of CSS.
 *
 * Every rule this package emits is keyed by a hash of its own text, so the
 * same styles written by a hundred component instances are inserted once. The
 * sheet is append-only for as long as anything uses a rule.
 *
 * Rules go in through the CSSOM, `insertRule`, never as text. Text appended to
 * a `<style>` element makes the browser throw the whole sheet away and parse
 * it again: an application that inserts its seven hundredth rule pays for
 * parsing the six hundred and ninety-nine before it, every time, and a page
 * load that inserts them one by one is quadratic in the size of its CSS.
 * `insertRule` parses the one rule it is given.
 */

/**
 * The `<style>` element, its sheet, and the key of every rule in it, in order.
 *
 * The keys are this package's own copy of the sheet's order, so nothing here
 * reads `cssRules` on the way in or out. Reading it is not free: every index
 * read makes the browser build an object for that rule, and finding one rule
 * to remove would build one for every rule before it. An array of strings
 * answers the same question — where is this key's rule — without leaving
 * JavaScript.
 */
type Target = { element: HTMLStyleElement; sheet: CSSStyleSheet; keys: string[] };

/**
 * Rules currently in the sheet, by key, with how many things want them.
 *
 * The count matters for global styles: two components may attach the same
 * global rule, and the first one to leave must not take it away from the
 * second. Scoped rules are inserted and never removed, so their count only
 * ever grows, which costs one integer.
 */
const inserted = new Map<string, { count: number }>();
let current: Target | null = null;

/**
 * A short, stable name for a piece of CSS.
 *
 * FNV-1a: four lines, no dependency, and a collision would mean two different
 * rules hashing the same — at which point the second is simply not inserted,
 * which is visible immediately rather than subtly wrong.
 */
export function hash(text: string): string {
  let value = 0x811c9dc5;
  for (let at = 0; at < text.length; at++) {
    value ^= text.charCodeAt(at);
    value = Math.imul(value, 0x01000193);
  }
  return (value >>> 0).toString(36);
}

function created(): HTMLStyleElement {
  const element = document.createElement('style');
  element.setAttribute('data-firsthand-styled', '');
  document.head.appendChild(element);
  return element;
}

/**
 * The sheet to write to, with every rule still in it.
 *
 * Rules that went in through the CSSOM live in the sheet object, not in the
 * element's text — and a `<style>` element that is moved, or taken out of the
 * document, loses that object: the browser builds a new one from the text,
 * which is empty. A head manager that reorders `<head>`, or code that removes
 * the element, would leave every styled component without its styles. So a
 * sheet that is no longer the element's is copied, in order, into the one that
 * is, or into a new element when the old one is gone. The old object still
 * holds its rules; it is only no longer what the page uses.
 */
function target(): Target {
  if (current === null) {
    const element = created();
    // A connected `<style>` always has a sheet.
    current = { element, sheet: element.sheet as CSSStyleSheet, keys: [] };
  } else if (current.element.sheet !== current.sheet) {
    const old = current.sheet;
    if (!current.element.isConnected) {
      current.element = created();
    }
    current.sheet = current.element.sheet as CSSStyleSheet;
    let at = 0;
    for (const rule of [...old.cssRules]) {
      if (add(current, rule.cssText, at)) {
        at++;
      } else {
        current.keys.splice(at, 1);
      }
    }
  }
  return current;
}

/**
 * One rule at `at`. False when it is not one rule the sheet accepts — several
 * rules, CSS that does not parse, or an at-rule that may only come first.
 */
function add(into: Target, text: string, at: number): boolean {
  try {
    into.sheet.insertRule(text, at);
    return true;
  } catch {
    return false;
  }
}

/** One rule at the end, recorded under its key. */
function push(into: Target, key: string, text: string): boolean {
  if (!add(into, text, into.keys.length)) {
    return false;
  }
  into.keys.push(key);
  return true;
}

/**
 * Appends CSS to the end of the sheet.
 *
 * `insertRule` takes exactly one rule. A scoped rule is one, and so is a
 * `@keyframes`; a global style is usually several — `body {…} a {…}` — and is
 * split by the browser's own parser rather than by a guess at where one rule
 * ends. What the browser cannot use is dropped, as it would have been in a
 * stylesheet's text.
 */
function append(into: Target, key: string, text: string): void {
  if (push(into, key, text)) {
    return;
  }
  const scratch = new CSSStyleSheet();
  scratch.replaceSync(text);
  for (const rule of scratch.cssRules) {
    push(into, key, rule.cssText);
  }
}

/**
 * Inserts a rule unless its key is already there. Returns whether it was new.
 *
 * The rule is asked for only when it is new: a styled component with a block
 * resolves its key on every run, and nearly every run finds the key there.
 */
export function insert(key: string, rule: () => string): boolean {
  const existing = inserted.get(key);
  if (existing !== undefined) {
    existing.count++;
    return false;
  }
  append(target(), key, rule());
  inserted.set(key, { count: 1 });
  return true;
}

/** Removes a rule again, for `createGlobalStyle`'s disposal. */
export function remove(key: string): void {
  const entry = inserted.get(key);
  // Nothing to remove happens after `reset`, which is what a hot reload or a
  // test does between mounting and unmounting.
  if (entry === undefined) {
    return;
  }
  if (--entry.count > 0) {
    return;
  }
  inserted.delete(key);
  // A key in the map means a sheet exists. Removed from whichever sheet holds
  // the rules now — if the element was moved, the next insert copies what is
  // left. The last first, so the positions still to visit do not move; a
  // global style's rules sit together, so each search is short.
  const { sheet, keys } = current as Target;
  for (let at = keys.lastIndexOf(key); at !== -1; at = keys.lastIndexOf(key)) {
    keys.splice(at, 1);
    sheet.deleteRule(at);
  }
}

/** Drops everything. For tests, and for a hot reload that wants a clean slate. */
export function reset(): void {
  inserted.clear();
  current?.element.remove();
  current = null;
}
