import React from 'react';
import type { PhilCitation } from '@/types/philEnvelope';
import { PhilCitationPill, PhilCitationRow } from '../PhilCitationPill';
import { mapPhilCitationsToSourceCitations } from '../../runtime/assistant-session/mapEnvelopeHelpers';
import { usePhilCitationNames } from '../../citations/PhilCitationNamesContext';
import { extractCitationUrl, groupCitationsByKind } from '../phil-chat-messages/citationGrouping';

/**
 * Per-block evidence row: renders a block's `block.citations` as a wrapped row of
 * `PhilCitationPill`s, so validated evidence the skill attached to a prose / metric
 * / table / callout block is surfaced at the answer instead of dropped at render.
 *
 * This mirrors the legacy `PhilInlineCitations` message-level surface, but scoped
 * to one block, and groups and names through the SAME `groupCitationsByKind`, so
 * three cited transactions read "3 transactions since Aug 4, 2026" with the
 * Finances dot rather than three pills that all say "Source" (live, 2026-11-13).
 * Like the inline surface it only makes a pill interactive when the citation
 * resolves to a workspace tab AND the host supplied an `onCitationActivate`
 * handler (the block-registry citations channel). A pill with no tab (a RAG
 * chunk or the user's own words) renders non-interactive rather than navigating
 * nowhere.
 *
 * Returns null for an absent / empty list, so a block with no citations renders
 * byte-unchanged from before (the presentational blocks stay minimal).
 */
export interface PhilBlockCitationsProps {
  citations?: PhilCitation[] | null;
  /** The block-registry citations channel: navigate to a citation's source tab. */
  onCitationActivate?: (citation: PhilCitation) => void;
  /** Merged onto the row container (e.g. cell-aligned padding inside a table). */
  style?: React.CSSProperties;
  'data-testid'?: string;
}

export function PhilBlockCitations({
  citations,
  onCitationActivate,
  style,
  'data-testid': testId = 'phil-block-citations',
}: PhilBlockCitationsProps) {
  const names = usePhilCitationNames();

  if (!Array.isArray(citations) || citations.length === 0) return null;

  const groups = groupCitationsByKind(mapPhilCitationsToSourceCitations(citations), names);
  if (groups.length === 0) return null;

  return (
    <PhilCitationRow data-testid={testId} style={style}>
      {groups.map((group) => {
        const raw = group.lead.raw;
        const canActivate = Boolean(onCitationActivate && group.navTarget);
        return (
          <PhilCitationPill
            key={`${group.kind}:${group.lead.citationId}`}
            citationId={group.lead.citationId}
            label={group.label}
            url={extractCitationUrl(group.lead)}
            sourceClass={group.lead.sourceClass ?? null}
            tone={group.tone}
            onActivate={canActivate ? () => onCitationActivate?.(raw) : undefined}
          />
        );
      })}
    </PhilCitationRow>
  );
}
