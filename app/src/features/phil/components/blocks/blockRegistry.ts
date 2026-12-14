import type { ComponentType } from 'react';
import type {
  PhilBlock,
  PhilBlockKind,
  PhilSetupStepBlock as PhilSetupStepBlockData,
  PhilToolInventoryBlock as PhilToolInventoryBlockData,
} from '@/types/philEnvelope';
import type { PhilCard, PhilCitation } from '@/types/philEnvelope';
import type { TaskActionV1 } from '../../lam';
import { PhilProseBlock } from './PhilProseBlock';
import { PhilMetricBlock } from './PhilMetricBlock';
import { PhilTableBlock } from './PhilTableBlock';
import { PhilCalloutBlock } from './PhilCalloutBlock';
import { PhilCardBlock } from './PhilCardBlock';
import { PhilDocumentBlock } from './PhilDocumentBlock';
import { PhilSurfaceBlock } from './PhilSurfaceBlock';
import { PhilSetupStepBlock } from './PhilSetupStepBlock';
import { PhilToolInventoryBlock } from './PhilToolInventoryBlock';
import { PhilBackgroundTaskBlock } from './PhilBackgroundTaskBlock';
import { PhilActivityBlock } from './PhilActivityBlock';
import { PhilEntityChipBlock } from './PhilEntityChipBlock';
import { PhilBlockUnknown } from './PhilBlockUnknown';
import type { FinancesBlockActions } from './finances/blockRegistry';
import { PhilFinancesBlockLazy } from './finances/PhilFinancesBlockLazy';
import { isFinancesBlockKind } from './finances/financesBlockTypes';
import { PhilLetterBlock, type PhilLetterClientBlock } from '../letters/PhilLetterCard';
import { PhilEntityCreatedBlock, type PhilEntityCreatedClientBlock } from '../EntityCreatedCard';
import { PhilWidgetPreviewBlockLazy } from './widgetPreview/PhilWidgetPreviewBlockLazy';
import type { PhilWidgetPreviewClientBlock } from './widgetPreview/widgetPreviewModel';

/**
 * Blocks the client builds from fields an answer already carries (a drafted
 * letter, a created record), so they render through this registry beside the
 * envelope's own blocks instead of as one-off cards. They never arrive over the
 * wire; the envelope union stays the byte-mirrored contract.
 */
export type PhilClientBlock =
  PhilLetterClientBlock | PhilEntityCreatedClientBlock | PhilWidgetPreviewClientBlock;

/** Anything the block renderer accepts: an envelope block or a client block. */
export type PhilRenderableBlock = PhilBlock | PhilClientBlock;

/**
 * Shared render context threaded from the message body to every block. Only the
 * `card` block consumes the governed apply props; the presentational kinds ignore
 * them. Kept explicit (no `any`) so the contract is typed end to end.
 */
export interface PhilBlockContext {
  /** Governed apply handler for a `card` block's `actions` (reuses the existing LAM runner). */
  onApplyActions?: (actions: TaskActionV1[], card: PhilCard) => void | Promise<void>;
  /** When false, a `card` block's apply affordance renders disabled. */
  allowApply?: boolean;
  /**
   * Governed navigation handler for a `card` block's `navigate` steps, which the
   * renderer surfaces as "Open X" controls. Only the `card` block consumes it.
   * The host wires it to `runNavigateOnly`, so the closed catalog and the
   * workspace `allowedTabs` are still enforced. Omitted -> the controls render
   * disabled rather than vanishing, matching `onSetupStepAction`: a host that has
   * not wired navigation shows an inert door, never a silently missing one.
   */
  onNavigate?: (action: TaskActionV1, card: PhilCard) => void | Promise<void>;
  /**
   * The citations channel. The four presentational block kinds render their own
   * `block.citations` as `PhilCitationPill` rows; this optional handler is what
   * makes a pill interactive. When supplied and a citation maps to a workspace tab,
   * the pill navigates there via the same `navigate_mode` primitive the legacy
   * inline-citation surface uses. Omitted -> the pills still render (evidence is
   * never dropped), just non-interactive.
   */
  onCitationActivate?: (citation: PhilCitation) => void;
  /**
   * When false, blocks hide their `From • ...` citation pills while keeping
   * citations intact in the envelope. Defaults to false in table blocks and is
   * set by `PhilAssistantMessageBody` from `userRequestedSources`.
   */
  showCitations?: boolean;
  /**
   * Host handler for a `setup_step` block's affordances. Only that kind consumes
   * it. Absent renders the step's buttons disabled rather than hiding them, so a
   * host that has not wired setup shows an inert step instead of silently
   * swallowing the ask.
   */
  onSetupStepAction?: (
    action: 'primary' | 'delegate' | 'defer',
    block: PhilSetupStepBlockData,
  ) => void;
  /**
   * Host handler for a `tool_inventory` submission. Receives the option keys the
   * user ticked, empty when they answered "none of these", which is a real
   * answer and not a cancel.
   *
   * Absent renders the block read-only rather than hiding it, matching
   * `onSetupStepAction`: a host that has not wired the inventory shows an inert
   * question instead of silently swallowing the ask.
   */
  onToolInventorySubmit?: (keys: string[], block: PhilToolInventoryBlockData) => void;
  /** Starts the governed chat path for saving one live grant result. */
  onSaveGrantOpportunity?: (card: PhilCard) => void;
  /**
   * The host's handlers for the `finances.*` blocks (confirm a gift match,
   * approve a release, journal or acknowledgment batch). Absent leaves every
   * Finances control disabled, never hidden; nothing runs without a click.
   */
  financesActions?: FinancesBlockActions;
  /** When true, the leading prose block streams progressively with TypewriterText. */
  streamProse?: boolean;
  /** Called once the leading prose block finishes its typewriter reveal. */
  onStreamProseComplete?: () => void;
}

