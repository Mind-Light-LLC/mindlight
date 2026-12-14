import { financialsApi } from '../../financials';
import { formatEmptyState } from '../../assistantActionGuidance';
import type { AssistantActionHandler } from '../../assistantActionsTypes';
// Phil's approved gift, household and soft credit edits (PHIL-EDIT-DONORS),
// loaded on first approval so they stay out of eager api.js.
import { GIFT_HOUSEHOLD_TOOL_NAMES, lazyHandlers } from './donorEdits/lazy';
import { giftIncomePayload, isDonorGiftRejected, parseDonorGift } from './donorGift';
import { NEEDS_APPROVAL, dollars, isApprovedRun, refuse } from './financeBillsGuard';

// eslint-disable-next-line no-restricted-syntax -- Code splitting keeps Phil edit handlers out of eager api.js; they run only after a person approves the card.
const edit = () => import('./donorEdits/giftHouseholdHandlers');

export const donorHandlers: Record<string, AssistantActionHandler> = {
  ...lazyHandlers(GIFT_HOUSEHOLD_TOOL_NAMES, async () => (await edit()).giftHouseholdHandlers),
  /**
   * A new donor and the gift they gave, written only after a named person approves
   * the card (`executeImmediately` is set by `executeWorkItem` alone). The same
   * `parseDonorGift` that checks the card before drafting runs again here, so an
   * unknown amount is refused and never saved as 0. The write goes through
   * `recordIncome` because the browser cannot insert a donation (see `donorGift.ts`).
   */
  'donor-add': async (payload, nonprofitId) => {
    if (!isApprovedRun(payload)) return refuse(NEEDS_APPROVAL);
    const parsed = parseDonorGift(payload);
    if (isDonorGiftRejected(parsed)) return refuse(parsed.message);
    if (!nonprofitId) return refuse('Which workspace? Nothing was saved.');
    const { gift } = parsed;
    const externalId = `phil-donor-add-${crypto.randomUUID()}`;
    const { data, error } = await financialsApi.recordIncome(
      nonprofitId,
      giftIncomePayload(gift, externalId),
    );
    // The pipeline answers 200 with a per-item verdict; read the verdict, not the status.
    const row = (data as { results?: Array<{ success?: boolean; error?: string }> } | null)
      ?.results?.[0];
    if (error || row?.success === false) {
      const reason = row?.error || (error as { message?: string } | null)?.message;
      return refuse(`Could not record the gift: ${reason || 'unknown reason'}. Nothing was saved.`);
    }
    return {
      success: true,
      data,
      message: `Donor **"${gift.donorName}"** added with a ${dollars(gift.amountCents)} gift. You can view them in the Donors tab.`,
    };
  },

  'donor-list': async (_payload, nonprofitId) => {
    const result = await financialsApi.listAllDonations(nonprofitId);
    const items = result.data || [];
    if (result.error) {
      return {
        success: false,
        data: [],
        message: 'Could not retrieve donor data. Check your connection and try again.',
      };
    }
    if (items.length === 0) {
      return { success: true, data: [], message: formatEmptyState('donors'), isEmpty: true };
    }
    const totalRaised = items.reduce((sum, d) => sum + (d.amount || 0), 0);
    return {
      success: true,
      data: items,
      message: `**${items.length}** donation records totaling **$${totalRaised.toLocaleString()}**.`,
    };
  },

  'donor-giving-trends': async (_payload, nonprofitId) => {
    const result = await financialsApi.listAllDonations(nonprofitId);
    if (result.error) {
      return {
        success: false,
        data: null,
        message: 'Could not analyze giving trends. Check your connection.',
      };
    }
    const donations = result.data || [];
    if (donations.length === 0) {
      return { success: true, data: null, message: formatEmptyState('donors'), isEmpty: true };
    }
    const totalRaised = donations.reduce((sum, d) => sum + (d.amount || 0), 0);
    const uniqueDonors = new Set(donations.map((d) => d.donor_email || d.donor_name)).size;
    return {
      success: true,
      data: { totalRaised, uniqueDonors, count: donations.length },
      message: `**${donations.length}** donations totaling **$${totalRaised.toLocaleString()}** from **${uniqueDonors}** unique donors.`,
    };
  },
};
