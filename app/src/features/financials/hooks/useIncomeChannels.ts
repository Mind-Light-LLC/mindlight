import { useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import { financialsApi, listDonorPledges } from '@api';

import {
  buildIncomeChannels,
  type IncomeChannel,
  type IncomeDonationLike,
  type IncomeGrantTotals,
} from '../tabs/income/income-channels/incomeChannelModel';

/**
 * The three inflows Money In could not see.
 *
 * Donations and grants were already loaded by `useFinancialsLogic`. Pledges,
 * event revenue and contributed inventory were not read anywhere on this tab,
 * which is most of why an organization funded by promises, galas and donated
 * goods saw an empty screen. All three tables were confirmed live on
 * 2026-08-25 (`pledges`, `event_revenue`, `contributed_inventory`).
 *
 * Every read fails soft and reports it. A channel that could not be loaded must
 * not render as an empty one: that is the difference between "you have none"
 * and "we could not look", and only the second is ever our fault to admit.
 */

export interface UseIncomeChannelsInput {
  nonprofitId?: string | null;
  donations: IncomeDonationLike[];
  grantTotals?: IncomeGrantTotals | null;
  onlineConnected?: boolean;
  platformConnected?: boolean;
}

export interface UseIncomeChannelsResult {
  channels: IncomeChannel[];
  /** True when at least one supporting read failed. */
  readFailed: boolean;
}

const STALE_MS = 5 * 60 * 1000;

export const useIncomeChannels = ({
  nonprofitId,
  donations,
  grantTotals,
  onlineConnected,
  platformConnected,
}: UseIncomeChannelsInput): UseIncomeChannelsResult => {
  const enabled = Boolean(nonprofitId);

  const pledges = useQuery({
    queryKey: ['financials', 'income-channels', 'pledges', nonprofitId],
    queryFn: async () => {
      const { data, error } = await listDonorPledges(nonprofitId as string);
      if (error) throw error;
      return data ?? [];
    },
    enabled,
    staleTime: STALE_MS,
    retry: false,
  });

  const eventRevenue = useQuery({
    queryKey: ['financials', 'income-channels', 'event-revenue', nonprofitId],
    queryFn: async () => {
      const { data, error } = await financialsApi.listEventRevenue(nonprofitId as string);
      if (error) throw error;
      return (data ?? []) as Array<{ revenue?: number | null }>;
    },
    enabled,
    staleTime: STALE_MS,
    retry: false,
  });

  const inventory = useQuery({
    queryKey: ['financials', 'income-channels', 'contributed-inventory', nonprofitId],
    queryFn: async () => {
      const { data, error } = await financialsApi.listContributedInventory(nonprofitId as string);
      if (error) throw error;
      return (data ?? []) as Array<{ total_value?: number | null }>;
    },
    enabled,
    staleTime: STALE_MS,
    retry: false,
  });

  const channels = useMemo(
    () =>
      buildIncomeChannels({
        donations,
        grantTotals,
        pledges: pledges.data ?? [],
        eventRevenue: eventRevenue.data ?? [],
        contributedInventory: inventory.data ?? [],
        onlineConnected,
        platformConnected,
      }),
    [
      donations,
      grantTotals,
      pledges.data,
      eventRevenue.data,
      inventory.data,
      onlineConnected,
      platformConnected,
    ],
  );

  return {
    channels,
    readFailed: Boolean(pledges.isError || eventRevenue.isError || inventory.isError),
  };
};
