import { suggestAskAmount, type AskGift, type AskSuggestion } from '@lib/algorithms/askAmount';

/**
 * The local (non-Phil) half of a donor brief: talking points, a meeting opener,
 * a closing line, and the suggested ask.
 *
 * ── THE SUGGESTED ASK, and why it changed ───────────────────────────────────
 *
 * This file used to compute the ask as
 *   round((avgGift || totalGiven) * tierMultiplier / 100) * 100, floored at $50
 * which is a number nobody could defend: the multiplier came from an affinity
 * TIER rather than from the gifts, the floor invented $50 for a donor with no
 * history at all, and nothing was ever printed next to the figure to say what
 * produced it. A fundraiser reading "$450" in a pre-meeting brief has no way to
 * check it.
 *
 * It now comes from `@lib/algorithms/askAmount`, which is pure, unit-tested, and
 * returns the amount together with a plain-English basis naming the gift count,
 * the span, the largest gift and the most recent one, or returns NOTHING when the
 * history cannot justify a number. `askSuggestion` below is that object or null,
 * and the brief renders the basis directly under the amount.
 *
 * ── WHY `recommendedAsk` IS A FULLY RENDERED STRING ─────────────────────────
 *
 * `DonorBriefGenerator.tsx` builds the clipboard copy from it. That line used to
 * read `SUGGESTED ASK: $${briefData.recommendedAsk.toLocaleString()}`, with the
 * dollar sign hardcoded OUTSIDE the value, which forced this function to return
 * something that reads after a `$` even when there is no suggestion at all. The
 * honest form of "no suggestion" then came out as "$0. Not enough dated giving
 * history", a zero dressed as a recommendation and the exact thing the honesty
 * contract forbids. The `$` now lives in this string, so the no-suggestion case
 * prints no figure whatsoever. The structured `askSuggestion` is what the UI
 * renders; this is only the clipboard rendering of the same object.
 */

interface BriefDonorLike {
  giftCount?: number | null;
  lastGift?: string | null;
  campaigns?: string[] | null;
  donations?: unknown[] | null;
}

interface BriefAffinityLike {
  /** 'at-risk' surfaces the check-in talking point. Nothing else is read here. */
  riskLevel?: string;
}

interface TalkingPoint {
  text: string;
  type: 'positive' | 'caution' | 'action' | 'neutral';
}

/** One raw gift row, as the mixed-source donations table hands it over. */
interface RawGiftRow {
  amount?: number | string | null;
  received_date?: string | null;
  created_at?: string | null;
  [key: string]: unknown;
}

/**
 * Gift history for the ask rule. `received_date` is the date the gift actually
 * arrived; `created_at` is the row insert time, which for imported history is
 * the day of the import and not the gift.
 *
 * The `||` fallback to `created_at` is deliberate and is the convention
 * `hooks/useDonorList.ts` already sets for this workspace: 207 of 211 live gifts
 * carry `received_date`, and dropping the handful that do not would silently
 * shrink a donor's history rather than date it approximately. The consequence
 * worth knowing is that `suggestAskAmount`'s "gifts with no recorded date were
 * left out" clause cannot fire from this call site, because nothing reaches it
 * undated.
 */
function giftsForAsk(donations: unknown[] | null | undefined): AskGift[] {
  return (donations ?? []).map((row) => {
    const gift = (row ?? {}) as RawGiftRow;
    return { amount: gift.amount ?? null, date: gift.received_date || gift.created_at || null };
  });
}

/** The clipboard-safe rendering described in the header above. */
function askForClipboard(suggestion: AskSuggestion | null): string {
  if (!suggestion) return 'None. Not enough dated giving history to suggest an ask.';
  return `$${suggestion.amount.toLocaleString('en-US')}. ${suggestion.basis}`;
}

// ─── GENERATE BRIEF LOCALLY (Fallback) ─────────────────────────────────
export const generateLocalBrief = (donor: BriefDonorLike, affinity: BriefAffinityLike) => {
  const talkingPoints: TalkingPoint[] = [];
  const daysSince = donor.lastGift
    ? Math.floor((Date.now() - new Date(donor.lastGift).getTime()) / (1000 * 60 * 60 * 24))
    : 9999;
  const askSuggestion = suggestAskAmount(giftsForAsk(donor.donations));

  // Giving history talking points
  if ((donor.giftCount ?? 0) > 1) {
    talkingPoints.push({
      text: `Thank them for being a ${donor.giftCount}-time supporter. Their consistency is what makes your mission sustainable.`,
      type: 'positive',
    });
  } else {
    talkingPoints.push({
      text: `As a first-time donor, acknowledge their initial gift and share a specific impact story their contribution enabled.`,
      type: 'action',
    });
  }

  // Recency
  if (daysSince < 30) {
    talkingPoints.push({
      text: `Recent donor — they gave ${daysSince} days ago. The gift is still "warm." This is the ideal time for a personal thank-you and next-step invitation.`,
      type: 'positive',
    });
  } else if (daysSince > 180) {
    talkingPoints.push({
      text: `It's been ${Math.round(daysSince / 30)} months since their last gift. Open with gratitude for their past support, then share what's new.`,
      type: 'caution',
    });
  }

  // The ask, stated once. The old version of this talking point carried a SECOND
  // number (avgGift * 1.5) that disagreed with the headline figure, so a brief
  // could show a fundraiser two different asks for the same donor. It now cites
  // the one suggestion, and says nothing at all when there is not one.
  if (askSuggestion) {
    talkingPoints.push({
      text: `If the conversation is going well, one option is to invite a gift around $${askSuggestion.amount.toLocaleString('en-US')}. ${askSuggestion.basis} This is a giving-based suggestion, not verified capacity.`,
      type: 'action',
    });
  }

  // Campaign involvement
  if ((donor.campaigns || []).length > 0) {
    const campaigns = donor.campaigns as string[];
    talkingPoints.push({
      text: `They've supported ${campaigns.length} campaign(s): ${campaigns.slice(0, 3).join(', ')}. Reference these directly to show you know their interests.`,
      type: 'neutral',
    });
  }

  // Stewardship: this donor has been going quiet
  if (affinity.riskLevel === 'at-risk') {
    talkingPoints.push({
      text: `This donor has been going quiet lately, so a warm check-in is worth prioritizing. Ask about their evolving interests and what first motivated their support.`,
      type: 'caution',
    });
  }

  return {
    talkingPoints,
    /** Structured suggestion for the UI: amount + basis + derived confidence. */
    askSuggestion,
    /** Clipboard-safe rendering. See the header for why this is a string. */
    recommendedAsk: askForClipboard(askSuggestion),
    meetingOpener:
      daysSince < 60
        ? `Thank you for your recent gift. I wanted to personally connect and share how your support is making a difference.`
        : `It's great to reconnect. Your past support has meant so much to our mission, and I'd love to update you on what we've accomplished.`,
    closingLine: `We believe your partnership can create even greater impact. Would you consider [specific project] as your next focus area?`,
  };
};
