/**
 * What every card on the Campaigns card page reads, and the pure folds that build it from
 * today's hooks. Types and folds only, so face models and their tests never load React or
 * the network. `CampaignsPageDataProvider.tsx` fills it; `campaignsPageFixture.ts` fakes it.
 */
import {
  normalizeCampaignName,
  type CampaignPledgeLike,
} from '../../quiet-phase-dashboard/leadGift';
import type { CampaignProspectLike } from '../../quiet-phase-dashboard/prospects';

/** Where one read stands, with its own message when it failed. */
export interface CampaignsRead {
  state: 'loading' | 'failed' | 'ready';
  error: string | null;
}

/**
 * One state per read: campaigns (with gifts and grant applications, by `useCampaigns`),
 * pledges (`usePledges`), and gifts counted per campaign (the `campaign_totals` view).
 */
export type CampaignsPageReads = Record<'campaigns' | 'pledges' | 'giftTotals', CampaignsRead>;

/** The one saved case draft. The record keeps no draft number and no sign-off. */
export type CampaignDocument = { words: number; savedAt: string | null };

/** A campaign as the cards read it. */
export interface CampaignsPageCampaign {
  id: string;
  name: string;
  status: string | null;
  /** Null when the record holds no goal above zero. Never read as $0. */
  goal: number | null;
  startDate: string | null;
  endDate: string | null;
  /** Null when no case document has been saved. */
  document: CampaignDocument | null;
}

/** Gifts attributed to one campaign through `donations.campaign_id`. */
export type CampaignGiftTotals = { received: number; gifts: number };

/** A pledge as the cards read it: the lead gift model's fields, and what has arrived. */
export interface CampaignPledge extends CampaignPledgeLike {
  received_amount?: number | null;
}

export interface CampaignsPageData {
  nonprofitId: string;
  /** Every campaign on record, newest first. Campaigns invented from gift labels are dropped. */
  campaigns: CampaignsPageCampaign[];
  /** The campaign every card shows (`shownCampaign`). Null when there is none. */
  campaign: CampaignsPageCampaign | null;
  /** By campaign id. A campaign left out has no total the page could read. */
  giftTotals: Readonly<Record<string, CampaignGiftTotals>>;
  pledges: CampaignPledge[];
  /** Null: no surface records a prospect today. An empty list would claim there are none. */
  prospects: CampaignProspectLike[] | null;
  /** The shown campaign's phase, a `DEFAULT_PHASES` id. Null: the record does not hold it. */
  phaseId: string | null;
  reads: CampaignsPageReads;
  /** Reads campaigns and gift totals again. The pledge read has no retry yet. */
  retry: () => void;
}

/** A pledge nobody is waiting on any more: the closed set `leadGift.ts` uses. */
const CLOSED = new Set(['cancelled', 'written_off']);

/** One read's state from a hook's own loading flag and message. A message wins. */
export function readOf(loading: boolean, error: string | null | undefined): CampaignsRead {
  if (error) return { state: 'failed', error };
  return { state: loading ? 'loading' : 'ready', error: null };
}

const text = (value: unknown): string | null =>
  typeof value === 'string' && value.trim() !== '' ? value : null;

/** A dollar amount or a count the record holds: finite and not negative. Otherwise null. */
function held(value: unknown): number | null {
  if (value === null || value === undefined || value === '') return null;
  const amount = Number(value);
  return Number.isFinite(amount) && amount >= 0 ? amount : null;
}

function documentOf(value: unknown): CampaignDocument | null {
  if (typeof value !== 'object' || value === null) return null;
  const { html, word_count, updated_at } = value as Record<string, unknown>;
  const words = held(word_count) ?? 0;
  return text(html) || words > 0 ? { words, savedAt: text(updated_at) } : null;
}

function campaignOf(row: unknown): CampaignsPageCampaign | null {
  if (typeof row !== 'object' || row === null) return null;
  const record = row as Record<string, unknown>;
  const id = typeof record.id === 'number' ? String(record.id) : text(record.id);
  const name = text(record.name);
  // `useCampaigns` invents a campaign per gift label, with a goal of 1.5 times its gifts.
  if (!id || !name || record.isGenerated === true) return null;
  return {
    id,
    name: name.trim(),
    status: text(record.status),
    goal: held(record.goal) || null,
    startDate: text(record.start_date),
    endDate: text(record.end_date),
    document: documentOf(record.document_content),
  };
}

/** Today's campaign rows, typed. A row with no id or no name is not one a card can name. */
export function cardCampaigns(rows: unknown): CampaignsPageCampaign[] {
  if (!Array.isArray(rows)) return [];
  return rows.map(campaignOf).filter((row): row is CampaignsPageCampaign => row !== null);
}

