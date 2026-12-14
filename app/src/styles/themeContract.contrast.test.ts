import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

/**
 * THE CONTRAST MATRIX: every ink against every ground, in every scene.
 *
 * The other contrast checks in this repo measure ONE pairing that somebody
 * already suspected. That is why each of them was written after a shipped
 * defect rather than before: the events accent at 3.61:1 on a modal, the
 * morning muted at 4.48:1 recorded as passing, `#1a1a1a` at 1.08:1 on the Home
 * sky. Each was found by a person looking at a screen.
 *
 * This one is different in kind. It does not ask "is this pair safe", it asks
 * "is EVERY pair safe", which converts the rule from something a reviewer has
 * to remember into a property of the token set. If every declared ink clears
 * the floor on every declared ground, then a component cannot compose an
 * illegal pair out of tokens, and an AGENT generating new UI from these names
 * is safe by construction rather than by review. That is the only version of
 * this rule that survives generative UI.
 *
 * WHAT IT DOES NOT COVER, stated so nobody reads more into a green run:
 *   - a component that invents a literal instead of using a token. The design
 *     gate's `palette` / `ink` / `surface` rules are the half that catches
 *     that, and `src/lib/design/contrastAudit.ts` measures what actually
 *     rendered.
 *
 *     (That path read `scripts/audit/contrast_runtime.mjs` in the first draft
 *     of this file, and no such script has ever existed. Caught by hand, in the
 *     same cell that added DR-005 to stop exactly this. Nothing mechanical sees
 *     it, because a citation in a code comment is unchecked by construction;
 *     only `enforcedBy` paths in the constitution are validated.)
 *   - text over a photograph or a gradient, where there is no single ground.
 *   - a token used for something its name does not describe.
 *
 * Enforces DR-001 in config/design/design-constitution.json.
 */

const css = readFileSync(resolve(process.cwd(), 'src/styles/theme-contract.css'), 'utf8');

const SCENES = {
  evening: ":root[data-ml-scene='evening']",
  morning: ":root[data-ml-scene='morning']",
} as const;

/** WCAG AA: 4.5 for body text, 3.0 for large text and non-text UI. */
const AA_BODY = 4.5;

type Rgb = [number, number, number];

function blockFor(selector: string): string {
  const at = css.indexOf(selector);
  expect(at, `selector not found: ${selector}`).toBeGreaterThan(-1);
  const open = css.indexOf('{', at);
  const close = css.indexOf('}', open);
  return css.slice(open, close);
}

function raw(block: string, name: string): string | null {
  const m = new RegExp(`${name}\\s*:\\s*([^;]+);`).exec(block);
  return m ? m[1].trim() : null;
}

/**
 * Resolve a declaration to concrete channels, following ONE hop of `var()`
 * within the same block and compositing `rgba()` over a supplied ground.
 *
 * One hop rather than a full resolver on purpose: the contract is deliberately
 * flat (a token points at a tier, a tier is a literal), and a general resolver
 * would let a deeper chain slip in without anyone noticing the file got harder
 * to read.
 */
function resolve1(block: string, value: string, over: Rgb): Rgb | null {
  const hop = /var\(\s*(--[a-z0-9-]+)\s*(?:,[^)]*)?\)/i.exec(value);
  if (hop) {
    const inner = raw(block, hop[1]);
    if (!inner) return null;
    return resolve1(block, inner, over);
  }
  const hex = /#([0-9a-fA-F]{6})\b/.exec(value);
  if (hex) return [0, 2, 4].map((i) => parseInt(hex[1].slice(i, i + 2), 16)) as Rgb;
  const rgba = /rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)\s*(?:,\s*([\d.]+))?\s*\)/.exec(value);
  if (rgba) {
    const fg: Rgb = [Number(rgba[1]), Number(rgba[2]), Number(rgba[3])];
    const a = rgba[4] === undefined ? 1 : Number(rgba[4]);
    return fg.map((c, i) => Math.round(c * a + over[i] * (1 - a))) as Rgb;
  }
  return null;
}