/** Props every registered block component accepts: the block plus the shared context. */
export interface PhilBlockComponentProps extends PhilBlockContext {
  block: PhilRenderableBlock;
  'data-testid'?: string;
}

/**
 * The single edit point that maps each known block kind to its component. Adding a
 * new kind is one entry here (plus its component + the union in the envelope). The
 * dispatcher in `PhilBlockRenderer` reads this map to decide known-vs-unknown and
 * narrows the block to the component's specific variant.
 *
 * `Partial` on purpose: the `PhilBlockKind` union carries every kind, but
 * `entity_chip` still has NO member interface in the `PhilBlock` union (that
 * union is the byte-mirrored envelope contract; the chip arrives over the
 * progressive `block_start` frame, not the terminal envelope, and the Edge
 * validator strips it from `message.blocks` today). Its renderer reads fields
 * structurally off the block and is registered here so it resolves to a real
 * component the moment an `entity_chip` block reaches the dispatcher. `document`
 * is now a first-class member of the union, bounded by `BLOCK_CAPS` and admitted
 * by the Edge validator, so its entry below is a normal typed renderer. An
 * unmapped future kind still resolves to `PhilBlockUnknown` via
 * `resolveBlockComponent`, so the registry never has to grow ahead of a real
 * component.
 */
export const blockRegistry: Partial<Record<PhilBlockKind, ComponentType<PhilBlockComponentProps>>> =
  {
    prose: PhilProseBlock as ComponentType<PhilBlockComponentProps>,
    metric: PhilMetricBlock as ComponentType<PhilBlockComponentProps>,
    table: PhilTableBlock as ComponentType<PhilBlockComponentProps>,
    callout: PhilCalloutBlock as ComponentType<PhilBlockComponentProps>,
    card: PhilCardBlock as ComponentType<PhilBlockComponentProps>,
    document: PhilDocumentBlock as ComponentType<PhilBlockComponentProps>,
    surface: PhilSurfaceBlock as ComponentType<PhilBlockComponentProps>,
    entity_chip: PhilEntityChipBlock as ComponentType<PhilBlockComponentProps>,
    setup_step: PhilSetupStepBlock as ComponentType<PhilBlockComponentProps>,
    tool_inventory: PhilToolInventoryBlock as ComponentType<PhilBlockComponentProps>,
    // Dark behind the org's `agent_tasks` flag; renders nothing while it is off.
    background_task: PhilBackgroundTaskBlock as ComponentType<PhilBlockComponentProps>,
    // Live and inert: renders only when a tool sends a teammate's activity.
    activity: PhilActivityBlock as ComponentType<PhilBlockComponentProps>,
  };

/** The block kinds that have a registered renderer (the `blockRegistry` keys). */
export type RenderedBlockKind =
  | 'prose'
  | 'metric'
  | 'table'
  | 'callout'
  | 'card'
  | 'document'
  | 'surface'
  | 'entity_chip'
  | 'setup_step'
  | 'tool_inventory'
  | 'background_task'
  | 'activity';

/** True when a block's `kind` has a registered renderer. Tolerant of a malformed block. */
export function isKnownBlockKind(kind: unknown): kind is RenderedBlockKind {
  return (
    kind === 'prose' ||
    kind === 'metric' ||
    kind === 'table' ||
    kind === 'callout' ||
    kind === 'card' ||
    kind === 'document' ||
    kind === 'surface' ||
    kind === 'entity_chip' ||
    kind === 'setup_step' ||
    kind === 'tool_inventory' ||
    kind === 'background_task' ||
    kind === 'activity'
  );
}

/**
 * Resolve the component for a block, falling back to the generic unknown-kind
 * component when the kind is not registered. The streaming-only `document` /
 * `entity_chip` kinds now have registered renderers, so they resolve to those;
 * only a future, unmapped kind hits `PhilBlockUnknown`. Never returns undefined:
 * a registered kind is guaranteed present in the map.
 */
export function resolveBlockComponent(
  block: PhilRenderableBlock,
): ComponentType<PhilBlockComponentProps> {
  const kind = (block as { kind?: unknown }).kind;
  if (kind === 'letter') return PhilLetterBlock as ComponentType<PhilBlockComponentProps>;
  if (kind === 'entity_created') {
    return PhilEntityCreatedBlock as ComponentType<PhilBlockComponentProps>;
  }
  // A card Phil staged (thread 7), drawn with today's numbers; dark behind
  // `phil.widget_create`, so only the answer slot with the flag on builds one.
  if (kind === 'widget_preview') {
    return PhilWidgetPreviewBlockLazy as ComponentType<PhilBlockComponentProps>;
  }
  // The Finances kinds (`finances.gift_match` and its siblings) ride the same
  // registry; they are not in the envelope's block union, so they resolve by
  // their own guard to the one Finances entry.
  if (isFinancesBlockKind(kind))
    return PhilFinancesBlockLazy as ComponentType<PhilBlockComponentProps>;
  if (isKnownBlockKind(kind)) {
    return blockRegistry[kind] ?? (PhilBlockUnknown as ComponentType<PhilBlockComponentProps>);
  }
  return PhilBlockUnknown as ComponentType<PhilBlockComponentProps>;
}
