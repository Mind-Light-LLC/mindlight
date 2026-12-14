/**
 * Phil campaign_draft routing predicate (Edge / Deno runtime).
 *
 * The pure intent side of campaign_draft, split out of campaignDraft.io.ts on
 * 2026-10-24 when the negative guard grew past the 400-line modularity cap:
 * the closed keyword lists, matchesCampaignDraftIntent (a drafting verb AND a
 * campaign-context word, standing down on grant / funding words and on a
 * state / compliance question) and lastAssistantTurnText (the anaphora source).
 * campaignDraft.io.ts re-exports both, so callers and tests import from the
 * skill io as before. Pure: no I/O, no provider, no DB, no any. No em dashes.
 */
import { isStateQuestion } from './writeIntentGuards.io.ts';

// ─── Pure helpers (intent predicate) ────────────────────────────────────────

/**
 * Campaign-draft intent phrases the routing predicate recognizes. A drafting verb
 * must co-occur with a campaign-context word so a plain "campaign" mention does
 * not steal a general turn. Closed list, NOT a catch-all (assist stays the
 * universal fallback).
 */
const CAMPAIGN_DRAFT_VERB_KEYWORDS: readonly string[] = [
  'draft',
  'write',
  'create',
  'build',
  'put together',
  'compose',
  'generate',
  // Campaign-creation verbs: "launch / kick off / start / run a campaign". These
  // are only reached when a CAMPAIGN_CONTEXT word also co-occurs (below) and the
  // grant negative guard clears, so a bare "start" / "run" cannot steal a general
  // or a data-read turn.
  'launch',
  'kick off',
  'start',
  'run',
];

/** A campaign-context phrase that must co-occur with a drafting verb for a campaign-draft intent. */
const CAMPAIGN_CONTEXT_KEYWORDS: readonly string[] = [
  'campaign',
  'fundraiser',
  'fundraising',
  'appeal',
  'giving drive',
  'annual fund',
];

/**
 * Verbs a more-specific dedicated skill owns. When one of these is present the
 * campaign_draft predicate stands down so a grant / mission phrasing routes to its
 * own skill first (the grant skills are registered EARLIER, so a grant-draft
 * intent wins regardless; the guard additionally keeps campaign_draft from
 * stealing a grant turn that also says "campaign"). Mirrors
 * `BUILD_CARD_NEGATIVE_GUARD`.
 */
const CAMPAIGN_DRAFT_NEGATIVE_GUARD: readonly string[] = [
  'grant',
  'nofo',
  'rfp',
  'funding opportunity',
  'funder',
  'grant application',
  'solicitation',
  'registration',
  'compliance',
  'cleared',
  'raffle',
  'attorney general',
  'charitable trust',
];

/**
 * The `match()` intent predicate: true only when the message asks to DRAFT / WRITE
 * a CAMPAIGN AND does NOT also contain a grant / funding-opportunity verb a
 * dedicated grant skill owns or a state/compliance question assist owns. Requiring
 * both a drafting verb and a campaign-context word keeps campaign_draft from
 * stealing a general turn; the negative guard keeps a grant-draft intent routed to
 * grant_draft. Pure; no I/O; never throws.
 */
export function matchesCampaignDraftIntent(text: string, lastAssistantText?: string): boolean {
  if (isStateQuestion(text)) return false;
  const lower = text.toLowerCase();
  if (CAMPAIGN_DRAFT_NEGATIVE_GUARD.some((kw) => lower.includes(kw))) return false;
  const hasDraftVerb = CAMPAIGN_DRAFT_VERB_KEYWORDS.some((kw) => lower.includes(kw));
  if (!hasDraftVerb) return false;
  if (CAMPAIGN_CONTEXT_KEYWORDS.some((kw) => lower.includes(kw))) return true;
  // Anaphora: "draft one" / "help me write it" right after Phil talked about a
  // campaign resolves against the previous assistant turn. The negative guard
  // above still wins (an explicit grant ask routes to grant_draft), and the
  // prior turn must ALSO clear the guard so a grant-flavored reply never
  // captures a campaign route.
  if (!lastAssistantText) return false;
  const prior = lastAssistantText.toLowerCase();
  if (CAMPAIGN_DRAFT_NEGATIVE_GUARD.some((kw) => prior.includes(kw))) return false;
  return CAMPAIGN_CONTEXT_KEYWORDS.some((kw) => prior.includes(kw));
}

/** The last assistant turn's text from a relayed history, or undefined. Pure. */
export function lastAssistantTurnText(
  history: Array<{ role: string; text: string }> | undefined,
): string | undefined {
  if (!Array.isArray(history)) return undefined;
  for (let i = history.length - 1; i >= 0; i -= 1) {
    if (history[i].role === 'assistant') return history[i].text;
  }
  return undefined;
}

// ─── Pure helpers (grounding gate + pack serialization) ─────────────────────
