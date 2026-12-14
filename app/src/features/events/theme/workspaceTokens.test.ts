/**
 * Guards the Events workspace against the regression it just came out of:
 * frozen text literals that cannot follow the scene, so every value in the tab
 * painted near-black on the near-black evening ground.
 *
 * These are source-level assertions rather than render assertions on purpose.
 * The failure was never "this component renders the wrong color"; it was "this
 * component imports a constant that has only one value". Only reading the source
 * catches the next file somebody adds.
 */
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';

import { describe, expect, it } from 'vitest';

import { neutralGlass } from '@styles/accentGlass';

import {
  EVENT_WORKSPACE_TOKENS,
  EVENTS_ROOT_PROPS,
  EVENTS_ACCENT,
  eventsGlass,
  eventsAccentGlass,
} from './workspaceTokens';

// The whole feature, which since the composer moved out of `components/`
// includes the create-event screen at `event-creator/`.
const FEATURE_DIR = join(process.cwd(), 'src/features/events');

function walk(dir: string): string[] {
  return readdirSync(dir).flatMap((entry) => {
    const full = join(dir, entry);
    if (statSync(full).isDirectory()) return walk(full);
    return /\.tsx?$/.test(entry) && !/\.test\.tsx?$/.test(entry) ? [full] : [];
  });
}

/**
 * Every source file in the feature EXCEPT this theme directory.
 *
 * The restraint counts below measure how often a component reaches for the
 * accent. `theme/workspaceTokens.ts` is the definition site, not a usage — it
 * is the one file in the workspace that is supposed to name the hex, which is
 * exactly what its own docstring says. It moved inside `src/features/events/`
 * on 2026-08-25 (it used to sit in `src/styles/`), and counting it would have
 * charged the workspace three uses for the act of defining the token once.
 */
const THEME_DIR = join(FEATURE_DIR, 'theme');
const sourceFiles = walk(FEATURE_DIR).filter((f) => !f.startsWith(THEME_DIR));

