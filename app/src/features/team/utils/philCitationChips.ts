import type { PhilV3Citation } from '@/types/philV3Envelope';
import type { EntityChip } from './teamSystemEvents';

// Which Phil citation kinds map to a navigable platform record, and how they
// present as an entity chip. Non-navigable kinds (chunk, sector, ledger,
// outcome, foundation, user, financial) are intentionally omitted.
const CITATION_TO_CHIP: Partial<
  Record<PhilV3Citation['kind'], { entityKind: EntityChip['kind']; label: string }>
> = {
  program: { entityKind: 'program', label: 'Program' },
  opportunity: { entityKind: 'grant', label: 'Grant' },
  donation: { entityKind: 'donation', label: 'Donation' },
  event: { entityKind: 'event', label: 'Event' },
  campaign: { entityKind: 'campaign', label: 'Campaign' },
  team: { entityKind: 'member', label: 'Team member' },
};

function citationId(citation: PhilV3Citation): string | undefined {
  switch (citation.kind) {
    case 'program':
      return citation.programId;
    case 'opportunity':
      return citation.opportunityId;
    case 'donation':
      return citation.donationId;
    case 'event':
      return citation.eventId;
    case 'campaign':
      return citation.campaignId;
    case 'team':
      return citation.memberId;
    default:
      return undefined;
  }
}

const MAX_CHIPS = 5;

/**
 * Map Phil's validated citations onto entity chips so a chat reply surfaces the
 * platform records it was grounded in. Dedupes by kind+id and caps the count so
 * an answer with many citations does not flood the message.
 */
export function philCitationsToChips(citations: PhilV3Citation[] | undefined): EntityChip[] {
  if (!Array.isArray(citations) || citations.length === 0) return [];
  const chips: EntityChip[] = [];
  const seen = new Set<string>();

  for (const citation of citations) {
    const mapping = CITATION_TO_CHIP[citation.kind];
    if (!mapping) continue;
    const id = citationId(citation);
    const dedupeKey = `${mapping.entityKind}:${id ?? ''}`;
    if (seen.has(dedupeKey)) continue;
    seen.add(dedupeKey);
    chips.push({ kind: mapping.entityKind, id, label: mapping.label });
    if (chips.length >= MAX_CHIPS) break;
  }

  return chips;
}
