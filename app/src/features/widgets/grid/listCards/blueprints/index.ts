/**
 * Eager loader for workspace blueprint JSON packs in this folder.
 * Adding a new board pack drops one `<id>.json` file here without editing shared code.
 */
import type { WorkspaceBlueprint } from '../blueprintTypes';
import { parseBlueprint } from '../parseBlueprint';

const rawModules = import.meta.glob<Record<string, unknown>>('./*.json', {
  eager: true,
  import: 'default',
});

const LOADED_BLUEPRINTS: readonly WorkspaceBlueprint[] = Object.keys(rawModules)
  .sort()
  .map((path) => parseBlueprint(rawModules[path]));

const BY_ID: ReadonlyMap<string, WorkspaceBlueprint> = new Map(
  LOADED_BLUEPRINTS.map((bp) => [bp.id, bp]),
);

const normalize = (value: string): string => value.trim().toLowerCase();

const BY_NAME: ReadonlyMap<string, WorkspaceBlueprint> = new Map(
  LOADED_BLUEPRINTS.map((bp) => [normalize(bp.workspace.name), bp]),
);

export interface WorkspaceBlueprintQuery {
  readonly id?: string | null;
  readonly name?: string | null;
}

export function listWorkspaceBlueprints(): readonly WorkspaceBlueprint[] {
  return LOADED_BLUEPRINTS;
}

export function getWorkspaceBlueprintById(
  id: string | null | undefined,
): WorkspaceBlueprint | null {
  if (!id) return null;
  return BY_ID.get(id.trim()) ?? null;
}

export function findWorkspaceBlueprint(
  query: WorkspaceBlueprintQuery | null | undefined,
): WorkspaceBlueprint | null {
  if (!query) return null;
  if (query.id) {
    const byId = BY_ID.get(query.id.trim());
    if (byId) return byId;
  }
  if (query.name) {
    const norm = normalize(query.name);
    const byId = BY_ID.get(norm);
    if (byId) return byId;
    const byName = BY_NAME.get(norm);
    if (byName) return byName;
  }
  return null;
}

export function getWorkspaceBlueprintPlaceholder(
  query: WorkspaceBlueprintQuery | null | undefined,
): string | null {
  const bp = findWorkspaceBlueprint(query);
  const placeholder = bp?.workspace.phil_placeholder?.trim();
  return placeholder ? placeholder : null;
}