describe('Events workspace theme tokens', () => {
  it('binds every text token to a theme-contract variable, not a hex', () => {
    for (const [name, value] of Object.entries(EVENT_WORKSPACE_TOKENS)) {
      expect(value, `${name} must resolve through a CSS variable`).toMatch(/var\(--ml-/);
    }
  });

  it('opts the workspace subtree into the scene layer', () => {
    expect(EVENTS_ROOT_PROPS['data-scene-native']).toBe('true');

    const view = readFileSync(join(FEATURE_DIR, 'EventsView.tsx'), 'utf8');
    expect(view, 'EventsView must spread EVENTS_ROOT_PROPS on its root').toContain(
      '{...EVENTS_ROOT_PROPS}',
    );
  });

  it('splits the accent so it stays legible on paper and on the dark ground', () => {
    // The glass tint keeps the literal; text must not.
    expect(EVENTS_ACCENT).toBe('#F4703A');
    expect(EVENT_WORKSPACE_TOKENS.accent).toContain('--ml-accent-events');
    expect(EVENT_WORKSPACE_TOKENS.accent).not.toBe(EVENTS_ACCENT);
  });

  it('theme-contract.css defines both arms of the events accent', () => {
    const css = readFileSync(join(process.cwd(), 'src/styles/theme-contract.css'), 'utf8');
    const declarations = css.match(/--ml-accent-events:\s*[^;]+;/g) ?? [];
    // Base :root, the evening arm, and the morning arm.
    expect(declarations.length).toBeGreaterThanOrEqual(3);
    // Dark arm lifted #f4703a -> #ff8a55 on 2026-08-25 with the elevation
    // ladder: see the test below for what forced it.
    expect(css).toMatch(/--ml-accent-events:\s*#ff8a55/i);
    expect(css).toMatch(/--ml-accent-events:\s*#b8431a/i);
  });

  it('both accent arms clear 4.5:1 on the ground they run on', () => {
    // The previous light arm was recorded as passing and measured 4.24:1. This
    // computes it rather than trusting the comment.
    const lin = (c: number) => {
      const v = c / 255;
      return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
    };
    const lum = (hex: string) => {
      const h = hex.replace('#', '');
      const [r, g, b] = [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16));
      return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
    };
    const ratio = (a: string, b: string) => {
      const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p);
      return (x + 0.05) / (y + 0.05);
    };

    // Measured against the BRIGHTEST tier each arm can land on, not the canvas.
    // That distinction is what forced the 2026-08-25 lift: #f4703a read 6.48:1
    // on the evening canvas and 3.61:1 on `--ml-elev-3`, so the accent was
    // comfortable on the page and under the floor inside a modal. A token is
    // only as legible as the lightest ground it is allowed to sit on.
    expect(ratio('#ff8a55', '#493e28'), 'dark arm on the top evening tier').toBeGreaterThanOrEqual(
      4.5,
    );
    expect(ratio('#ff8a55', '#14110b'), 'dark arm on the evening canvas').toBeGreaterThanOrEqual(
      4.5,
    );
    expect(ratio('#b8431a', '#ffffff'), 'light arm on the top morning tier').toBeGreaterThanOrEqual(
      4.5,
    );
    expect(ratio('#b8431a', '#faf6ea'), 'light arm on warm paper').toBeGreaterThanOrEqual(4.5);
  });

  it('the legacy colors.orange alias no longer tracks the events accent', () => {
    // COLORS.WARN and the inventory outbound marker both alias colors.orange and
    // neither is Events, so moving the accent must not move them.
    const tokens = readFileSync(join(process.cwd(), 'src/styles/tokens.ts'), 'utf8');
    expect(tokens).toMatch(/orange:\s*semantic\.warningDeep/);
    expect(tokens).not.toMatch(/orange:\s*workspaceAccent\.events/);
  });

  it('keeps the accent to wayfinding, primary action, and the date', () => {
    // The tab reached ~104 raw-hex accent uses and every card carried an accent
    // border plus a glow, at which point the accent encoded nothing. These
    // ceilings are the restraint rule made enforceable: raise one only with a
    // reason, never to make a new use fit.
    const rawHex = sourceFiles.reduce(
      (n, f) => n + (readFileSync(f, 'utf8').match(/EVENTS_ACCENT|colors\.orange/g) ?? []).length,
      0,
    );
    // 8 is the real floor, not a round number: 2 in eventsTabGroups (the import
    // aliases EVENTS_ACCENT, which matches twice on one line, plus the export)
    // and 4 in EventsView (import, chrome accent, the Draft button border, the
    // nav glassAccent). Every one is chrome-level wayfinding.
    // Raised 8 -> 14 on 2026-09-02 (cell D1.7): the three Events empty states
    // with a primary action (Overview, Ticketing, Auction) now render the kit
    // EmptyState, whose accent prop paints ONLY that primary action. Each file
    // matches twice (import plus use). Primary action is job 2 in the rule
    // above; Attendance has no action and passes no accent.
    expect(rawHex, 'raw-hex accent uses in the Events feature').toBeLessThanOrEqual(14);

    const tokenAccent = sourceFiles.reduce(
      (n, f) => n + (readFileSync(f, 'utf8').match(/T\.accent\b/g) ?? []).length,
      0,
    );
    // Raised 26 -> 28 on 2026-08-03 for TicketTypePicker, which is a new
    // selected-state surface (the tier a buyer chose): the ring, its fill, and
    // the card border. That is job 1, wayfinding. Raise this only for a reason
    // of that kind, and write the reason here.
    //
    // Raised 28 -> 33 on 2026-08-25 for the event-night auction, and the five
    // were checked one at a time against the rule above rather than counted:
    //   AuctionCatalogPicker  selected-state fill (`selected ? T.accentSoft :
    //                         T.card`), the add control, and the primary action
    //   AuctionSubsectionTopBar  the active segment of a filter control
    //                         (`filled ? T.accent : T.card`)
    //   DeclareConfirm / ReturnConfirm  the primary action in each dialog
    // Selected state and primary action are the two jobs this ceiling exists to
    // protect, so these qualify. The weakest are the centred icon tints in the
    // two confirm dialogs; dropping both would still leave 31, so they are not
    // what forced the raise and removing them later is free.
    expect(tokenAccent, 'token accent uses in the Events feature').toBeLessThanOrEqual(33);
  });

  it('no component names a colour, except the documented poster preview', () => {
    // THE RULE. A component that writes #fff or rgba(0,0,0,.06) cannot theme,
    // by construction. The borders in this tab were black-at-6%-alpha: a good
    // hairline on warm paper and INVISIBLE on the evening ground, so the
    // calendar grid and every card divider vanished at night. A border has to be
    // a token that is black-alpha in one scene and white-alpha in the other.
    //
    // LivePreviewCard is the one exception and it is deliberate: it renders what
    // the GUEST will see, a poster with its own paper palette, internally
    // consistent and not tied to the workspace scene.
    const EXEMPT = /event-creator\/components\/LivePreviewCard\.tsx$/;
    const FROZEN = /#[0-9a-fA-F]{3,8}\b|rgba?\([^)]*\)|colors\.[a-zA-Z0-9]+/g;
    const stripComments = (src: string) =>
      src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '');

    const counted = sourceFiles
      .filter((f) => !EXEMPT.test(f))
      .map((f) => [f, (stripComments(readFileSync(f, 'utf8')).match(FROZEN) ?? []).length] as const)
      .filter(([, n]) => n > 0);

    const total = counted.reduce((sum, [, n]) => sum + n, 0);
    // Was about 186 before the sweep. The remainder is the auction subsection
    // and a few one-off tints; drive it down, never up.
    expect(
      total,
      `frozen colours outside the poster preview:\n${counted
        .map(([f, n]) => `  ${n}  ${f.replace(process.cwd() + '/', '')}`)
        .join('\n')}`,
    ).toBeLessThanOrEqual(40);
  });

  it('surfaces are neutral by default; only a selected one is tinted', () => {
    // `eventsGlass` is the default and must NOT reach for the accent. Asserted
    // on what the functions RETURN rather than on the source text: since the
    // 2026-08-25 move both halves come from `defineWorkspaceTheme`, and a
    // regex over a factory would only prove the factory still reads a certain
    // way, not that this workspace gets neutral glass out of it.
    expect(eventsGlass('surface')).toEqual(neutralGlass('surface'));
    expect(eventsAccentGlass('surface')).not.toEqual(neutralGlass('surface'));

    // No component may go back to tinting an ordinary card.
    const tinted = sourceFiles.filter((f) => /accentGlass\(/.test(readFileSync(f, 'utf8')));
    expect(tinted.map((f) => f.replace(process.cwd() + '/', ''))).toEqual([]);
  });

  it('no component in the feature imports a frozen text color', () => {
    // Comments are stripped first: this file's own header documents the old
    // token names to explain what went wrong, and that prose is not a usage.
    const stripComments = (src: string) =>
      src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '');

    const offenders = sourceFiles.filter((file) =>
      /colors\.text(Primary|Secondary|Tertiary|Muted|Light|Faint|Placeholder|Dark|Darker)/.test(
        stripComments(readFileSync(file, 'utf8')),
      ),
    );
    expect(
      offenders.map((f) => f.replace(process.cwd() + '/', '')),
      'use EVENT_WORKSPACE_TOKENS instead of the frozen colors.text* palette',
    ).toEqual([]);
  });
});

describe('RSVP status vocabulary', () => {
  /**
   * `event_rsvps.status` carries a CHECK constraint permitting exactly these.
   * The attendance panel filtered for `confirmed` and `pending`, which are not
   * among them, so its counters were pinned at zero.
   */
  const PERMITTED = ['committed', 'attending', 'checked_in', 'cancelled'];

  it('the attendance panel only filters on values the constraint permits', () => {
    const source = readFileSync(join(FEATURE_DIR, 'tabs/AttendanceSubsection.tsx'), 'utf8');
    const quoted = [...source.matchAll(/'([a-z_]+)'/g)].map((m) => m[1]);
    const statusish = quoted.filter((v) => ['confirmed', 'pending', ...PERMITTED].includes(v));

    expect(statusish).not.toContain('confirmed');
    expect(statusish).not.toContain('pending');
    expect(statusish).toContain('checked_in');
  });
});
