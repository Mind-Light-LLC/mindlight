import type { PhilThinkingStep } from '../types';

/** Maps Edge `metadata.currentPhase` to user-facing labels (aligned with operator pipeline). */
export const PHIL_RUN_PHASE_LABEL: Record<string, string> = {
  routing: 'Routed to operator pipeline',
  partner_prefetch: 'Loading partner and public data',
  understand: 'Understanding your request',
  plan: 'Planning the response',
  materialize: 'Grounding in workspace data',
  completed: 'Run completed',
  failed: 'Run stopped',
};

export function extractPhilRunLiveActivityLine(
  row: Record<string, unknown> | null | undefined,
): string | null {
  if (!row) return null;
  const meta =
    row.metadata && typeof row.metadata === 'object'
      ? (row.metadata as Record<string, unknown>)
      : {};
  const la = meta.liveActivity;
  if (!la || typeof la !== 'object') return null;
  const line = (la as { line?: unknown }).line;
  return typeof line === 'string' && line.trim() ? line.trim() : null;
}

/**
 * Builds the cursor-style step list shown while a tactical run is in progress,
 * from a `phil_assistant_runs` row (Realtime payload or REST poll).
 */
export function buildPhilThinkingStepsFromAssistantRunRow(
  row: Record<string, unknown> | null | undefined,
): PhilThinkingStep[] | null {
  if (!row) return null;
  const status = String(row.run_status || '');
  if (status === 'completed' || status === 'failed') return null;

  const meta =
    row.metadata && typeof row.metadata === 'object'
      ? (row.metadata as Record<string, unknown>)
      : {};
  const currentPhase = typeof meta.currentPhase === 'string' ? meta.currentPhase : 'routing';
  const phaseLog = Array.isArray(meta.phaseLog) ? (meta.phaseLog as string[]).filter(Boolean) : [];
  const currentLabel = PHIL_RUN_PHASE_LABEL[currentPhase] || currentPhase;

  return [
    ...phaseLog.map((line, i) => ({
      key: `log-${i}`,
      label: line,
      status: 'done' as const,
    })),
    {
      key: 'current',
      label: currentLabel,
      status: 'active' as const,
    },
  ];
}

export function philAssistantRunProgressFingerprint(
  row: Record<string, unknown> | null | undefined,
): string | null {
  if (!row) return null;
  const meta =
    row.metadata && typeof row.metadata === 'object'
      ? (row.metadata as Record<string, unknown>)
      : {};
  const phase = typeof meta.currentPhase === 'string' ? meta.currentPhase : '';
  const log = Array.isArray(meta.phaseLog) ? (meta.phaseLog as unknown[]).length : 0;
  const updated = typeof meta.updatedAt === 'string' ? meta.updatedAt : '';
  const status = String(row.run_status || '');
  const liveLine = extractPhilRunLiveActivityLine(row);
  const liveAt =
    row.metadata &&
    typeof row.metadata === 'object' &&
    (row.metadata as Record<string, unknown>).liveActivity &&
    typeof (row.metadata as Record<string, unknown>).liveActivity === 'object'
      ? String(
          ((row.metadata as Record<string, unknown>).liveActivity as { at?: string })?.at || '',
        )
      : '';
  return `${status}|${phase}|${log}|${updated}|${liveLine}|${liveAt}`;
}
