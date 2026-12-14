/**
 * Building a turn's tool list from packs, and the `load_tools` reducer (pure).
 *
 * A turn starts with `core` at full schema, plus the pack matching the surface
 * the person is on. Every other pack is offered by name and one line inside
 * the `load_tools` description. When the model calls `load_tools` with `pack`
 * or `packs`, the reducer adds those packs, and their full schemas are offered
 * for the rest of the turn. Unknown pack names fail closed: the state does not
 * change and the caller gets a refusal to feed back.
 *
 * Model fact (a `ration`, declared in scripts/audit/shim_registry.json as
 * `phil-tool-pack-deferral`): holding packs back until asked exists because
 * every offered schema costs context tokens on every model call and a long
 * tool list dilutes tool choice. The GROUPING in packs.ts is a nonprofit fact;
 * the DEFERRAL here is the part a stronger or cheaper model may retire.
 *
 * Schemas are not defined here. The caller passes every tool it could offer
 * this turn (the read, action and specialist tools it already builds, already
 * filtered for flags and connected providers); this module only chooses which
 * of them the model sees. State is plain data so a durable worker can persist
 * it between steps. No I/O, no `any`, no em dashes.
 */

import type { ProviderTool } from '../providers/types.ts';
import {
  isLoadablePack,
  LOAD_TOOLS_TOOL_NAME,
  LOADABLE_PACKS,
  type LoadablePack,
  packForSurface,
  packForTool,
  packsForPrompt,
  TOOL_PACKS,
} from './packs.ts';

/** What a turn has loaded so far. Plain data, safe to serialize. */
export interface TurnToolState {
  loaded: readonly LoadablePack[];
}

export interface PackSummary {
  name: LoadablePack;
  description: string;
  /** How many tools the pack would add this turn. */
  toolCount: number;
}

export interface TurnTools {
  /** Core plus every loaded pack, then `load_tools` last. Names are unique. */
  tools: ProviderTool[];
  loaded: LoadablePack[];
  /** Packs not yet loaded, as the model sees them in `load_tools`. */
  available: PackSummary[];
  /** Tools offered by the caller that belong to no pack, so are not offered. */
  unassigned: string[];
}

/**
 * The start of a turn: preload the pack for the person's surface, unioned with
 * any domain packs matched by the prompt when supplied.
 */
export function initialToolState(surface?: string | null, prompt?: string | null): TurnToolState {
  const initial = new Set<LoadablePack>();
  const surfacePack = packForSurface(surface);
  if (surfacePack) initial.add(surfacePack);
  for (const pack of packsForPrompt(prompt)) initial.add(pack);
  return { loaded: LOADABLE_PACKS.filter((p) => initial.has(p)) };
}

function groupByPack(candidates: readonly ProviderTool[]): {
  byPack: Map<string, ProviderTool[]>;
  unassigned: string[];
} {
  const byPack = new Map<string, ProviderTool[]>();
  const unassigned: string[] = [];
  const seen = new Set<string>();
  for (const tool of candidates) {
    // A caller-supplied load_tools is ignored; this module owns its schema.
    if (seen.has(tool.name) || tool.name === LOAD_TOOLS_TOOL_NAME) continue;
    seen.add(tool.name);
    const pack = packForTool(tool.name);
    if (!pack) {
      unassigned.push(tool.name);
      continue;
    }
    const list = byPack.get(pack) ?? [];
    list.push(tool);
    byPack.set(pack, list);
  }
  return { byPack, unassigned };
}

/** The `load_tools` definition for this turn, listing only packs still unloaded. */
export function loadToolsTool(available: readonly PackSummary[]): ProviderTool {
  const index = available.map((p) => `${p.name} (${p.toolCount}): ${p.description}`).join(' | ');
  const packNames = available.map((p) => p.name);
  return {
    name: LOAD_TOOLS_TOOL_NAME,
    description:
      'Load one or more packs of tools for the rest of this turn when the request needs them. ' +
      (index.length > 0 ? `Packs not loaded yet: ${index}` : 'No other pack has tools this turn.'),
    inputSchema: {
      type: 'object',
      additionalProperties: false,
      properties: {
        pack: {
          type: 'string',
          enum: packNames,
          description: 'Single domain pack to load.',
        },
        packs: {
          type: 'array',
          items: { type: 'string', enum: packNames },
          description: 'Multiple domain packs to load in a single call.',
        },
      },
    },
  };
}