/** The campaign the cards show: the one asked for, else the newest active, else the newest. */
export function shownCampaign(
  campaigns: readonly CampaignsPageCampaign[],
  campaignId?: string | null,
): CampaignsPageCampaign | null {
  const asked = campaigns.find((campaign) => campaign.id === campaignId);
  return asked ?? campaigns.find((campaign) => campaign.status === 'active') ?? campaigns[0] ?? null;
}

/** `campaign_totals` rows by campaign id. A row missing either figure is left out, not zeroed. */
export function giftTotalsOf(rows: unknown): Record<string, CampaignGiftTotals> {
  const totals: Record<string, CampaignGiftTotals> = {};
  for (const row of Array.isArray(rows) ? rows : []) {
    const { campaign_id, raised_derived, gifts_count } = (row ?? {}) as Record<string, unknown>;
    const [id, received, gifts] = [text(campaign_id), held(raised_derived), held(gifts_count)];
    if (id && received !== null && gifts !== null) totals[id] = { received, gifts };
  }
  return totals;
}

/** Open pledges naming one campaign, largest first, with their sum and what has arrived. */
export interface CampaignCommitments {
  amounts: number[];
  promised: number;
  paid: number;
  /** Open pledges that name no campaign at all, which no campaign can count. */
  unattributedCount: number;
}

/** By `leadGift.ts`'s rule: names match trimmed and case-folded, and none is assumed. */
export function commitmentsFor(
  pledges: readonly CampaignPledge[],
  campaignName: string,
): CampaignCommitments {
  const open = pledges.filter((pledge) => !CLOSED.has(pledge.status ?? ''));
  const named = (name: string) =>
    open.filter((pledge) => normalizeCampaignName(pledge.campaign) === name);
  const wanted = normalizeCampaignName(campaignName);
  const mine = (wanted === '' ? [] : named(wanted))
    .map((pledge) => {
      const amount = held(pledge.total_amount) ?? 0;
      return { amount, paid: Math.min(amount, held(pledge.received_amount) ?? 0) };
    })
    .sort((a, b) => b.amount - a.amount);
  return {
    amounts: mine.map((pledge) => pledge.amount),
    promised: mine.reduce((sum, pledge) => sum + pledge.amount, 0),
    paid: mine.reduce((sum, pledge) => sum + pledge.paid, 0),
    unattributedCount: named('').length,
  };
}

/**
 * A whole page of data with nothing read, for tests and a preview page: an active campaign
 * with a goal, gifts, pledges and a saved case document, and a newer draft with none of
 * them. Every read is ready; prospects and the phase are absent, as in the record today.
 */
const BARE = { goal: null, startDate: null, endDate: null, document: null };

function campaigns(): CampaignsPageCampaign[] {
  return [
    // Newest first, as today's read orders them. No goal, dates, gifts or document yet.
    { id: 'camp-winter', name: 'Winter Appeal', status: 'draft', ...BARE },
    {
      id: 'camp-stage',
      name: 'Stage Door',
      status: 'active',
      goal: 1_200_000,
      startDate: '2026-02-01',
      endDate: '2028-07-31',
      document: { words: 1840, savedAt: '2026-11-10T17:00:00Z' },
    },
  ];
}

const pledge = (campaign: string | null, status: string, total: number, received = 0) =>
  ({ campaign, status, total_amount: total, received_amount: received }) as CampaignPledge;

/** Three open pledges name Stage Door, $376,000 in all with $76,000 of it in. */
function pledges(): CampaignPledge[] {
  return [
    pledge('Stage Door', 'active', 250_000, 50_000),
    pledge('Stage Door', 'active', 100_000),
    // The name is free text, so it matches trimmed and case-folded.
    pledge(' stage door ', 'fulfilled', 26_000, 26_000),
    // Cancelled or written off: not a gift, however large.
    pledge('Stage Door', 'cancelled', 500_000),
    pledge('Winter Appeal', 'written_off', 10_000),
    // Names no campaign, so no campaign counts it.
    pledge(null, 'active', 5_000),
  ];
}

export function campaignsPageFixture(
  overrides: Partial<CampaignsPageData> = {},
): CampaignsPageData {
  const ready = readOf(false, null);
  const all = overrides.campaigns ?? campaigns();
  return {
    nonprofitId: 'org-fixture',
    campaigns: all,
    campaign: shownCampaign(all),
    giftTotals: {
      'camp-stage': { received: 36_000, gifts: 30 },
      'camp-winter': { received: 0, gifts: 0 },
    },
    pledges: pledges(),
    prospects: null,
    phaseId: null,
    reads: { campaigns: ready, pledges: ready, giftTotals: ready },
    retry: () => undefined,
    ...overrides,
  };
}
