import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { BREAKPOINTS, BREAKPOINT_PIXELS } from './breakpoints';

/**
 * D1.6c: every stylesheet under `src/features` and `src/components` is held
 * to the five-step scale, not only the shell (`breakpoints.test.ts`).
 *
 * Two claims, both structural. The visual check at 768 and 1024 is owed to
 * the corpus refresh (D0.1), which needs a logged-in session; nothing here
 * pretends to have looked.
 *
 * 1. Every width query, `@media` or `@container`, in CSS or in a TSX template
 *    literal or `matchMedia` string, uses a scale pixel. A container query is
 *    component-driven by definition and so is allowed off the scale, but only
 *    through the allowlist below with a stated reason: the point is that a new
 *    breakpoint is a decision, never a dodge.
 * 2. No stylesheet fixes a `min-width` on anything wider than the 768 floor
 *    minus the rail, read from the shell stylesheet, so a workspace body can
 *    never force horizontal scroll at the width the workspace is designed for.
 */
const ROOT = process.cwd();
const SCAN_DIRS = ['src/features', 'src/components'];
const RAIL_STYLESHEET =
  'src/features/dashboard/v2/DashboardFrame/components/sceneChrome.module.css';

/** `path: query` for each width query allowed off the scale, with its reason. */
const OFF_SCALE_ALLOWLIST: Record<string, string> = {
  'src/features/events/event-creator/composer/composerLayout.module.css: @container (min-width: 730px)':
    'container query: 730 px of content box is a 300 px poster plus a form column, measured on the element, not the viewport',
  'src/features/widgets/grid/v8Faces.module.css: @container (max-width: 479px)':
    'container query: 479 px collapses the 190 px + 1fr v8 card header split (.hdSplit) to one column when the card box itself narrows, measured on the card, not the viewport',
};

/** `path: min-width` for each fixed min-width allowed above the body ceiling. */
const MIN_WIDTH_ALLOWLIST: Record<string, string> = {};

const SOURCE_EXT = /\.(css|tsx|ts)$/;
const SKIP = /\.(test|spec|stories)\.tsx?$|\.d\.ts$/;

function sourceFiles(dir: string, out: string[] = []): string[] {
  let entries: string[] = [];
  try {
    entries = readdirSync(dir);
  } catch {
    return out;
  }
  for (const name of entries) {
    const full = join(dir, name);
    if (statSync(full).isDirectory()) sourceFiles(full, out);
    else if (SOURCE_EXT.test(name) && !SKIP.test(name)) out.push(full);
  }
  return out;
}

/** Drop block comments, and line comments in TS, so prose about a retired query does not count. */
function stripComments(source: string, file: string): string {
  let out = source.replace(/\/\*[\s\S]*?\*\//g, (m) => m.replace(/[^\n]/g, ' '));
  if (!file.endsWith('.css'))
    out = out.replace(/(^|\s)\/\/[^\n]*/g, (m) => m.replace(/[^\n]/g, ' '));
  return out;
}

const WIDTH_QUERY = /\((min|max)-width:\s*(\d+)px\)/g;
/** A declaration ends in `;` or `}`; a query prelude ends in `)`. */
const CSS_MIN_WIDTH_DECL = /(?:^|[;{\s])min-width:\s*(\d+(?:\.\d+)?)(px|rem)\s*(?=[;}]|$)/gm;
const TSX_MIN_WIDTH = /minWidth:\s*(['"]?)(\d+)(px)?\1/g;

function lineOf(source: string, index: number): string {
  const start = source.lastIndexOf('\n', index - 1) + 1;
  const end = source.indexOf('\n', index);
  return source.slice(start, end === -1 ? undefined : end);
}

function readRailWidth(): number {
  const css = readFileSync(resolve(ROOT, RAIL_STYLESHEET), 'utf8');
  const block = /\.railDock\s*\{([^}]*)\}/.exec(css)?.[1] ?? '';
  const width = /(?:^|\s)width:\s*(\d+)px/.exec(block)?.[1];
  if (!width) throw new Error(`could not read the rail width from ${RAIL_STYLESHEET}`);
  return Number(width);
}

const files = SCAN_DIRS.flatMap((dir) => sourceFiles(resolve(ROOT, dir)));

describe('feature stylesheets on the breakpoint scale', () => {
  it('finds the feature and component sources', () => {
    expect(files.length).toBeGreaterThan(100);
  });

  it('every width query outside the shell sits on the scale or is allowlisted with a reason', () => {
    const offenders: string[] = [];
    const seen = new Set<string>();
    for (const file of files) {
      const source = stripComments(readFileSync(file, 'utf8'), file);
      for (const match of source.matchAll(WIDTH_QUERY)) {
        const px = Number(match[2]);
        if (BREAKPOINT_PIXELS.includes(px)) continue;
        const line = lineOf(source, match.index ?? 0);
        const kind = line.includes('@container') ? '@container ' : '';
        const key = `${relative(ROOT, file)}: ${kind}${match[0]}`;
        if (OFF_SCALE_ALLOWLIST[key]) seen.add(key);
        else offenders.push(key);
      }
    }
    expect(offenders, 'off-scale width queries (see src/styles/breakpoints.ts)').toEqual([]);
    const stale = Object.keys(OFF_SCALE_ALLOWLIST).filter((k) => !seen.has(k));
    expect(stale, 'allowlist entries that match nothing').toEqual([]);
  });

  it('the shell test and this one hold the same scale', () => {
    expect(BREAKPOINTS.md).toBe(768);
    expect(BREAKPOINT_PIXELS).toContain(767);
  });
});

describe('workspace bodies fit the 768 floor', () => {
  const rail = readRailWidth();
  const ceiling = BREAKPOINTS.md - rail;

  it('reads the rail from the shell stylesheet', () => {
    expect(rail).toBeGreaterThan(0);
    expect(ceiling).toBe(692);
  });

  it('no stylesheet fixes a min-width wider than 768 minus the rail', () => {
    const offenders: string[] = [];
    const seen = new Set<string>();
    for (const file of files) {
      const source = stripComments(readFileSync(file, 'utf8'), file);
      const rel = relative(ROOT, file);
      const hits: Array<[number, string]> = [];
      if (file.endsWith('.css')) {
        for (const m of source.matchAll(CSS_MIN_WIDTH_DECL)) {
          const px = m[2] === 'rem' ? Number(m[1]) * 16 : Number(m[1]);
          hits.push([px, `min-width: ${m[1]}${m[2]}`]);
        }
      } else {
        for (const m of source.matchAll(TSX_MIN_WIDTH)) {
          hits.push([Number(m[2]), `minWidth: ${m[1]}${m[2]}${m[3] ?? ''}${m[1]}`]);
        }
      }
      for (const [px, text] of hits) {
        if (px <= ceiling) continue;
        const key = `${rel}: ${text}`;
        if (MIN_WIDTH_ALLOWLIST[key]) seen.add(key);
        else offenders.push(`${key} (${px}px > ${ceiling}px)`);
      }
    }
    expect(offenders, 'fixed min-widths wider than the 768 floor minus the rail').toEqual([]);
    const stale = Object.keys(MIN_WIDTH_ALLOWLIST).filter((k) => !seen.has(k));
    expect(stale, 'allowlist entries that match nothing').toEqual([]);
  });
});
