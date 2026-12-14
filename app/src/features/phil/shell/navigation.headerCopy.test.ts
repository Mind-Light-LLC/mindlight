import { describe, expect, it } from 'vitest';
import { WORKSPACE_NAV_PILLS } from './navigation';
import { WORKSPACE_HEADER_COPY, type WorkspaceHeaderId } from '@config/workspaceHeaderCopy';

/**
 * The drift this file exists to catch: before 2026-08-20 the rail said
 * "Finance", "Giving Map", "Donors" and "Team" while the pages those pills
 * opened were headed "Financial management", "Public presence", "Your donors"
 * and "Your team". Nothing was wrong in either list on its own, which is why it
 * survived: the mismatch only exists BETWEEN them, and no test looked at both.
 *
 * `workspaceHeaderCopy.ts` deliberately imports nothing (a config module
 * reaching into a feature barrel is the cycle shape that blanked production on
 * 2026-08-03), so this test is the only thing holding the two together. It is
 * the whole enforcement, not a nicety.
 *
 * It lives beside `navigation.ts` rather than beside the module it covers for a
 * mechanical reason: from `src/config` the only legal way to reach
 * `WORKSPACE_NAV_PILLS` is the `@features/phil` barrel (structure gate rule 3
 * bans the deep import), and pulling that barrel into one config test cost
 * 194 seconds of module transform for a file whose assertions run in 259ms.
 * From here the import is `./navigation`, which is the same list at no cost.
 */

const ENTRIES = Object.entries(WORKSPACE_HEADER_COPY) as [
  WorkspaceHeaderId,
  (typeof WORKSPACE_HEADER_COPY)[WorkspaceHeaderId],
][];

/** The rail the user actually sees: visible pills only. */
const VISIBLE_PILLS = WORKSPACE_NAV_PILLS.filter((pill) => !pill.hidden);

describe('workspace header copy agrees with the rail', () => {
  it.each(ENTRIES)('%s: the heading is exactly the rail pill label', (id, copy) => {
    const pill = VISIBLE_PILLS.find((p) => p.id === id);
    expect(pill, `no visible WORKSPACE_NAV_PILLS entry for "${id}"`).toBeDefined();
    expect(copy.title).toBe(pill?.label);
  });

  it('covers every visible workspace pill that renders a chrome header', () => {
    // `home` opens with a time-of-day greeting instead of a title row, which is
    // a deliberate difference. Every other visible pill must have header copy,
    // or a new workspace can ship headed by whatever literal its view happened
    // to carry, which is how the four above drifted in the first place.
    // `phil` left the primary rail pills in the 2026-10-27 reshape (hidden), so
    // it is no longer in VISIBLE_PILLS and owes nothing here.
    const owed = VISIBLE_PILLS.map((p) => p.id).filter((id) => id !== 'home');
    expect(owed.sort()).toEqual(Object.keys(WORKSPACE_HEADER_COPY).sort());
  });
});

describe('workspace header copy reads as one voice', () => {
  it.each(ENTRIES)('%s: no em dashes anywhere (house rule)', (_id, copy) => {
    expect(copy.title).not.toMatch(/—/);
    expect(copy.subtitle).not.toMatch(/—/);
  });

  it.each(ENTRIES)('%s: the subtitle is one sentence that ends in a period', (_id, copy) => {
    expect(copy.subtitle.length).toBeGreaterThan(0);
    expect(copy.subtitle.endsWith('.')).toBe(true);
  });

  it.each(ENTRIES)('%s: the subtitle drops the filler qualifiers', (_id, copy) => {
    // "for your nonprofit" and "in one workspace" said nothing, and said it on
    // some workspaces and not others, which is what made the set read as seven
    // unrelated pages rather than one product.
    expect(copy.subtitle).not.toMatch(/for your nonprofit/i);
    expect(copy.subtitle).not.toMatch(/in one workspace/i);
  });

  it('never calls the Giving Map the Discovery Map', () => {
    // The rail retired that name; the subtitle kept it, so the page contradicted
    // the pill the reader had just clicked. The route id stays `discovery-map`.
    for (const [, copy] of ENTRIES) {
      expect(copy.subtitle).not.toMatch(/Discovery Map/);
    }
  });
});

