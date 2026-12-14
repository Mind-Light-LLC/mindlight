/**
 * Phil card builder (Edge / Deno runtime).
 *
 * The construct + validate + bound stage of the native card framework. Given a
 * list of raw card PROPOSALS (already parsed from the provider's strict JSON by
 * `buildCard.io.ts`) it builds the `PhilCard[]` the envelope carries:
 *   1. Construct a candidate card from each proposal (synthesize a stable id when
 *      the proposal omits one; carry kind / title / summary / fields / actions /
 *      citations through).
 *   2. `validateCard` (from `cards.io.ts`): structural gate + `boundCard` clamp to
 *      `CARD_CAPS` + the cite-or-strip shape rule (a factual-claim card needs >= 1
 *      shape-valid citation; a structural card needs none). An invalid card is
 *      DROPPED, never emitted.
 *   3. Live cite-or-strip: when a `resolveCitation` hook is injected, a factual
 *      card's citations are each re-confirmed live; the survivors replace the
 *      card's citations, and if a factual card has zero surviving live citations it
 *      is DROPPED (the anti-fabrication guard, the same discipline `validator.ts`
 *      and the assist / strategize skills use).
 *   4. Bound the SET to `CARD_CAPS.maxCards`.
 *
 * The builder writes NOTHING: a card is a proposal the UI renders, and any
 * embedded `actions` are governed LAM `TaskActionV1` executed through the existing
 * approval path, not by building or emitting the card. No money path. PURE except
 * for awaiting the injected non-throwing `resolveCitation` hook.
 *
 * Consumes the spine only via sibling modules. No cross-runtime
 * import. No `any`. No em dashes.
 */

import type { PhilCitation } from './citation.ts';
import type { PhilCard } from './envelope.ts';
import type { TaskActionV1 } from '../lam/lamTaskActionTypes.ts';
import { CARD_CAPS, cardAssertsFactualClaim, validateCard } from './cards.io.ts';
import type { ResolveCitation } from './validator.ts';

/**
 * A raw card proposal as parsed from the provider's structured JSON (or a
 * deterministic fallback). Every field is optional / loosely typed because it
 * originates outside the type system; the builder + `validateCard` normalize and
 * gate it. `id` is optional (the builder synthesizes a stable one when absent).
 */
export interface CardProposal {
  id?: string;
  kind?: string;
  title?: string;
  summary?: string;
  fields?: PhilCard['fields'];
  actions?: TaskActionV1[];
  data?: Record<string, unknown>;
  citations?: PhilCitation[];
}

/** Turn-scoped context the builder needs. */
export interface CardBuildContext {
  /**
   * A stable per-turn prefix used to synthesize a card id when a proposal omits
   * one (e.g. the run / correlation id). Bounded by `validateCard`.
   */
  idPrefix: string;
  /**
   * Optional live citation resolver (the validator seam). When provided, a
   * factual card's citations must each resolve live to survive; a factual card
   * with zero surviving live citations is dropped. Defaults to permissive when
   * absent (shape validity only). Must never throw.
   */
  resolveCitation?: ResolveCitation;
}

/** Build a candidate `PhilCard` from one raw proposal, synthesizing a stable id. */
function constructCard(proposal: CardProposal, idPrefix: string, index: number): PhilCard {
  const id =
    typeof proposal.id === 'string' && proposal.id.trim().length > 0
      ? proposal.id
      : `${idPrefix}-card-${index}`;
  const card: PhilCard = {
    id,
    kind: typeof proposal.kind === 'string' ? proposal.kind : '',
    title: typeof proposal.title === 'string' ? proposal.title : '',
  };
  if (typeof proposal.summary === 'string') card.summary = proposal.summary;
  if (Array.isArray(proposal.fields)) card.fields = proposal.fields;
  if (Array.isArray(proposal.actions)) card.actions = proposal.actions;
  if (proposal.data && typeof proposal.data === 'object') card.data = proposal.data;
  if (Array.isArray(proposal.citations)) card.citations = proposal.citations;
  return card;
}

/**
 * Re-confirm a factual card's citations live and replace them with the survivors.
 * Returns the card with surviving citations, or `null` to DROP the card when it
 * asserts a factual claim but no citation resolves live. A structural card (no
 * factual claim) passes through unchanged. The resolver is non-throwing; a thrown
 * resolver is treated as a non-resolving (dropped) citation.
 */
async function liveCiteOrStrip(
  card: PhilCard,
  resolveCitation: ResolveCitation,
): Promise<PhilCard | null> {
  if (!cardAssertsFactualClaim(card)) return card;

  const surviving: PhilCitation[] = [];
  for (const citation of card.citations ?? []) {
    let live = false;
    try {
      live = await resolveCitation(citation);
    } catch {
      live = false;
    }
    if (live) surviving.push(citation);
  }

  if (surviving.length === 0) return null;
  return { ...card, citations: surviving };
}

/**
 * Build the validated, bounded `PhilCard[]` from a list of raw proposals. Each
 * proposal is constructed, validated + bounded (`validateCard`), and live
 * cite-or-stripped; an invalid or unciteable card is dropped. The surviving set is
 * bounded to `CARD_CAPS.maxCards`. Never throws.
 */
export async function buildCards(
  proposals: readonly CardProposal[],
  ctx: CardBuildContext,
): Promise<PhilCard[]> {
  const resolveCitation: ResolveCitation = ctx.resolveCitation ?? (() => true);
  const cards: PhilCard[] = [];

  for (let index = 0; index < proposals.length; index += 1) {
    if (cards.length >= CARD_CAPS.maxCards) break;
    const candidate = constructCard(proposals[index], ctx.idPrefix, index);

    // (1)+(2) Structural + caps + shape cite-or-strip. Drop an invalid card.
    const validated = validateCard(candidate);
    if (!validated) continue;

    // (3) Live cite-or-strip for a factual card. Drop when nothing resolves live.
    const resolved = await liveCiteOrStrip(validated, resolveCitation);
    if (!resolved) continue;

    cards.push(resolved);
  }

  return cards;
}
