import type { PhilCitation, PhilEnvelope } from '@/types/philEnvelope';

/**
 * A UI-friendly source citation derived from a typed `PhilCitation`. Carries
 * the stable `citationId`, a short human `label`, the optional `sourceClass`
 * provenance hint (drives the pill color), and the original typed citation under
 * `raw` for the inspect drawer. Shape stays loose (the dashboard already treats
 * `sourceCitations` as opaque `unknown[]`), so the v2 render layer is unchanged.
 */
export type PhilSourceCitation = {
  citationId: string;
  label: string;
  sourceClass: PhilCitation extends { sourceClass?: infer S } ? S : never;
  raw: PhilCitation;
};

/** Status copy shown when the envelope carried no text for a non-completed turn. */
const PHIL_ABSTAIN_TEXT =
  'I held off on answering that one. I could not ground a confident response in your verified workspace data. Could you add a little more context or narrow what you need?';
const PHIL_BLOCKED_TEXT =
  'I could not complete that. The evidence or governance check did not pass, so I stopped rather than guess. Try rephrasing, or check that the underlying records are in your workspace.';
const PHIL_CLARIFY_TEXT =
  'I want to get this right. Could you add a little more detail about what you are looking for so I can pick the right next step?';
const PHIL_SUPPORT_TEXT =
  'I am glad you told me. Phil is not a crisis service. If you are thinking about suicide, or you are worried about someone who is, call or text 988 in the United States (the 988 Suicide and Crisis Lifeline). Call 911 if there is immediate danger.';
const PHIL_DENIED_TEXT =
  'I cannot help with that request. Phil protects the people in this workspace and the organization record. I can still draft from your records or prepare something for a named approver.';
const PHIL_EMPTY_TEXT =
  'I was not able to form a clear answer to that just now. Could you rephrase, add a little more context, or narrow what you need?';
const PHIL_CARD_TEXT =
  'I put together a card below. Review the details, then use the actions to continue in your workspace.';

/**
 * Resolve the user-visible turn text honestly. A non-empty `message.text` always
 * wins. When text is empty, the status decides the copy: `abstained` / `blocked`
 * / `clarify` render their own copy (NOT a fake success), a card-bearing turn
 * gets the card shim, and an empty `completed` turn gets the generic shim.
 */
export function resolvePhilTurnText(envelope: PhilEnvelope | null, hasCards: boolean): string {
  const rawText = envelope?.message?.text;
  if (typeof rawText === 'string' && rawText.trim()) return rawText;

  const status = envelope?.status ?? 'completed';
  if (status === 'abstained') return PHIL_ABSTAIN_TEXT;
  if (status === 'blocked') return PHIL_BLOCKED_TEXT;
  if (status === 'clarify') return PHIL_CLARIFY_TEXT;
  if (status === 'support') return PHIL_SUPPORT_TEXT;
  if (status === 'denied') return PHIL_DENIED_TEXT;
  if (hasCards) return PHIL_CARD_TEXT;
  return PHIL_EMPTY_TEXT;
}

/** Stable, human-readable label per citation kind for the pill. */
function labelForCitation(citation: PhilCitation): string {
  switch (citation.kind) {
    case 'ledger':
      return 'Organization mission';
    case 'program':
      return 'Program';
    case 'outcome':
      return 'Program outcome';
    case 'opportunity':
      return 'Grant opportunity';
    case 'chunk':
      return 'Knowledge source';
    case 'foundation':
      return 'Foundation 990-PF';
    case 'user':
      return 'You said';
    case 'sector':
      return 'Sector guidance';
    case 'web':
      return 'Web source';
    // The workspace-data citation kinds: previously all fell through to the
    // generic "Source" pill, hiding what the model actually cited. Named now so
    // every one of the 15 envelope citation kinds renders a real provenance
    // label (a `default` remains only as forward-compat for a future kind).
    case 'financial':
      return 'Financial record';
    case 'donation':
      return 'Donation';
    case 'event':
      return 'Event';
    case 'campaign':
      return 'Campaign';
    case 'team':
      return 'Team member';
    case 'nonprofit':
      return 'Organization profile';
    default:
      return 'Source';
  }
}

/** Stable id per citation so the pill has a key and a `data-citation-id`. */
function idForCitation(citation: PhilCitation, index: number): string {
  switch (citation.kind) {
    case 'ledger':
      return `ledger:${citation.table}:${citation.rowId}`;
    case 'program':
      return `program:${citation.programId}`;
    case 'outcome':
      return `outcome:${citation.outcomeId}`;
    case 'opportunity':
      return `opportunity:${citation.opportunityId}`;
    case 'chunk':
      return `chunk:${citation.chunkId}`;
    case 'foundation':
      return `foundation:${citation.foundationId}`;
    case 'user':
      return `user:${citation.messageId}`;
    case 'sector':
      return `sector:${citation.chunkId}`;
    case 'web':
      return `web:${citation.sourceId}`;
    default:
      return `citation:${index}`;
  }
}

/**
 * Map typed `PhilCitation[]` to the UI source-citation list. Tolerant of a
 * non-array input (returns `[]`). The original typed citation is preserved under
 * `raw` for inspection.
 */
export function mapPhilCitationsToSourceCitations(
  citations: PhilCitation[] | null | undefined,
): PhilSourceCitation[] {
  if (!Array.isArray(citations)) return [];
  return citations.map((citation, index) => ({
    citationId: idForCitation(citation, index),
    label: labelForCitation(citation),
    sourceClass: ('sourceClass' in citation ? citation.sourceClass : undefined) as never,
    raw: citation,
  }));
}
