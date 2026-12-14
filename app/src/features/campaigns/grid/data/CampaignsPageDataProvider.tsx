/**
 * One read for every card on the Campaigns card page. The provider calls today's hooks once
 * (`useCampaigns` for campaigns, gifts and grant applications, `usePledges` for pledges), as
 * `CampaignsView` calls them, plus the `campaign_totals` view the api keeps for campaign
 * money. Cards read the result through `useCampaignsPageData`. It writes nothing.
 */
import { createContext, useContext, type ReactNode } from 'react';
import { useQuery } from '@tanstack/react-query';
import { campaignsApi } from '@api';
import { usePledges } from '@hooks/usePledges';
import { queryKeys } from '@lib/queryKeys';
import { useCampaigns } from '../../hooks/useCampaigns';
import {
  cardCampaigns,
  giftTotalsOf,
  readOf,
  shownCampaign,
  type CampaignsPageData,
} from './campaignsPageData';

const CampaignsPageDataContext = createContext<CampaignsPageData | null>(null);

/** Hands cards a value built elsewhere: a fixture, a preview, or a page that borrows a card. */
export function CampaignsPageDataValue(props: { value: CampaignsPageData; children: ReactNode }) {
  return (
    <CampaignsPageDataContext.Provider value={props.value}>
      {props.children}
    </CampaignsPageDataContext.Provider>
  );
}

/** What every Campaigns card reads. Throws outside a provider, which is a wiring mistake. */
export function useCampaignsPageData(): CampaignsPageData {
  const value = useContext(CampaignsPageDataContext);
  if (!value) throw new Error('useCampaignsPageData needs a CampaignsPageDataProvider above it.');
  return value;
}

const NO_TOTALS: CampaignsPageData['giftTotals'] = {};

/** Gifts per campaign. A failed read throws, so the page can tell it from "no gifts". */
async function readGiftTotals(nonprofitId: string): Promise<CampaignsPageData['giftTotals']> {
  const { data, error } = await campaignsApi.derivedTotals(nonprofitId);
  if (error) throw new Error(error instanceof Error ? error.message : String(error));
  return giftTotalsOf(data);
}

interface ProviderProps {
  /** The open organization. */
  nonprofitId: string;
  /** The organization's plan, which today's campaigns hook takes for its create limit. */
  planType?: string;
  /** The campaign the cards show. Left out, the newest active one, else the newest. */
  campaignId?: string | null;
  children: ReactNode;
}

export function CampaignsPageDataProvider({
  nonprofitId,
  planType = 'free',
  campaignId = null,
  children,
}: ProviderProps) {
  const today = useCampaigns(nonprofitId, planType);
  const pledged = usePledges(nonprofitId);
  // Under the campaigns key, so whatever refreshes today's campaign list refreshes this too.
  const totals = useQuery({
    queryKey: [...queryKeys.campaigns.list(nonprofitId), 'gift-totals'],
    queryFn: () => readGiftTotals(nonprofitId),
    enabled: Boolean(nonprofitId),
    staleTime: 5 * 60 * 1000,
  });

  const campaigns = cardCampaigns(today.campaigns);
  const value: CampaignsPageData = {
    nonprofitId,
    campaigns,
    campaign: shownCampaign(campaigns, campaignId),
    giftTotals: totals.data ?? NO_TOTALS,
    pledges: pledged.pledges,
    prospects: null,
    phaseId: null,
    reads: {
      campaigns: readOf(today.loading, today.error),
      pledges: readOf(pledged.loading, pledged.error),
      giftTotals: readOf(totals.isLoading, totals.error ? totals.error.message : null),
    },
    retry: () => {
      today.refetch();
      void totals.refetch();
    },
  };
  return <CampaignsPageDataValue value={value}>{children}</CampaignsPageDataValue>;
}
