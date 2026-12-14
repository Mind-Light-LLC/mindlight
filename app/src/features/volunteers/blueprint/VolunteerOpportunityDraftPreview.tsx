import { DASHBOARD_TAB_ACCENTS } from '@features/phil';
import { OpportunityCard } from '../opportunities-subtab/OpportunityCard';
import {
  composeLocalTimestamp,
  type VolunteerOpportunityDraftPayload,
} from './volunteerOpportunityDraftContract';

/**
 * Render the REAL opportunity record card from a draft payload, inert, as the
 * live preview inside the Blueprint sheet. Same move as
 * `ProgramDraftPreview`: not a second card recipe, just the draft mapped onto
 * the card's model, so what lands looks like what was previewed.
 *
 * `id` is deliberately absent. The card only mounts its signup list when it has
 * one, and a preview has nobody signed up to fetch.
 */
export interface VolunteerOpportunityDraftPreviewProps {
  draft: VolunteerOpportunityDraftPayload;
  accent?: string;
}

export function VolunteerOpportunityDraftPreview({
  draft,
  accent = DASHBOARD_TAB_ACCENTS.volunteers,
}: VolunteerOpportunityDraftPreviewProps): JSX.Element {
  const model = {
    title: draft.title.trim() === '' ? 'Untitled opportunity' : draft.title,
    description: draft.description,
    category: draft.category ?? 'general',
    // The local composition, not the raw date: the card reads this back through
    // toLocaleDateString, so a UTC-midnight value would preview the day before.
    start_date: composeLocalTimestamp(draft.start_date, draft.start_time),
    volunteers_needed: draft.volunteers_needed ?? 0,
    volunteers_filled: 0,
    status: draft.status,
    location: draft.location,
    is_virtual: draft.is_virtual,
    city: draft.city,
    state: draft.state,
  };

  return (
    <div
      data-testid="volunteer-opportunity-draft-preview"
      aria-label="Opportunity card preview"
      style={{ pointerEvents: 'none', borderColor: accent }}
    >
      <OpportunityCard opportunity={model} />
    </div>
  );
}
