/**
 * Workspace AI Mode (`managed | byok | mcp_only | plain`) persistence and BYOK helpers.
 */

import api from '@api/client';
import {
  byokProviderDisplayLabel,
  clearLocalByokConfig,
  emitWorkspaceAiModeChanged,
  isDeploymentPlainModeLocked,
  PHIL_AI_MODE_CHANGED_EVENT,
  readCachedWorkspaceAiMode,
  readLocalByokConfig,
  resolvePhilRuntimeMode,
  saveLocalByokConfig,
  shouldHideInAppPhilChat,
  writeCachedWorkspaceAiMode,
  type PhilByokProviderId,
  type PhilLocalByokConfig,
  type PhilRuntimeMode,
  type PhilWorkspaceAiMode,
} from '@lib/workspaceAiModeRuntime';
import { updateNonprofit } from './nonprofits';

export {
  byokProviderDisplayLabel,
  clearLocalByokConfig,
  isDeploymentPlainModeLocked,
  PHIL_AI_MODE_CHANGED_EVENT,
  readCachedWorkspaceAiMode,
  readLocalByokConfig,
  resolvePhilRuntimeMode,
  saveLocalByokConfig,
  shouldHideInAppPhilChat,
  type PhilByokProviderId,
  type PhilLocalByokConfig,
  type PhilRuntimeMode,
  type PhilWorkspaceAiMode,
};

export const PHIL_PLAIN_MODE_SETTINGS_KEY = 'philPlainMode';
export const PHIL_AI_MODE_SETTINGS_KEY = 'philAiMode';
export const DEFAULT_PHIL_PLAIN_MODE_ENABLED = false;

type TeamSettings = Record<string, unknown>;

function unwrap<T>(result: { data?: T; error?: unknown } | null | undefined): T {
  if (result?.error) throw result.error;
  return (result?.data ?? null) as T;
}

function asBag(raw: unknown): TeamSettings {
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) return {};
  return { ...(raw as TeamSettings) };
}

export function plainModeFromTeamSettings(raw: unknown): boolean {
  const bag = asBag(raw);
  if (bag[PHIL_PLAIN_MODE_SETTINGS_KEY] === true) return true;
  return bag[PHIL_AI_MODE_SETTINGS_KEY] === 'plain';
}

export function aiModeFromTeamSettings(raw: unknown): PhilWorkspaceAiMode {
  const bag = asBag(raw);
  const explicit = bag[PHIL_AI_MODE_SETTINGS_KEY];
  if (
    explicit === 'managed' ||
    explicit === 'byok' ||
    explicit === 'mcp_only' ||
    explicit === 'plain'
  ) {
    return explicit;
  }
  if (bag[PHIL_PLAIN_MODE_SETTINGS_KEY] === true) return 'plain';
  return 'managed';
}

export function mergePlainModeIntoTeamSettings(existing: unknown, enabled: boolean): TeamSettings {
  const bag = asBag(existing);
  const nextMode: PhilWorkspaceAiMode = enabled
    ? 'plain'
    : bag[PHIL_AI_MODE_SETTINGS_KEY] === 'plain'
      ? 'managed'
      : aiModeFromTeamSettings(bag);
  return {
    ...bag,
    [PHIL_PLAIN_MODE_SETTINGS_KEY]: enabled,
    [PHIL_AI_MODE_SETTINGS_KEY]: nextMode,
  };
}

export function mergeAiModeIntoTeamSettings(
  existing: unknown,
  mode: PhilWorkspaceAiMode,
): TeamSettings {
  return {
    ...asBag(existing),
    [PHIL_AI_MODE_SETTINGS_KEY]: mode,
    [PHIL_PLAIN_MODE_SETTINGS_KEY]: mode === 'plain',
  };
}

export function isPhilPlainModeActive(params: {
  envMode?: string | null;
  teamSettings?: unknown;
  orgFlagPlainMode?: boolean;
}): boolean {
  if (isDeploymentPlainModeLocked(params.envMode)) return true;
  if (params.orgFlagPlainMode === true) return true;
  return plainModeFromTeamSettings(params.teamSettings);
}

export async function fetchPhilWorkspaceAiMode(
  nonprofitId: string | null | undefined,
): Promise<PhilWorkspaceAiMode> {
  if (isDeploymentPlainModeLocked()) return 'plain';
  if (!nonprofitId) return 'managed';
  try {
    const row = unwrap<{ team_settings?: unknown } | null>(
      await api.get('nonprofits', nonprofitId, { select: 'team_settings' }),
    );
    const resolved = aiModeFromTeamSettings(row?.team_settings);
    writeCachedWorkspaceAiMode(nonprofitId, resolved);
    return resolved;
  } catch {
    return readCachedWorkspaceAiMode(nonprofitId);
  }
}

export async function savePhilWorkspaceAiMode(
  nonprofitId: string,
  mode: PhilWorkspaceAiMode,
): Promise<PhilWorkspaceAiMode> {
  if (!nonprofitId) throw new Error('A workspace id is required to save AI mode.');
  const row = unwrap<{ team_settings?: unknown } | null>(
    await api.get('nonprofits', nonprofitId, { select: 'team_settings' }),
  );
  const merged = mergeAiModeIntoTeamSettings(row?.team_settings, mode);
  unwrap(await updateNonprofit(nonprofitId, { team_settings: merged }));
  writeCachedWorkspaceAiMode(nonprofitId, mode);
  emitWorkspaceAiModeChanged(nonprofitId);
  return mode;
}

export async function fetchPhilPlainMode(nonprofitId: string | null | undefined): Promise<boolean> {
  const mode = await fetchPhilWorkspaceAiMode(nonprofitId);
  return mode === 'plain';
}

export async function savePhilPlainMode(nonprofitId: string, enabled: boolean): Promise<boolean> {
  if (!nonprofitId) throw new Error('A workspace id is required to save Plain Mode.');
  if (typeof enabled !== 'boolean') {
    throw new Error(`"${String(enabled)}" is not a valid Plain Mode setting.`);
  }
  const row = unwrap<{ team_settings?: unknown } | null>(
    await api.get('nonprofits', nonprofitId, { select: 'team_settings' }),
  );
  const merged = mergePlainModeIntoTeamSettings(row?.team_settings, enabled);
  unwrap(await updateNonprofit(nonprofitId, { team_settings: merged }));
  const mode = aiModeFromTeamSettings(merged);
  writeCachedWorkspaceAiMode(nonprofitId, mode);
  emitWorkspaceAiModeChanged(nonprofitId);
  return enabled;
}

export function readActiveByokWirePayload(nonprofitId?: string | null): PhilLocalByokConfig | null {
  const mode = readCachedWorkspaceAiMode(nonprofitId);
  if (mode !== 'byok' && resolvePhilRuntimeMode() !== 'byok') return null;
  return readLocalByokConfig();
}
