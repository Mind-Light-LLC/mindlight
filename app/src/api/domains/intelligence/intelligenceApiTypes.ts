/** Lazy self-reference for composed `intelligenceApi` methods. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type IntelligenceApiGetter = () => Record<string, any>;

/** Organization-level Phil guardrails posture returned by `phil-ops` (`guardrails-get` / `guardrails-set`). */
export type PhilGuardrailsState = {
  paused: boolean;
  pauseReason: string | null;
  pausedBy: string | null;
  pausedAt: string | null;
  autoEnabled: boolean;
  autoMaxAmountCents: number;
  allowExternalSendAuto: boolean;
  updatedAt: string | null;
};

export type UpdatePhilGuardrailsInput = {
  nonprofitId: string;
  paused?: boolean;
  pauseReason?: string | null;
  autoEnabled?: boolean;
  autoMaxAmountCents?: number;
  allowExternalSendAuto?: boolean;
};

export type CancelPhilJobInput = {
  nonprofitId: string;
  jobId?: string;
  actorId?: string;
  reason?: string | null;
};

export type CancelPhilJobReceipt = {
  ok: true;
  jobId: string | null;
  actorId: string | null;
  status: 'cancelled' | 'stopped';
  updatedAt: string | null;
};
