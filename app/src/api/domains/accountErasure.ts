/**
 * Account erasure API — the browser entry point to the right-to-erasure flow.
 *
 * A thin wrapper over the `account-erasure` Edge function's `request` action
 * (docs/engineering/ACCOUNT_ERASURE_SPEC.md). The function authorizes the call
 * from the caller's own session (auth.uid()); this client never passes a user
 * id, so a user can only ever request erasure of their own account. The heavy
 * work (the ordered purge) runs later in the service-role worker, not here.
 */

import api from '@api/client';

export interface ErasureRequestResult {
  requestId: number;
  status: string;
  /** ISO timestamp: when the erasure SLA is due. */
  slaDeadline: string;
  /** Workspace ids whose ownership will be handed off before deletion. */
  willReassign: string[];
}

export const accountErasureApi = {
  /**
   * File an erasure request for the signed-in user's own account. Resolves with
   * an error when the account cannot be erased yet (e.g. the user is the only
   * administrator of a workspace); the error message names the blocking
   * workspaces so the UI can tell the user what to transfer first.
   */
  requestErasure: async (
    reason?: string,
  ): Promise<{ data: ErasureRequestResult | null; error: Error | null }> => {
    const { data, error } = await api.invoke('account-erasure', {
      action: 'request',
      reason: reason ?? null,
    });
    return { data: (data as ErasureRequestResult | null) ?? null, error };
  },
};
