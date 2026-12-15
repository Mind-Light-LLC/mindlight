import { useEffect, useState } from 'react';

export type PhilRuntimeMode = 'off' | 'bedrock' | 'byok' | 'cloud';
export type PhilWorkspaceAiMode = 'managed' | 'byok' | 'mcp_only' | 'plain';
export type PhilByokProviderId = 'anthropic' | 'openai' | 'openrouter';

export interface PhilLocalByokConfig {
  readonly provider: PhilByokProviderId;
  readonly apiKey: string;
  readonly model?: string;
}

export interface WorkspaceAiModeSnapshot {
  readonly mode: PhilWorkspaceAiMode;
  readonly hideInAppChat: boolean;
  readonly customProviderLabel: string | null;
}

export const PHIL_AI_MODE_CHANGED_EVENT = 'ml:phil-ai-mode-changed';
const LOCAL_BYOK_STORAGE_KEY = 'ml_phil_byok_v1';
const LOCAL_AI_MODE_CACHE_PREFIX = 'ml_phil_ai_mode_v1:';

export function emitWorkspaceAiModeChanged(nonprofitId?: string | null): void {
  if (typeof window !== 'undefined' && typeof window.dispatchEvent === 'function') {
    window.dispatchEvent(
      new CustomEvent(PHIL_AI_MODE_CHANGED_EVENT, { detail: { nonprofitId: nonprofitId ?? null } }),
    );
  }
}

export function resolvePhilRuntimeMode(raw?: string | null): PhilRuntimeMode {
  const candidate =
    typeof raw === 'string'
      ? raw
      : ((import.meta as { env?: Record<string, string | undefined> }).env?.VITE_PHIL_MODE ?? '');
  const normalized = candidate.trim().toLowerCase();
  if (normalized === 'off' || normalized === 'plain' || normalized === 'none') return 'off';
  if (normalized === 'bedrock' || normalized === 'aws-bedrock') return 'bedrock';
  if (normalized === 'byok') return 'byok';
  return 'cloud';
}

export function isDeploymentPlainModeLocked(raw?: string | null): boolean {
  return resolvePhilRuntimeMode(raw) === 'off';
}

export function shouldHideInAppPhilChat(
  mode: PhilWorkspaceAiMode,
  envRaw?: string | null,
): boolean {
  if (isDeploymentPlainModeLocked(envRaw)) return true;
  return mode === 'plain' || mode === 'mcp_only';
}

export function resolveAiAwareLandingTab(nonprofitId?: string | null, fallback = 'phil'): string {
  return shouldHideInAppPhilChat(readCachedWorkspaceAiMode(nonprofitId)) ? 'home' : fallback;
}

export function readCachedWorkspaceAiMode(nonprofitId?: string | null): PhilWorkspaceAiMode {
  if (isDeploymentPlainModeLocked()) return 'plain';
  if (!nonprofitId || typeof window === 'undefined') return 'managed';
  try {
    const raw = window.localStorage.getItem(`${LOCAL_AI_MODE_CACHE_PREFIX}${nonprofitId}`);
    if (raw === 'managed' || raw === 'byok' || raw === 'mcp_only' || raw === 'plain') return raw;
  } catch {
    // ignore storage errors
  }
  return 'managed';
}

export function writeCachedWorkspaceAiMode(nonprofitId: string, mode: PhilWorkspaceAiMode): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(`${LOCAL_AI_MODE_CACHE_PREFIX}${nonprofitId}`, mode);
  } catch {
    // ignore storage errors
  }
}

export function readLocalByokConfig(): PhilLocalByokConfig | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(LOCAL_BYOK_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    const provider = parsed.provider;
    const apiKey = typeof parsed.apiKey === 'string' ? parsed.apiKey.trim() : '';
    const model =
      typeof parsed.model === 'string' && parsed.model.trim() ? parsed.model.trim() : undefined;
    if (
      (provider === 'anthropic' || provider === 'openai' || provider === 'openrouter') &&
      apiKey.length >= 12
    ) {
      return { provider, apiKey, ...(model ? { model } : {}) };
    }
  } catch {
    return null;
  }
  return null;
}

export function saveLocalByokConfig(config: PhilLocalByokConfig): void {
  if (typeof window === 'undefined') return;
  const trimmedKey = config.apiKey.trim();
  if (trimmedKey.length < 12) {
    throw new Error('Enter a valid API key (at least 12 characters).');
  }
  const payload: PhilLocalByokConfig = {
    provider: config.provider,
    apiKey: trimmedKey,
    ...(config.model?.trim() ? { model: config.model.trim() } : {}),
  };
  window.localStorage.setItem(LOCAL_BYOK_STORAGE_KEY, JSON.stringify(payload));
  emitWorkspaceAiModeChanged(null);
}

export function clearLocalByokConfig(): void {
  if (typeof window === 'undefined') return;
  window.localStorage.removeItem(LOCAL_BYOK_STORAGE_KEY);
  emitWorkspaceAiModeChanged(null);
}

export function byokProviderDisplayLabel(provider: PhilByokProviderId): string {
  if (provider === 'anthropic') return 'Claude';
  if (provider === 'openai') return 'OpenAI';
  return 'OpenRouter';
}

export function readWorkspaceAiModeSnapshot(nonprofitId?: string | null): WorkspaceAiModeSnapshot {
  const mode = readCachedWorkspaceAiMode(nonprofitId);
  const hideInAppChat = shouldHideInAppPhilChat(mode);
  const byok = mode === 'byok' ? readLocalByokConfig() : null;
  const customProviderLabel = byok ? byokProviderDisplayLabel(byok.provider) : null;
  return { mode, hideInAppChat, customProviderLabel };
}

export function useWorkspaceAiModeRuntime(nonprofitId?: string | null): WorkspaceAiModeSnapshot {
  const [state, setState] = useState<WorkspaceAiModeSnapshot>(() =>
    readWorkspaceAiModeSnapshot(nonprofitId),
  );

  useEffect(() => {
    setState(readWorkspaceAiModeSnapshot(nonprofitId));
    const onChange = () => setState(readWorkspaceAiModeSnapshot(nonprofitId));
    if (typeof window !== 'undefined') {
      window.addEventListener(PHIL_AI_MODE_CHANGED_EVENT, onChange);
    }
    return () => {
      if (typeof window !== 'undefined') {
        window.removeEventListener(PHIL_AI_MODE_CHANGED_EVENT, onChange);
      }
    };
  }, [nonprofitId]);

  return state;
}
