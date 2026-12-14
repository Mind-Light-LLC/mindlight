/**
 * Strips sample values (`rows`, `headline`, `sub`, `footnote`, `pill`, `legend`,
 * `axis`, and list `rowCount`) from a workspace blueprint before it is shared
 * through the Workspace Store or installed into an organization.
 */
import type { BlueprintCardSpec, BlueprintListSpec, WorkspaceBlueprint } from './blueprintTypes';

function stripCard(card: BlueprintCardSpec): BlueprintCardSpec {
  const {
    rows: _rows,
    headline: _headline,
    sub: _sub,
    footnote: _footnote,
    pill: _pill,
    legend: _legend,
    axis: _axis,
    ...structure
  } = card;
  return structure;
}

function stripList(list: BlueprintListSpec): BlueprintListSpec {
  const { rowCount: _rowCount, ...structure } = list;
  return {
    ...structure,
    fields: list.fields.map((field) => ({
      ...field,
      ...(field.options ? { options: [...field.options] } : {}),
    })),
  };
}

export function stripToStructure(blueprint: WorkspaceBlueprint): WorkspaceBlueprint {
  return {
    id: blueprint.id,
    workspace: { ...blueprint.workspace },
    lists: blueprint.lists.map(stripList),
    cards: blueprint.cards.map(stripCard),
  };
}
