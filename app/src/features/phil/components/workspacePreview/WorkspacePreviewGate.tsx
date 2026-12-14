import React from 'react';
import { useWorkspace } from '@contexts/WorkspaceContext';
import { useOrgFeatureFlag } from '@features/feature-flags';
import type { PhilV3Card } from '@/types/philV3Envelope';
import type { TaskActionV1 } from '../../lam';
import { readWorkspacePreview } from './workspacePreviewModel';

const LazyPhilWorkspacePreviewCard = React.lazy(() =>
  // eslint-disable-next-line no-restricted-syntax -- the preview card loads only when a workspace preview is in the thread
  import('./PhilWorkspacePreviewCard').then((m) => ({ default: m.PhilWorkspacePreviewCard })),
);

/**
 * Card lane 4 (thread 8): a `workspace_preview` card renders the in-chat preview
 * only when `phil.workspace_preview` is on for this organization and the card
 * carries a readable preview. Otherwise it renders `fallback`, the generic card
 * exactly as before, so with the flag off nothing changes.
 */
export interface WorkspacePreviewGateProps {
  card: PhilV3Card;
  allowApply: boolean;
  onNavigate?: (action: TaskActionV1, card: PhilV3Card) => void | Promise<void>;
  fallback: React.ReactNode;
}

export function WorkspacePreviewGate({
  card,
  allowApply,
  onNavigate,
  fallback,
}: WorkspacePreviewGateProps) {
  const ws = useWorkspace() as { nonprofitId?: string } | undefined;
  const flagOn = useOrgFeatureFlag('phil.workspace_preview', ws?.nonprofitId ?? null);
  const model = React.useMemo(() => readWorkspacePreview(card), [card]);
  if (!flagOn || !model || !ws?.nonprofitId) return <>{fallback}</>;
  return (
    <React.Suspense fallback={null}>
      <LazyPhilWorkspacePreviewCard
        card={card}
        model={model}
        allowApply={allowApply}
        onNavigate={onNavigate}
      />
    </React.Suspense>
  );
}
