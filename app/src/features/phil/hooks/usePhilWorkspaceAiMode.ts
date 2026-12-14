import { useEffect, useState } from 'react';
import {
  byokProviderDisplayLabel,
  fetchPhilWorkspaceAiMode,
  PHIL_AI_MODE_CHANGED_EVENT,
  readCachedWorkspaceAiMode,
  readLocalByokConfig,
  shouldHideInAppPhilChat,
  type PhilWorkspaceAiMode,
} from '@api';

export interface WorkspaceAiModeRuntimeState {
  readonly mode: PhilWorkspaceAiMode;
  readonly hideInAppChat: boolean;
  readonly customProviderLabel: string | null;
}

function snapshotState(
  nonprofitId?: string | null,
  overrideMode?: PhilWorkspaceAiMode,
): WorkspaceAiModeRuntimeState {
  const mode = overrideMode ?? readCachedWorkspaceAiMode(nonprofitId);
  const hideInAppChat = shouldHideInAppPhilChat(mode);
  const byok = mode === 'byok' ? readLocalByokConfig() : null;
  const customProviderLabel = byok ? byokProviderDisplayLabel(byok.provider) : null;
  return { mode, hideInAppChat, customProviderLabel };
}

export function usePhilWorkspaceAiMode(nonprofitId?: string | null): WorkspaceAiModeRuntimeState {
  const [state, setState] = useState<WorkspaceAiModeRuntimeState>(() => snapshotState(nonprofitId));

  useEffect(() => {
    let cancelled = false;
    setState(snapshotState(nonprofitId));
    if (nonprofitId) {
      void fetchPhilWorkspaceAiMode(nonprofitId).then((loaded) => {
        if (!cancelled) setState(snapshotState(nonprofitId, loaded));
      });
    }

    const handleChange = () => {
      if (!cancelled) setState(snapshotState(nonprofitId));
    };
    if (typeof window !== 'undefined') {
      window.addEventListener(PHIL_AI_MODE_CHANGED_EVENT, handleChange);
    }
    return () => {
      cancelled = true;
      if (typeof window !== 'undefined') {
        window.removeEventListener(PHIL_AI_MODE_CHANGED_EVENT, handleChange);
      }
    };
  }, [nonprofitId]);

  return state;
}
