/**
 * Carry a specialist tool's or card tool's structured cards into the turn's envelope.
 *
 * A specialist called as an in-turn tool (specialistTools.ts) or `emit_workspace_card`
 * records validated card blocks here, and the assist skill appends them after the
 * verified answer blocks in `message.blocks` (and `artifacts.cards`). They never go
 * back to the model as raw UI markup; the model sees bounded tool metadata, and the
 * user sees editable, provenance-backed cards.
 *
 * A flag-gated read tool built per turn (T24: `get_teammate_activity`,
 * `who_can_do`) may also carry one DETERMINISTIC non-card block, built from
 * its own result and never written by the model: an `activity` block, or a
 * `callout` with tone `block` (the human-only refusal). Only those two shapes
 * are accepted; assist appends them after the card blocks. With no such tool
 * offered the list stays empty and the envelope is unchanged.
 *
 * Pure module: no I/O, no `any`, no em dashes.
 */

import type { PhilV3Block, PhilV3Card } from '../envelope.ts';

/** Upper bound on cards carried into one turn (a ladder is at most 4 picks + 1). */
export const MAX_CARRIED_CARDS = 8;

/** Upper bound on deterministic inline blocks carried into one turn. */
export const MAX_INLINE_BLOCKS = 4;

/** The only non-card blocks a tool may carry: an activity block or a block-tone callout. */
export function isCarriableInlineBlock(block: PhilV3Block | null | undefined): boolean {
  if (!block) return false;
  return block.kind === 'activity' || (block.kind === 'callout' && block.tone === 'block');
}

export interface SpecialistCardCollector {
  /** The carried card blocks, in call order. Read after the loop. */
  readonly blocks: readonly PhilV3Block[];
  /** The carried typed cards, in call order. Read after the loop. */
  readonly cards: readonly PhilV3Card[];
  /** Record a specialist draft's blocks; non-card blocks are ignored. */
  add(blocks: readonly PhilV3Block[] | null | undefined): number;
  /** Record validated `PhilCard` items directly, wrapping each in a `card` block. */
  addCards(cards: readonly PhilV3Card[] | null | undefined): number;
  /** The carried deterministic non-card blocks, in call order. Read after the loop. */
  readonly inlineBlocks: readonly PhilV3Block[];
  /** Record one allowlisted non-card block (`isCarriableInlineBlock`); false when refused. */
  addInlineBlock(block: PhilV3Block | null | undefined): boolean;
}

/** Create a per-turn collector. */
export function createSpecialistCardCollector(max = MAX_CARRIED_CARDS): SpecialistCardCollector {
  const blocks: PhilV3Block[] = [];
  const cards: PhilV3Card[] = [];
  const inlineBlocks: PhilV3Block[] = [];
  const seen = new Set<string>();

  const recordCard = (card: PhilV3Card | null | undefined): boolean => {
    if (blocks.length >= max || !card) return false;
    const id = card.id;
    if (typeof id !== 'string' || id.length === 0 || seen.has(id)) return false;
    seen.add(id);
    cards.push(card);
    blocks.push({ kind: 'card', card });
    return true;
  };

  return {
    blocks,
    cards,
    inlineBlocks,
    addInlineBlock(block) {
      if (inlineBlocks.length >= MAX_INLINE_BLOCKS || !block) return false;
      if (!isCarriableInlineBlock(block)) return false;
      inlineBlocks.push(block);
      return true;
    },
    add(incoming) {
      if (!Array.isArray(incoming)) return 0;
      let added = 0;
      for (const block of incoming) {
        if (blocks.length >= max) break;
        if (!block || block.kind !== 'card') continue;
        if (recordCard(block.card)) added += 1;
      }
      return added;
    },
    addCards(incoming) {
      if (!Array.isArray(incoming)) return 0;
      let added = 0;
      for (const card of incoming) {
        if (blocks.length >= max) break;
        if (recordCard(card)) added += 1;
      }
      return added;
    },
  };
}
