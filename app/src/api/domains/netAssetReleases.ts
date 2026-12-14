import api, { type ApiResponse } from '@api/client';
import type { Database } from '@/types/supabase';

export type NetAssetReleaseSatisfaction =
  'time' | 'purpose' | 'time_and_purpose' | 'perpetual_spending_policy';

export type NetAssetReleaseRow = Database['public']['Tables']['net_asset_releases']['Row'];

export interface RecordNetAssetReleaseParams {
  nonprofitId: string;
  fundId: string;
  amount: number;
  releasedOn: string;
  satisfiedBy: NetAssetReleaseSatisfaction;
  note?: string | null;
}

/**
 * Governed restriction release writer for `public.net_asset_releases` (ASC 958).
 *
 * Browser roles hold SELECT-only RLS on `public.net_asset_releases`. Recording a
 * release goes through `public.record_net_asset_release`, which checks
 * `feature:financial_command_center`, refuses closed or locked fiscal periods,
 * locks the active `public.nonprofit_funds` row `FOR UPDATE`, enforces perpetual
 * endowment spending-policy rules and the remaining restricted balance ceiling,
 * and emits a tamper-evident audit receipt via `audit_finance_net_asset_releases`.
 */
export const netAssetReleasesApi = {
  recordNetAssetRelease: (
    params: RecordNetAssetReleaseParams,
  ): Promise<ApiResponse<NetAssetReleaseRow>> => {
    const trimmedNote = typeof params.note === 'string' ? params.note.trim() : '';
    return api.rpc('record_net_asset_release', {
      p_nonprofit_id: params.nonprofitId,
      p_fund_id: params.fundId,
      p_amount: params.amount,
      p_released_on: params.releasedOn,
      p_satisfied_by: params.satisfiedBy,
      p_note: trimmedNote.length > 0 ? trimmedNote : null,
    });
  },
};