/**
 * The tool list for one model call. Pure; never throws. A loaded pack with no
 * tool available this turn (flags off, nothing connected) adds nothing, and a
 * pack with no available tools is left out of the `load_tools` index.
 */
export function buildTurnTools(
  state: TurnToolState,
  candidates: readonly ProviderTool[],
): TurnTools {
  const { byPack, unassigned } = groupByPack(candidates);
  const loaded = LOADABLE_PACKS.filter((p) => state.loaded.includes(p));
  const tools: ProviderTool[] = [...(byPack.get('core') ?? [])];
  for (const pack of loaded) tools.push(...(byPack.get(pack) ?? []));
  const available: PackSummary[] = LOADABLE_PACKS.filter((p) => !loaded.includes(p))
    .map((p) => ({
      name: p,
      description: TOOL_PACKS[p].description,
      toolCount: byPack.get(p)?.length ?? 0,
    }))
    .filter((p) => p.toolCount > 0);
  tools.push(loadToolsTool(available));
  return { tools, loaded, available, unassigned };
}

export type LoadToolsResult =
  | {
      ok: true;
      state: TurnToolState;
      added: LoadablePack | null;
      addedPacks: readonly LoadablePack[];
    }
  | { ok: false; state: TurnToolState; error: string };

/**
 * Apply one `load_tools` call (`{ pack }` or `{ packs }` or both). Unknown or
 * malformed pack names fail closed with state unchanged. Loading a pack twice
 * is a no-op (`added: null`, `addedPacks: []`). Pure.
 */
export function applyLoadTools(state: TurnToolState, args: unknown): LoadToolsResult {
  const record =
    args !== null && typeof args === 'object' && !Array.isArray(args)
      ? (args as Record<string, unknown>)
      : null;
  if (!record) {
    return { ok: false, state, error: 'load_tools needs an object with pack or packs' };
  }
  const extra = Object.keys(record).filter((k) => k !== 'pack' && k !== 'packs');
  if (extra.length > 0) {
    return { ok: false, state, error: `unknown field: ${extra[0].slice(0, 40)}` };
  }
  const rawRequested: unknown[] = [];
  if (record.pack !== undefined) {
    rawRequested.push(record.pack);
  }
  if (record.packs !== undefined) {
    if (!Array.isArray(record.packs)) {
      return {
        ok: false,
        state,
        error: `packs must be an array. Packs: ${LOADABLE_PACKS.join(', ')}`,
      };
    }
    rawRequested.push(...record.packs);
  }
  if (rawRequested.length === 0) {
    return {
      ok: false,
      state,
      error: `load_tools requires pack or packs. Packs: ${LOADABLE_PACKS.join(', ')}`,
    };
  }
  const validated: LoadablePack[] = [];
  for (const raw of rawRequested) {
    const candidate = typeof raw === 'string' ? raw.trim() : raw;
    if (!isLoadablePack(candidate)) {
      return {
        ok: false,
        state,
        error: `unknown pack: ${String(candidate).slice(0, 40)}. Packs: ${LOADABLE_PACKS.join(', ')}`,
      };
    }
    validated.push(candidate);
  }
  const nextLoaded: LoadablePack[] = [...state.loaded];
  const addedPacks: LoadablePack[] = [];
  for (const pack of validated) {
    if (!nextLoaded.includes(pack)) {
      nextLoaded.push(pack);
      addedPacks.push(pack);
    }
  }
  if (addedPacks.length === 0) {
    return { ok: true, state, added: null, addedPacks: [] };
  }
  return {
    ok: true,
    state: { loaded: nextLoaded },
    added: addedPacks[0] ?? null,
    addedPacks,
  };
}
