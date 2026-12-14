import { api } from '../client';
import { raceWithTimeout } from '@lib/boundedWait';

const RECOVERY_TIMEOUT_MS = 2_000;

export type OnboardingRunStage = 'provisioning' | 'access_pending';

export interface OnboardingRun<TPayload = Record<string, unknown>> {
  id: string;
  stage: OnboardingRunStage;
  nonprofit_id: string | null;
  payload: TPayload;
  updated_at: string;
  expires_at: string;
}

export interface OnboardingApprovalReceipt {
  id: string;
  source_kind: 'join_request' | 'nonprofit_claim';
  source_id: string;
  nonprofit_id: string | null;
  decision: 'approved' | 'rejected';
  reviewer_display_name: string | null;
  decided_at: string;
}

async function currentUserId(): Promise<string | null> {
  const auth = await api.supabase.auth.getUser();
  return auth.data.user?.id ?? null;
}

export const onboardingRecoveryApi = {
  async saveRun(input: {
    stage: OnboardingRunStage;
    nonprofitId?: string | null;
    payload: object;
  }): Promise<{ ok: boolean; error?: string }> {
    const userId = await currentUserId();
    if (!userId) return { ok: false, error: 'no session' };

    const expiresAt = new Date(Date.now() + 30 * 24 * 60 * 60 * 1_000).toISOString();
    const operation = api.upsert(
      'onboarding_runs',
      {
        user_id: userId,
        tenant_id: userId,
        stage: input.stage,
        nonprofit_id: input.nonprofitId ?? null,
        payload: input.payload,
        updated_at: new Date().toISOString(),
        expires_at: expiresAt,
        completed_at: null,
      },
      { onConflict: 'user_id' },
    );
    const result = await raceWithTimeout(Promise.resolve(operation), RECOVERY_TIMEOUT_MS, () => ({
      data: null,
      error: new Error('onboarding recovery save timed out'),
    }));
    return result.error
      ? { ok: false, error: result.error instanceof Error ? result.error.message : 'save failed' }
      : { ok: true };
  },

  async loadActiveRun<TPayload>(): Promise<{
    data: OnboardingRun<TPayload> | null;
    error: Error | null;
  }> {
    if (!(await currentUserId())) return { data: null, error: null };
    const result = await api.list(
      'onboarding_runs',
      { completed_at: { is: null } },
      {
        select: 'id, stage, nonprofit_id, payload, updated_at, expires_at',
        orderBy: 'updated_at',
        ascending: false,
        limit: 1,
      },
    );
    return {
      data: (result.data[0] as OnboardingRun<TPayload> | undefined) ?? null,
      error: (result.error as Error) ?? null,
    };
  },

  async completeRun(): Promise<{ error: Error | null }> {
    const userId = await currentUserId();
    if (!userId) return { error: new Error('no session') };
    const { error } = await api.updateWhere(
      'onboarding_runs',
      { user_id: userId },
      { completed_at: new Date().toISOString(), updated_at: new Date().toISOString() },
    );
    return { error: (error as Error) ?? null };
  },

  async latestReceipt(nonprofitId?: string | null): Promise<{
    data: OnboardingApprovalReceipt | null;
    error: Error | null;
  }> {
    const filters = nonprofitId ? { nonprofit_id: nonprofitId } : {};
    const result = await api.list('onboarding_approval_receipts', filters, {
      select:
        'id, source_kind, source_id, nonprofit_id, decision, reviewer_display_name, decided_at',
      orderBy: 'decided_at',
      ascending: false,
      limit: 1,
    });
    return {
      data: (result.data[0] as OnboardingApprovalReceipt | undefined) ?? null,
      error: (result.error as Error) ?? null,
    };
  },
};