/**
 * Source-level guard: no workspace body may carry its own header copy.
 *
 * The drift this half exists to catch is the one found on 2026-09-01: the
 * Verification descriptor hardcoded "Verify yourself and your organization to
 * go live." while `WORKSPACE_HEADER_COPY.verification` said "Your verification
 * status, and what each step unlocks." Both were true statements about the
 * page; neither could see the other. The behavioural tests above cannot catch
 * that shape, because they only read the table.
 *
 * It reads the files rather than importing them, for the same reason the
 * table itself imports nothing: reaching a body from here means a feature
 * barrel, and a barrel means the whole view graph. Two shapes are held:
 *
 *   1. Every `<WorkspaceChromeHeader ...>` under `src/features` spreads a
 *      `WORKSPACE_HEADER_COPY` entry and passes no `title=` / `subtitle=` of
 *      its own. The generic renderer in `view-descriptor` is the one caller
 *      excluded, because it forwards `node.title` from whichever tree it is
 *      handed; the tree's root is covered by shape 2.
 *   2. Every `*Descriptor.ts` whose root is `kind: 'workspace'` spreads a
 *      `WORKSPACE_HEADER_COPY` entry on that root and writes no literal
 *      `title:` / `subtitle:` there. Tab-level titles below the root are
 *      body copy, not chrome, and are left alone.
 *
 * Both sets must be non-empty, or a rename would make the guard pass by
 * finding nothing.
 */

import { readdirSync, readFileSync } from 'node:fs';
import { join, relative, resolve, sep } from 'node:path';

const FEATURES_ROOT = resolve(process.cwd(), 'src/features');

function featureSourceFiles(): string[] {
  return readdirSync(FEATURES_ROOT, { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile())
    .map((entry) => join(entry.parentPath ?? entry.path, entry.name))
    .filter((file) => /\.tsx?$/.test(file))
    .filter((file) => !/\.(test|spec)\.tsx?$/.test(file) && !file.endsWith('.d.ts'))
    .filter((file) => !file.split(sep).includes('node_modules'))
    .sort();
}

const stripComments = (source: string) =>
  source.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');

const rel = (file: string) => relative(process.cwd(), file);

/** `...WORKSPACE_HEADER_COPY.team` or `...WORKSPACE_HEADER_COPY['discovery-map']`. */
const SPREAD = /\.\.\.WORKSPACE_HEADER_COPY(?:\.([\w-]+)|\['([\w-]+)'\])/;

function spreadKey(text: string): string | null {
  const m = text.match(SPREAD);
  return m ? (m[1] ?? m[2] ?? null) : null;
}

const SOURCES = featureSourceFiles().map((file) => ({
  file,
  code: stripComments(readFileSync(file, 'utf8')),
}));

const HEADER_CALLERS = SOURCES.filter(
  ({ file, code }) =>
    code.includes('<WorkspaceChromeHeader') &&
    !rel(file).startsWith('src/features/view-descriptor/'),
);

const WORKSPACE_DESCRIPTORS = SOURCES.filter(
  ({ file, code }) => /Descriptor\.tsx?$/.test(file) && /kind:\s*'workspace'/.test(code),
);

describe('no workspace body carries its own header copy', () => {
  it('finds the callers it is meant to guard', () => {
    expect(HEADER_CALLERS.length).toBeGreaterThan(0);
    expect(WORKSPACE_DESCRIPTORS.length).toBeGreaterThan(0);
  });

  it.each(HEADER_CALLERS.map(({ file, code }) => [rel(file), code]))(
    '%s: every <WorkspaceChromeHeader> spreads the shared copy and passes no literal',
    (_file, code) => {
      const tags = code.match(/<WorkspaceChromeHeader\b[\s\S]*?(?:\/>|>)/g) ?? [];
      expect(tags.length).toBeGreaterThan(0);
      for (const tag of tags) {
        const key = spreadKey(tag);
        expect(key, `no WORKSPACE_HEADER_COPY spread in:\n${tag}`).not.toBeNull();
        expect(Object.keys(WORKSPACE_HEADER_COPY)).toContain(key);
        expect(tag, `literal title/subtitle prop in:\n${tag}`).not.toMatch(
          /\b(title|subtitle)\s*=/,
        );
      }
    },
  );

  it.each(WORKSPACE_DESCRIPTORS.map(({ file, code }) => [rel(file), code]))(
    '%s: the workspace root spreads the shared copy and writes no literal title or subtitle',
    (_file, code) => {
      const rootStart = code.indexOf('root:');
      expect(rootStart, 'descriptor has no root:').toBeGreaterThanOrEqual(0);
      const childrenStart = code.indexOf('children:', rootStart);
      const root = code.slice(rootStart, childrenStart === -1 ? undefined : childrenStart);
      const key = spreadKey(root);
      expect(key, `no WORKSPACE_HEADER_COPY spread on the root:\n${root}`).not.toBeNull();
      expect(Object.keys(WORKSPACE_HEADER_COPY)).toContain(key);
      expect(root, `literal title/subtitle on the root:\n${root}`).not.toMatch(
        /\b(title|subtitle)\s*:\s*['"`]/,
      );
    },
  );
});
