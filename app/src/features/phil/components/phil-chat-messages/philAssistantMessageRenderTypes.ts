import type { PhilMessage as PhilMessageType } from '../../types';
import type { PhilSourceCitation } from '../../runtime/assistant-session/mapEnvelopeHelpers';
import type { PhilBlock, PhilBlockKind, PhilCitation } from '@/types/philEnvelope';
import type {
  LiveBrowserSessionView,
  PhilBrowserDeliverableAction,
} from '../philInlineBrowserTypes';

type EntityCardType = 'campaign' | 'event' | 'program';

interface EntityCardDataView {
  type: EntityCardType;
  id: string;
  title: string;
  status: string;
  goal?: number;
  date?: string;
  location?: string;
}

interface WorkflowRequestDraftView {
  promptHash?: string;
  promptExcerpt?: string | null;
}

export type PhilRenderableMessage = PhilMessageType & {
  attachment?: { name: string } | null;
  sourceCitations?: PhilSourceCitation[];
  entityCard?: EntityCardDataView | null;
  unknownWorkflow?: boolean;
  workflowRequestDraft?: WorkflowRequestDraftView | null;
  workflowRequestUserPrompt?: string | null;
  assistantRunId?: string | null;
  messageId?: string | null;
  id?: string | null;
  freshTurnArrival?: boolean;
  browserSession?: LiveBrowserSessionView | null;
  browserDeliverables?: PhilBrowserDeliverableAction[] | null;
};

/**
 * A block's `kind`, widened to the full `PhilBlockKind` set.
 *
 * `PhilBlock` is a discriminated union whose members cover nine of the ten
 * declared kinds: `entity_chip` has no member interface (the classifier slice
 * owns it) yet a producer does emit it, and the stream is deliberately
 * forward-extensible. So comparing a block's kind against `entity_chip` is
 * legitimate but does not typecheck against the union directly. Widening here
 * keeps that one comparison honest without an `as` that would also erase every
 * other field on the block.
 */
export const philBlockKind = (block: PhilBlock): PhilBlockKind => block.kind;

/**
 * A block's citations, or an empty list for the kinds that declare none
 * (`card` blocks carry theirs on the card). The `in` check narrows the union to
 * the members that declare the field, so renaming it fails at `tsc` rather than
 * quietly reporting every turn as uncited.
 */
export const philBlockCitations = (block: PhilBlock): PhilCitation[] =>
  'citations' in block && Array.isArray(block.citations) ? block.citations : [];
