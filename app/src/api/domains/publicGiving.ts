import api from '@api/client';

/** Gift cadence offered on public giving surfaces. Mirrors the Edge allowlist. */
export type GivingInterval = 'once' | 'monthly' | 'quarterly' | 'yearly';

export const GIVING_INTERVALS: readonly GivingInterval[] = [
  'once',
  'monthly',
  'quarterly',
  'yearly',
];

/**
 * Anonymous-safe public giving — Edge function `donate-public` (verify_jwt=false).
 */
export const publicGivingApi = {
  fetchContext: (params: { nonprofitId: string; campaignId: string; layout?: string }) =>
    api.invoke('donate-public', {
      action: 'public-giving-context',
      nonprofitId: params.nonprofitId,
      campaignId: params.campaignId,
      ...(params.layout ? { layout: params.layout } : {}),
    }),

  createPublicCheckout: (params: {
    nonprofitId: string;
    campaignId: string;
    amount: number;
    hostedGivingBaseUrl: string;
    donorEmail?: string;
    donorName?: string;
    givingSurface?: 'hosted' | 'embed';
    layoutVariant?: string;
    campaignEntitySig?: string;
    interval?: GivingInterval;
  }) =>
    api.invoke('donate-public', {
      action: 'public-donation-checkout',
      nonprofitId: params.nonprofitId,
      campaignId: params.campaignId,
      amount: params.amount,
      hostedGivingBaseUrl: params.hostedGivingBaseUrl,
      donorEmail: params.donorEmail,
      donorName: params.donorName,
      givingSurface: params.givingSurface ?? 'hosted',
      layoutVariant: params.layoutVariant,
      campaignEntitySig: params.campaignEntitySig,
      interval: params.interval ?? 'once',
    }),
};
