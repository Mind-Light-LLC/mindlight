/**
 * Dashboard Phil turn classification. After the v1/v2 -> v3 cutover there is a
 * single runtime path (`v3`); the v2 / tactical-job / tactical-sync branches
 * were removed. Kept as a thin seam so telemetry + the runtime-meta envelope
 * field stay stable for analytics and support.
 */

export type PhilDashboardRuntimePath = 'phil' | 'v3';

export type PhilDashboardRuntimePathDecision = {
  path: PhilDashboardRuntimePath;
  /** Stable machine-readable reason for analytics / support. */
  reason: string;
};

export function decidePhilDashboardRuntimePath(): PhilDashboardRuntimePathDecision {
  return { path: 'phil', reason: 'phil_single_runtime' };
}

/** Ephemeral meta merged onto tactical responses for telemetry (not persisted on messages). */
export type PhilTurnRuntimeMetaV1 = {
  runtime_path: PhilDashboardRuntimePath;
  runtime_path_reason: string;
  has_attachment: boolean;
  attachment_kinds: string[];
};

const PHIL_RUNTIME_META_KEY = '_philRuntimeMeta';

export function attachPhilTurnRuntimeMeta(
  response: Record<string, unknown>,
  decision: PhilDashboardRuntimePathDecision,
  attachmentKinds: string[],
): Record<string, unknown> {
  const meta: PhilTurnRuntimeMetaV1 = {
    runtime_path: decision.path,
    runtime_path_reason: decision.reason,
    has_attachment: attachmentKinds.length > 0,
    attachment_kinds: attachmentKinds,
  };
  return { ...response, [PHIL_RUNTIME_META_KEY]: meta };
}

export function readPhilTurnRuntimeMeta(
  response: Record<string, unknown> | null | undefined,
): PhilTurnRuntimeMetaV1 | null {
  if (!response || typeof response !== 'object') return null;
  const raw = response[PHIL_RUNTIME_META_KEY];
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const r = raw as Record<string, unknown>;
  const path = r.runtime_path;
  if (path !== 'phil' && path !== 'v3') return null;
  return {
    runtime_path: path,
    runtime_path_reason: typeof r.runtime_path_reason === 'string' ? r.runtime_path_reason : '',
    has_attachment: Boolean(r.has_attachment),
    attachment_kinds: Array.isArray(r.attachment_kinds)
      ? r.attachment_kinds.filter((k): k is string => typeof k === 'string')
      : [],
  };
}

export function logPhilRuntimePathDecision(
  decision: PhilDashboardRuntimePathDecision,
  correlationId: string | null | undefined,
  artifactKinds?: string[],
): void {
  try {
    if (!import.meta.env?.DEV) return;
  } catch {
    return;
  }
  console.info('[Phil] runtime_path', {
    ...decision,
    correlationId: correlationId ?? null,
    artifactKinds: artifactKinds ?? [],
  });
}
