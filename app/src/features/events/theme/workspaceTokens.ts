/**
 * Theme-contract bindings for the Events workspace.
 *
 * WHY THIS FILE EXISTS. Every colour in this feature used to be a frozen
 * literal: `colors.textPrimary` resolves through src/styles/palette.ts to
 * `ink[900]`, the string `#1a1a1a`. A TypeScript constant cannot know which
 * scene is showing, so that value was painted on the `#14110b` evening ground
 * at about 1.1:1 and every stat value, heading and empty state in the tab
 * disappeared. Grants and Programs had already solved this by opting into the
 * scene layer; Events was the last major workspace still on literals.
 *
 * The token set now comes from `defineWorkspaceTheme`, so it is identical to
 * every other workspace's and can only differ by accent. It was hand-written
 * until 2026-08-25, and Donors — which copied this file — had already drifted
 * six token names behind it.
 *
 * WHERE IT LIVES, and why that moved. This module sat in `src/styles/` under a
 * comment reading "because the create-event composer lives under
 * `components/events/`, and a component may not deep-import a feature". That
 * directory does not exist. Every consumer of these tokens is inside
 * `src/features/events/`, and the only import from outside was this file's own
 * test. The justification for the exile had outlived the thing it described, so
 * the module came home to the workspace that owns it — which is the whole point
 * of the per-workspace structure: a workspace's UI, tokens and tests sit
 * together under its own root, where the design gate can see them.
 *
 * TWO ACCENT VALUES, ON PURPOSE. `EVENTS_ACCENT` stays a literal because
 * `accentGlass` parses it as a hex to build the material tint, and a tint at
 * 0.13 alpha reads correctly on either ground. `EVENT_WORKSPACE_TOKENS.accent`
 * is the TEXT and icon accent and resolves through `--ml-accent-events`, which
 * has a light arm (`#b8431a`, 5.04:1 on paper) and a dark arm (`#ff8a55`,
 * 4.50:1 on the brightest evening tier). Text needs the split; a tint does not.
 * Do not collapse them back into one.
 */
import { defineWorkspaceTheme, ON_ACCENT as ON_ACCENT_BASE } from '@styles/workspaceTheme';

/**
 * The Events workspace accent, and the one place its hex lives.
 *
 * Vermilion, not the former orange. Orange sat 18 degrees off the scene gold
 * the chrome already uses, so the accent never separated from its own frame;
 * this sits 29 degrees off it and still reads warm.
 */
export const EVENTS_ACCENT = '#F4703A';

const theme = defineWorkspaceTheme({
  id: 'events',
  accentHex: EVENTS_ACCENT,
  accentVar: '--ml-accent-events',
  accentFallback: '#b8431a',
  accentSoftVar: '--ml-accent-events-soft',
  accentSoftFallback: 'rgba(184, 67, 26, 0.1)',
});

export const EVENT_WORKSPACE_TOKENS = theme.TOKENS;

/**
 * Data attributes the Events workspace root sets. `data-dashboard-warm-paper`
 * resolves the warm-paper tokens even with no ancestor; `data-scene-native`
 * opts the subtree into the scene palette. Spread onto the root element.
 */
export const EVENTS_ROOT_PROPS = theme.ROOT_PROPS;

/** Text on an accent-filled control reads white in both scenes. */
export const ON_ACCENT = ON_ACCENT_BASE;

/**
 * ═══════════════════════════════════════════════════════════════════════════
 * THE RESTRAINT RULE
 * ═══════════════════════════════════════════════════════════════════════════
 *
 * The accent had 77 call sites and every card carried an accent border at 0.22
 * alpha plus an accent glow at 0.13. Applied to stat icons, stat labels, dates,
 * counts, borders, plates and buttons alike, it stopped encoding anything: if
 * everything is the accent colour, the accent is just the background.
 *
 * The accent now has exactly three jobs. Everything else is ink, muted, or
 * neutral glass.
 *
 *   1. WAYFINDING      the active tab, the selected row, the current filter
 *   2. PRIMARY ACTION  the one button on screen that commits something
 *   3. THE DATE        the "when" block on an invite, which is the single most
 *                      scanned fact about an event
 *
 * If a use does not fall in one of those three, it is not an accent use.
 * `workspaceTokens.test.ts` counts the call sites and fails if the total climbs
 * back, so the rule is enforced rather than remembered.
 */

/**
 * The default Events surface: NEUTRAL glass, no accent tint and no glow.
 *
 * This is the single change that takes the orange off every card at once.
 * Cards, panels and rails use this. Reach for `eventsAccentGlass` only for a
 * surface that is genuinely SELECTED, where the tint is carrying state.
 */
export const eventsGlass = theme.glass;

/**
 * An accent-tinted surface, for a card that is currently selected.
 *
 * Job 1 (wayfinding) in surface form. The tint is doing work here: it is the
 * difference between the chosen event and the other five. Do not use it for a
 * card that is merely present.
 */
export const eventsAccentGlass = theme.accentGlass;
