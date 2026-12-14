/**
 * First-class per-category slash command (WS-SS).
 *
 * Each row is the single source of truth for a `/<category>` command that is
 * (1) discoverable in the composer "/" menu with a friendly label and goal and
 * (2) HARD-routed: selecting it drives that category's workspace mode on the
 * next send, not a soft free-text hint.
 *
 * `modeKey` is the workspace mode; the visible slash token is `id` and can
 * differ from the routed mode (e.g. `/discovery` routes mode `discovery-map`).
 */
import type { PhilSkillWorkspace } from './philSkillCatalog.generated';

export interface PhilCategorySlashCommand {
  /** Kebab category id shown after "/", e.g. `grants`, `discovery`. */
  id: string;
  /** Friendly title, e.g. `Grants`. */
  label: string;
  /** One sentence, house style, no em dashes. */
  goal: string;
  /** Workspace mode this command hard-routes into. */
  modeKey: string;
  /**
   * The workspace this command groups and colours under in the composer menu.
   * Usually equal to `id`, and separate from it for the same reason `modeKey`
   * is: `/discovery` will group under `discovery-map`.
   */
  workspace: PhilSkillWorkspace;
}

/** Build a category entry. */
function categoryCommand(
  id: string,
  label: string,
  goal: string,
  modeKey: string,
  workspace: PhilSkillWorkspace,
): PhilCategorySlashCommand {
  return {
    id,
    label,
    goal,
    modeKey,
    workspace,
  };
}

/**
 * The active per-category slash commands, data-driven so adding a category later
 * (Wave 3) is ONE entry each.
 *
 * WAVE GATING: only `/grants` is active now. The other seven categories
 * (`financials`, `donors`, `programs`, `events`, `campaigns`, `team`,
 * `discovery`) are held until each category's WS2 typed-block skill lands, so
 * the menu never advertises a `/<category>` that returns prose. Add each row
 * here (uncommenting the template below) when its skill ships.
 */
export const PHIL_CATEGORY_SLASH_COMMANDS: readonly PhilCategorySlashCommand[] = [
  categoryCommand(
    'grants',
    'Grants',
    'Show the grant pipeline, open opportunities, and the top match with citations.',
    'grants',
    'grants',
  ),
  // Wave 3 (gated by each category's WS2 skill landing). To activate, add:
  // categoryCommand('financials', 'Financials', '...', 'financials', 'financials'),
  // categoryCommand('donors', 'Donors', '...', 'donors', 'donors'),
  // categoryCommand('programs', 'Programs', '...', 'programs', 'programs'),
  // categoryCommand('events', 'Events', '...', 'events', 'events'),
  // categoryCommand('campaigns', 'Campaigns', '...', 'campaigns', 'campaigns'),
  // categoryCommand('team', 'Team', '...', 'team', 'team'),
  // categoryCommand('discovery', 'Discovery', '...', 'discovery-map', 'discovery-map'),
];

/** Lookup a category slash command by its `/<id>` token; null when unknown. */
export function getCategorySlashCommand(id: string): PhilCategorySlashCommand | null {
  return PHIL_CATEGORY_SLASH_COMMANDS.find((command) => command.id === id) ?? null;
}
