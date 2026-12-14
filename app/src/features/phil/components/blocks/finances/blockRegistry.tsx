import React from 'react';
import { AcknowledgmentBatchBlockView } from './AcknowledgmentBatchBlockView';
import { GiftMatchBlockView } from './GiftMatchBlockView';
import { JournalPreviewBlockView } from './JournalPreviewBlockView';
import { RestrictionReleaseBlockView } from './RestrictionReleaseBlockView';
import {
  isFinancesBlockKind,
  type AcknowledgmentLetter,
  type AcknowledgmentBatchBlock,
  type FinancesBlock,
  type FinancesBlockKind,
  type GiftMatchBlock,
} from './financesBlockTypes';

/**
 * The host's handlers for every Finances block control. Each is optional; a
 * control whose handler is absent renders disabled, never hidden, so a host
 * that has not wired a decision shows an inert control instead of silently
 * dropping it. No handler is ever called without a person's click.
 */
export interface FinancesBlockActions {
  onConfirmMatch?: (block: GiftMatchBlock) => void;
  onChangeFund?: (block: GiftMatchBlock) => void;
  onSplit?: (block: GiftMatchBlock) => void;
  /** The one approval callback, for every approval kind. */
  onApprove?: (block: Exclude<FinancesBlock, GiftMatchBlock>) => void;
  onPreviewLetter?: (letter: AcknowledgmentLetter, block: AcknowledgmentBatchBlock) => void;
}

export interface FinancesBlockComponentProps extends FinancesBlockActions {
  block: FinancesBlock;
}

type Renderer = (props: FinancesBlockComponentProps) => React.ReactElement | null;

/**
 * The single edit point mapping each Finances block kind to its component.
 * Each entry narrows the block to its own kind before rendering, so a block
 * whose kind and shape disagree renders nothing rather than the wrong card.
 */
export const financesBlockRegistry: Record<FinancesBlockKind, Renderer> = {
  'finances.gift_match': ({ block, onConfirmMatch, onChangeFund, onSplit }) =>
    block.kind === 'finances.gift_match' ? (
      <GiftMatchBlockView
        block={block}
        onConfirm={onConfirmMatch}
        onChangeFund={onChangeFund}
        onSplit={onSplit}
      />
    ) : null,
  'finances.restriction_release': ({ block, onApprove }) =>
    block.kind === 'finances.restriction_release' ? (
      <RestrictionReleaseBlockView block={block} onApprove={onApprove} />
    ) : null,
  'finances.journal_preview': ({ block, onApprove }) =>
    block.kind === 'finances.journal_preview' ? (
      <JournalPreviewBlockView block={block} onApprove={onApprove} />
    ) : null,
  'finances.acknowledgment_batch': ({ block, onApprove, onPreviewLetter }) =>
    block.kind === 'finances.acknowledgment_batch' ? (
      <AcknowledgmentBatchBlockView
        block={block}
        onApprove={onApprove}
        onPreviewLetter={onPreviewLetter}
      />
    ) : null,
};

/**
 * Render one Finances block through the registry. An unknown kind renders
 * nothing; the Edge parser has already dropped anything it could not trust.
 */
export function FinancesBlockRenderer(
  props: FinancesBlockComponentProps,
): React.ReactElement | null {
  const kind: unknown = props.block?.kind;
  if (!isFinancesBlockKind(kind)) return null;
  const Render = financesBlockRegistry[kind];
  return <Render {...props} />;
}

/**
 * The core registry's entry for every `finances.*` kind. It takes the shared
 * block props, reads the host's Finances handlers off the block context, and
 * renders through `FinancesBlockRenderer`. A block whose shape the Finances
 * parser does not trust renders nothing; a missing handler leaves its control
 * disabled, never hidden.
 */
export function PhilFinancesBlock({
  block,
  financesActions,
}: {
  block: unknown;
  financesActions?: FinancesBlockActions;
}): React.ReactElement | null {
  const kind: unknown = (block as { kind?: unknown } | null)?.kind;
  if (!isFinancesBlockKind(kind)) return null;
  return <FinancesBlockRenderer block={block as FinancesBlock} {...financesActions} />;
}
