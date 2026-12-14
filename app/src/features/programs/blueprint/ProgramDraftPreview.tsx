import React from 'react';
import { DASHBOARD_TAB_ACCENTS } from '@features/phil';
import { ProgramCard } from '../ProgramsViewComponents/ProgramCard';
import { UNNAMED_PROGRAM } from './ProgramCoverField';
import type { ProgramDraftPayload } from './programDraftContract';

/**
 * Render the REAL Programs record card from a draft payload, inert, as the live
 * preview inside the Blueprint sheet. Not a new card recipe: it maps the draft
 * onto the ProgramCard model and disables interaction so the created record
 * looks identical to the preview once it lands.
 *
 * Exported via the programs barrel so Phil approval cards reuse the same preview
 * from the same contract.
 */
export interface ProgramDraftPreviewProps {
  draft: ProgramDraftPayload;
  accent?: string;
}

const noop = (): void => {};

export function ProgramDraftPreview({
  draft,
  accent = DASHBOARD_TAB_ACCENTS.programs,
}: ProgramDraftPreviewProps): JSX.Element {
  const model = {
    id: 'preview',
    name: draft.name.trim() === '' ? UNNAMED_PROGRAM : draft.name,
    description: draft.description,
    status: draft.status,
    budget: draft.budget,
    color: draft.color,
    location: draft.location,
    staff_count: draft.staff_count,
    beneficiaries_served: draft.beneficiaries_served,
    frequency: draft.frequency,
    category: draft.category,
    // The cover is the point of the preview now: it is the first decision in
    // the composer, and a preview that omitted it would show a category mark
    // while the person was looking at the photo they just uploaded.
    cover_image_url: draft.cover_image_url,
    // The card reads `icon_id`; the draft calls it `iconId`. Without this the
    // preview showed the inferred glyph while the created record showed the
    // chosen one, which is the same class of lie the accent mismatch was.
    icon_id: draft.iconId,
  };

  return (
    <div
      data-testid="program-draft-preview"
      aria-label="Program card preview"
      style={{ pointerEvents: 'none', borderColor: accent }}
    >
      <ProgramCard
        program={model}
        canManage={false}
        onEdit={noop}
        onArchive={noop}
        onDelete={noop}
      />
    </div>
  );
}
