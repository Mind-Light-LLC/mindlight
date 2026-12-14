import { MlGlassPanel } from '@components/ui';

import type { PhilProgramArtifactDraftV1 } from '../types';
import { PhilCanvasGoToTabLink } from './PhilCanvasGoToTabLink';
import { PhilArtifactApprovalStrip } from './PhilArtifactApprovalStrip';
import { usePhilArtifactApproval } from '../hooks/usePhilArtifactApproval';

export type PhilCanvasProgramArtifactSummaryProps = {
  draft: PhilProgramArtifactDraftV1;
  nonprofitId?: string | null;
};

/** Canvas summary for `generate_program_artifact` — full edit lives in program workspace. */
export function PhilCanvasProgramArtifactSummary({
  draft,
  nonprofitId,
}: PhilCanvasProgramArtifactSummaryProps) {
  const sections = draft.content?.sections?.slice(0, 6) ?? [];
  const typeLabel = draft.artifactType.replace(/_/g, ' ');
  const approval = usePhilArtifactApproval({
    nonprofitId,
    draftKind: 'programArtifact',
    lifecycleState: draft.lifecycleState,
  });

  if (approval.dismissed) return null;

  return (
    <MlGlassPanel
      variant="panel"
      data-testid="phil-canvas-program-artifact"
      style={{ padding: '0.85rem' }}
    >
      <div style={{ display: 'grid', gap: '0.65rem' }}>
        <div
          style={{
            fontSize: '1rem',
            fontWeight: 900,
            color: 'var(--ml-color-text-primary, #111827)',
          }}
        >
          {draft.title}
        </div>
        <div
          style={{
            fontSize: '0.72rem',
            fontWeight: 700,
            color: 'var(--ml-color-text-primary, #8B6C2F)',
            textTransform: 'capitalize',
          }}
        >
          {typeLabel}
          {draft.lifecycleState ? ` · ${draft.lifecycleState}` : ''}
        </div>
        {sections.length > 0 ? (
          <ul
            style={{
              margin: 0,
              paddingLeft: '1.1rem',
              fontSize: '0.8rem',
              lineHeight: 1.55,
              color: 'var(--ml-color-text-primary, #4B5563)',
            }}
          >
            {sections.map((sec) => (
              <li key={sec.id}>{sec.heading}</li>
            ))}
          </ul>
        ) : (
          <div
            style={{
              fontSize: '0.8rem',
              color: 'var(--ml-color-text-primary, #6B7280)',
            }}
          >
            Section outline will appear in program workspace.
          </div>
        )}
        <PhilCanvasGoToTabLink modeKey="programs" label="Open in Programs" />
        <PhilArtifactApprovalStrip
          showApprove={false}
          busy={approval.busy}
          error={approval.error}
          onDismiss={approval.onDismiss}
        />
      </div>
    </MlGlassPanel>
  );
}
