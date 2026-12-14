/**
 * Saves the starter cards a person kept in the Genesis sheet as the new page's layout.
 *
 * Only cards the person left checked are written, in the order they were shown. View
 * and list cards are not created here (they have no install path from the sheet yet)
 * and come back as skipped, so the caller can say what was left out.
 */
import { isWorkspaceCardKey, workspaceCardLayoutApi } from '@api';
import type { WorkspaceCardDraft } from '@api';
import { createLocalCardLayoutStore } from '@features/widgets';
import type { CardLayoutScope, CardLayoutStore } from '@features/widgets';
import type { EditableCard } from './genesisTypes';

/** Custom workspace pages keep their cards on the Programs tab, one layout per page. */
const GENESIS_CARD_TAB = 'programs' as const;

export type GenesisLayoutApi = Pick<typeof workspaceCardLayoutApi, 'arrange'>;

export type GenesisSkipReason = 'view_card' | 'list_card' | 'unknown_card' | 'duplicate';

export interface SkippedGenesisCard {
  key: string;
  title: string;
  reason: GenesisSkipReason;
}

export interface GenesisCardPlan {
  /** Registry cards to store, in the order the person saw them. */
  drafts: WorkspaceCardDraft[];
  skipped: SkippedGenesisCard[];
}

export type PersistGenesisCardsStatus = 'saved' | 'already_arranged' | 'nothing_to_save' | 'failed';

export interface PersistGenesisCardsResult {
  status: PersistGenesisCardsStatus;
  /** The card keys on the page after the call: what was written, or what already stood. */
  savedKeys: string[];
  skipped: SkippedGenesisCard[];
  error: string | null;
}

export interface PersistGenesisCardsInput {
  nonprofitId: string;
  pageId: string;
  /** The rail id of the new workspace. Keys the device copy the page reads first. */
  customWorkspaceId: string | null;
  cards: readonly EditableCard[];
  layoutApi?: GenesisLayoutApi;
  localStore?: CardLayoutStore;
}

/**
 * The device scope the custom workspace page uses for this workspace's layout. Must
 * match `customOrgKey` in `useCustomWorkspaceLayoutTools` (features/programs).
 */
export function genesisCardLayoutScope(
  nonprofitId: string,
  customWorkspaceId: string,
): CardLayoutScope {
  return { orgKey: `${nonprofitId}:${customWorkspaceId}`, page: GENESIS_CARD_TAB };
}

/** Splits the sheet's cards into the registry cards to store and the ones left out. */
export function planGenesisCards(cards: readonly EditableCard[]): GenesisCardPlan {
  const drafts: WorkspaceCardDraft[] = [];
  const skipped: SkippedGenesisCard[] = [];
  const seen = new Set<string>();
  const skip = (card: EditableCard, reason: GenesisSkipReason) =>
    skipped.push({ key: card.key, title: card.title, reason });

  for (const card of cards) {
    if (!card.checked) continue;
    const { spec } = card;
    if (spec.kind === 'view') {
      skip(card, 'view_card');
      continue;
    }
    if (spec.kind === 'list') {
      skip(card, 'list_card');
      continue;
    }
    const key = spec.key.trim();
    if (!isWorkspaceCardKey(GENESIS_CARD_TAB, key)) {
      skip(card, 'unknown_card');
      continue;
    }
    if (seen.has(key)) {
      skip(card, 'duplicate');
      continue;
    }
    seen.add(key);
    drafts.push({ key });
  }
  return { drafts, skipped };
}

async function writeDeviceCopy(
  store: CardLayoutStore,
  scope: CardLayoutScope,
  drafts: readonly WorkspaceCardDraft[],
): Promise<void> {
  try {
    await store.save(
      scope,
      drafts.map((draft, order) => ({
        key: draft.key,
        order,
        colSpan: null,
        rowSpan: null,
        removed: false,
      })),
    );
  } catch {
    // Device storage is a head start for the page, not the record. The saved layout below is.
  }
}

/**
 * Stores the kept cards as the page's first layout.
 *
 * The device copy is written before the save so that the page's own starter seeding,
 * which prefers a device copy when the page has no saved layout, seeds these cards and
 * not a layout guessed from the workspace name.
 */
export async function persistGenesisCards(
  input: PersistGenesisCardsInput,
): Promise<PersistGenesisCardsResult> {
  const { drafts, skipped } = planGenesisCards(input.cards);
  if (drafts.length === 0) {
    return { status: 'nothing_to_save', savedKeys: [], skipped, error: null };
  }
  if (input.customWorkspaceId) {
    await writeDeviceCopy(
      input.localStore ?? createLocalCardLayoutStore(),
      genesisCardLayoutScope(input.nonprofitId, input.customWorkspaceId),
      drafts,
    );
  }
  const layoutApi = input.layoutApi ?? workspaceCardLayoutApi;
  try {
    const res = await layoutApi.arrange(input.nonprofitId, GENESIS_CARD_TAB, input.pageId, drafts);
    if (!res.data) {
      const message = res.error?.message ?? 'The cards could not be saved.';
      return { status: 'failed', savedKeys: [], skipped, error: message };
    }
    return {
      status: res.data.written ? 'saved' : 'already_arranged',
      savedKeys: res.data.placements.map((placement) => placement.key),
      skipped,
      error: null,
    };
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'The cards could not be saved.';
    return { status: 'failed', savedKeys: [], skipped, error: message };
  }
}
