/**
 * The quiet-phase lead gift, derived from the org's recorded pledges.
 *
 * This surface used to read a `pledges` array that was seeded in component
 * state with two invented donors and never written anywhere, so the largest
 * "gift" a nonprofit saw on their own capital campaign was a number nobody had
 * given them. That component is gone; the pledges are now real rows in
 * `public.pledges`, read through the Commitments spine. This module is the
 * arithmetic between those rows and the Lead Gift tile, and it is pure so the
 * rule can be tested without a database or a render.
 *
 * Three rules it enforces, each of them a way the tile could otherwise lie:
 *
 * 1. **A pledge counts for a campaign only when it names that campaign.**
 *    `pledges.campaign` is free text (the same convention `donations.campaign`
 *    uses), so the match is on trimmed, case-folded text. A pledge that names
 *    no campaign is NOT quietly attributed to whichever campaign is on screen:
 *    it is counted separately, so the surface can say "3 pledges on record name
 *    no campaign" instead of inflating a goal with money promised elsewhere.
 * 2. **Cancelled and written-off pledges are not gifts.** Same closed-status
 *    set the Commitments totals use.
 * 3. **Zero and unmeasured are different answers.** `measured` is false when no
 *    pledge backs the number, so the tile can say "None recorded" rather than
 *    printing `$0` as though someone had counted.
 */

/** The subset of a `pledges` row this model reads. */
export interface CampaignPledgeLike {
  total_amount?: number | null;
  status?: string | null;
  campaign?: string | null;
}

export interface LeadGiftReading {
  /** Largest single pledge attributed to this campaign, in dollars. */
  amount: number;
  /** False when no pledge backs `amount`, so callers never print a fake zero. */
  measured: boolean;
  /** Open pledges naming this campaign. */
  attributedCount: number;
  /** Open pledges on record for the org that name no campaign at all. */
  unattributedCount: number;
}

/** A pledge nobody is waiting on any more. Mirrors the Commitments model. */
const CLOSED_STATUSES = new Set(['cancelled', 'written_off']);

/** Campaign names match as text, so compare them trimmed and case-folded. */
export function normalizeCampaignName(name?: string | null): string {
  return (name ?? '').trim().toLowerCase();
}

function amountOf(pledge: CampaignPledgeLike): number {
  const value = Number(pledge.total_amount);
  return Number.isFinite(value) && value > 0 ? value : 0;
}

/**
 * Read the lead gift for one campaign out of an org's pledges.
 *
 * Returns an unmeasured reading when the campaign has no name to match on,
 * because "every pledge with a blank campaign" is not an attribution rule, it
 * is the bug this function exists to prevent.
 */
export function readLeadGift(
  pledges: readonly CampaignPledgeLike[] | null | undefined,
  campaignName?: string | null,
): LeadGiftReading {
  const open = (pledges ?? []).filter((p) => !CLOSED_STATUSES.has(p.status ?? ''));
  const unattributedCount = open.filter((p) => normalizeCampaignName(p.campaign) === '').length;

  const wanted = normalizeCampaignName(campaignName);
  if (!wanted) {
    return { amount: 0, measured: false, attributedCount: 0, unattributedCount };
  }

  const attributed = open.filter((p) => normalizeCampaignName(p.campaign) === wanted);
  const amount = attributed.reduce((largest, p) => Math.max(largest, amountOf(p)), 0);

  return {
    amount,
    measured: attributed.length > 0,
    attributedCount: attributed.length,
    unattributedCount,
  };
}

/**
 * The lead gift as a share of the goal, in percent. Zero on an unmeasured
 * reading or a goal that is not a positive number, so the "> 20% of goal"
 * checklist item can never complete on arithmetic against a missing goal.
 */
export function leadGiftPercentOfGoal(reading: LeadGiftReading, goal?: number | null): number {
  const target = Number(goal);
  if (!reading.measured || !Number.isFinite(target) || target <= 0) return 0;
  return (reading.amount / target) * 100;
}

/**
 * One sentence under the Lead Gift tile saying where the number came from, or
 * why there is not one. Never phrased as a measurement when nothing was
 * measured.
 */
export function leadGiftSubvalue(reading: LeadGiftReading, percent: number): string {
  if (reading.measured) {
    const share = `${Math.round(percent)}% of goal`;
    return reading.attributedCount > 1
      ? `${share} · ${reading.attributedCount} pledges`
      : `${share} · 1 pledge`;
  }
  if (reading.unattributedCount > 0) {
    const many = reading.unattributedCount === 1 ? 'pledge names' : 'pledges name';
    return `${reading.unattributedCount} ${many} no campaign`;
  }
  return 'No pledges recorded yet';
}
