/**
 * @module features/settings/giving/useConnectStatus
 *
 * Live Stripe Connect status for Settings > Giving. Before 2026-10-08 only
 * Finances > Payouts called `connect-account-status`, so an org that finished
 * Stripe onboarding and came back to Giving still read "Payouts not set up"
 * until a webhook arrived, and the donations switch stayed hidden. The read
 * also re-syncs `nonprofits.charges_enabled` server-side.
 *
 * Billing admins only (the action enforces it), so the query is off for anyone
 * who cannot manage the org.
 */
import { useQuery } from '@tanstack/react-query';
import { financialsApi } from '@api';
import type { ConnectStatusResult } from './connectStatusModel';

export function useConnectStatus(nonprofitId: string | null, enabled: boolean) {
  return useQuery({
    queryKey: ['settings', 'giving', 'connect-account-status', nonprofitId],
    queryFn: async (): Promise<ConnectStatusResult> => {
      const { data, error } = await financialsApi.getStripeConnectStatus({ nonprofitId });
      if (error) throw error;
      return (data ?? { connected: false }) as ConnectStatusResult;
    },
    enabled: Boolean(nonprofitId) && enabled,
    retry: false,
    staleTime: 30 * 1000,
    refetchOnWindowFocus: true,
  });
}