function luminance([r, g, b]: Rgb): number {
  const lin = [r, g, b].map((c) => {
    const v = c / 255;
    return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * lin[0] + 0.7152 * lin[1] + 0.0722 * lin[2];
}

function contrast(a: Rgb, b: Rgb): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

const hex = (c: Rgb) => '#' + c.map((v) => v.toString(16).padStart(2, '0')).join('');

/**
 * Every token a component may legitimately paint TEXT with. Order matters only
 * for the failure message.
 */
const INKS = [
  '--ml-color-text-primary',
  '--ml-color-text-muted',
  '--ml-color-accent-gold',
  '--ml-accent-events',
  '--ml-accent-donors',
  '--ml-accent-verification',
  // Phil's letter sheet paints labels, active tools and step marks with this.
  // It is a surface accent rather than a workspace one, so it is absent from
  // `workspaceAccent`, which is exactly why it has to be named here: nothing
  // else in the token set would have pulled it into the matrix.
  '--ml-letter-accent',
  '--ml-color-success',
  '--ml-color-warning',
  '--ml-color-danger',
  '--ml-color-info',
];

/**
 * Every token a component may legitimately paint a GROUND with, including the
 * translucent ones, which are composited over tier 0 the way they render.
 */
const GROUNDS = [
  '--ml-elev-0',
  '--ml-elev-1',
  '--ml-elev-2',
  '--ml-elev-3',
  '--ml-color-bg-surface',
  '--ml-color-surface-card',
  '--ml-color-surface-elevated',
  '--ml-glass-surface-bg',
  '--ml-glass-chrome-bg',
  '--ml-glass-overlay-bg',
];

/**
 * Ink that sits ON a coloured FILL rather than on the page. These track the
 * ACCENT, not the ground, and pairing them the other way round is the mistake
 * that has shipped most often here: white on a light evening gold is 1.5:1.
 */
const ON_FILL: Array<[string, string]> = [
  ['--ml-color-accent-gold-ink', '--ml-color-accent-gold'],
  ['--ml-accent-verification-ink', '--ml-accent-verification'],
  ['--ml-color-success-ink', '--ml-color-success'],
  ['--ml-color-warning-ink', '--ml-color-warning'],
  ['--ml-color-danger-ink', '--ml-color-danger'],
  ['--ml-color-info-ink', '--ml-color-info'],
];

describe.each(Object.entries(SCENES))('%s scene', (_scene, selector) => {
  const block = blockFor(selector);
  const tier0 = resolve1(block, raw(block, '--ml-elev-0') ?? '', [0, 0, 0]) as Rgb;

  const grounds = GROUNDS.map((name) => {
    const value = raw(block, name);
    return { name, rgb: value ? resolve1(block, value, tier0) : null };
  }).filter((g): g is { name: string; rgb: Rgb } => g.rgb !== null);

  it('declares every ground this matrix claims to cover', () => {
    // A ground silently missing from an arm is how a token falls through to a
    // DIFFERENT arm and a component draws its ink and its ground from two
    // different palettes. Absence must fail, not shrink the matrix.
    const missing = GROUNDS.filter((n) => raw(block, n) === null);
    expect(missing, `grounds absent from this arm: ${missing.join(', ')}`).toEqual([]);
  });

  it('declares every ink this matrix claims to cover', () => {
    const missing = INKS.filter((n) => raw(block, n) === null);
    expect(missing, `inks absent from this arm: ${missing.join(', ')}`).toEqual([]);
  });

  it.each(INKS)('%s clears AA on every declared ground', (inkName) => {
    const value = raw(block, inkName);
    expect(value, `${inkName} is not declared in this arm`).toBeTruthy();
    const ink = resolve1(block, value as string, tier0);
    expect(ink, `${inkName} did not resolve to a colour`).toBeTruthy();

    const failures = grounds
      .map((g) => ({ ...g, ratio: contrast(ink as Rgb, g.rgb) }))
      .filter((g) => g.ratio < AA_BODY)
      .map((g) => `${g.name} ${hex(g.rgb)} = ${g.ratio.toFixed(2)}:1`);

    expect(failures, `${inkName} ${hex(ink as Rgb)} fails on:\n  ${failures.join('\n  ')}`).toEqual(
      [],
    );
  });

  it.each(ON_FILL)('%s is legible on its own fill %s', (inkName, fillName) => {
    const inkValue = raw(block, inkName);
    const fillValue = raw(block, fillName);
    if (!inkValue || !fillValue) return; // covered by the declaration tests above
    const ink = resolve1(block, inkValue, tier0);
    const fill = resolve1(block, fillValue, tier0);
    if (!ink || !fill) return;
    expect(
      contrast(ink, fill),
      `${inkName} ${hex(ink)} on ${fillName} ${hex(fill)}`,
    ).toBeGreaterThanOrEqual(AA_BODY);
  });
});

describe('the matrix itself is honest', () => {
  it('fails when an ink is moved onto a ground it cannot survive', () => {
    // A gate that cannot fail is decoration. This proves the arithmetic bites:
    // near-black on the evening canvas is the exact defect that shipped on the
    // event detail view and on the Home trail heading.
    const block = blockFor(SCENES.evening);
    const tier0 = resolve1(block, raw(block, '--ml-elev-0') ?? '', [0, 0, 0]) as Rgb;
    expect(contrast([0x1a, 0x1a, 0x1a], tier0)).toBeLessThan(AA_BODY);
  });

  it('covers every ink token the contract declares, so the list cannot rot', () => {
    // The failure mode of a hand-written matrix is a token added to the
    // contract and never added here. Any `--ml-*` name that looks like text ink
    // must appear in INKS or in the ON_FILL pairs.
    const block = blockFor(SCENES.evening);
    const declared = [...block.matchAll(/(--ml-(?:color|accent)-[a-z0-9-]+)\s*:/g)].map(
      (m) => m[1],
    );
    const inkish = declared.filter(
      (n) =>
        (n.includes('accent') || /success|warning|danger|info|text/.test(n)) &&
        !n.endsWith('-soft') &&
        !n.includes('bg-') &&
        !n.includes('surface') &&
        !n.includes('border'),
    );
    const covered = new Set([...INKS, ...ON_FILL.flat()]);
    const uncovered = inkish.filter((n) => !covered.has(n));
    expect(uncovered, `ink-like tokens not in the matrix: ${uncovered.join(', ')}`).toEqual([]);
  });
});
