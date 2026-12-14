import { accentForTab } from './navigation';

/**
 * The two CSS variables the dashboard frame publishes for its active workspace.
 *
 * WHY THIS IS A MODULE AND NOT THREE LINES INSIDE THE FRAME'S STYLE OBJECT.
 * These values are the whole mechanism behind "one accent per workspace" for
 * shared chrome. `CustomSelect` is the first consumer, but nothing about them is
 * select-specific: any descendant can tint to its workspace by reading them, with
 * no prop threading and no import of the accent map. That makes them a contract,
 * and a contract inlined in a JSX style object is one nobody can test without
 * mounting the entire dashboard, its providers and its data layer.
 *
 * WHY TWO VARIABLES RATHER THAN ONE. Fills and text have genuinely different
 * requirements, and collapsing them is what produced the bug this file exists to
 * prevent. `DASHBOARD_TAB_ACCENTS` hexes are chosen against warm paper. Used as
 * TEXT on the evening ground (`#0c0e12`) several of them fall through the 4.5:1
 * floor: Campaigns `#2563EB` measures 2.95:1 as accent text on its own 14% fill,
 * Volunteers `#7c3aed` 2.94:1, Grants 3.17:1, Settings 3.10:1. Used as a 14%
 * FILL the same hexes are fine, because a wash that carries no glyphs has no
 * contrast requirement, and lifting it would only dilute the tint.
 *
 * So the ink variable is the accent lifted toward white in the evening arm only.
 * `EVENING_INK_ACCENT_PCT` is measured rather than chosen: at 70% the worst
 * workspace clears 5.10:1 while every hue is still plainly itself. Raising it
 * toward 100 puts Volunteers and Verification back under the floor (80% leaves
 * them at 4.22 and 4.45).
 *
 * Off-dashboard neither variable exists, so consumers fall back to brand gold and
 * public/marketing pages are unaffected. That fallback lives in the consumer, not
 * here, because this module is never evaluated outside the frame.
 */

/** Accent share in the evening ink mix. Measured; see the note above. */
export const EVENING_INK_ACCENT_PCT = 70;

export interface WorkspaceAccentVars {
  '--ml-workspace-accent': string;
  '--ml-workspace-accent-ink': string;
}

/**
 * `activeTab` may be a compound id like `financials:spending`; the accent belongs
 * to the root workspace, so only the segment before the first colon is resolved.
 */
export function workspaceAccentVars(
  activeTab: string,
  mlScene: 'morning' | 'evening' | string,
): WorkspaceAccentVars {
  const accent = accentForTab(activeTab.split(':')[0]);
  return {
    '--ml-workspace-accent': accent,
    '--ml-workspace-accent-ink':
      mlScene === 'evening'
        ? `color-mix(in srgb, ${accent} ${EVENING_INK_ACCENT_PCT}%, #ffffff)`
        : accent,
  };
}
