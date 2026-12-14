/**
 * Converts a parsed `WorkspaceBlueprint` into a `WorkspacePackStarterPlan`
 * structurally compatible with `CustomWorkspaceStarterPlan`. Seeds preserve
 * array order so `grid-auto-flow: dense` reproduces the board layout.
 */
import { cardSize } from '../cardSizes';
import type { WorkspaceBlueprint, WorkspacePackStarterPlan } from './blueprintTypes';

export function packToPlan(blueprint: WorkspaceBlueprint): WorkspacePackStarterPlan {
  return {
    seeds: blueprint.cards.map((card) => ({
      key: card.key,
      size: cardSize(card.grid.cols, card.grid.rows),
    })),
    recommended: [] as const,
    subtitle: blueprint.workspace.subtitle,
    briefSentence: blueprint.workspace.intro,
  };
}
