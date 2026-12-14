import React from 'react';
import {
  BlueprintSheet,
  WhyNowStrip,
  draftCompletion,
  type WhyNowSuggestion,
} from '@features/creation-studio';
import { DASHBOARD_TAB_ACCENTS } from '@features/phil';
import { useVolunteerWhyNow } from './useVolunteerWhyNow';
import { VolunteerOpportunityComposer } from './VolunteerOpportunityComposer';
import { VolunteerOpportunityDraftPreview } from './VolunteerOpportunityDraftPreview';
import {
  VOLUNTEER_OPPORTUNITY_DRAFT_CONTRACT,
  opportunityRecordToDraft,
  toCreateData,
  type VolunteerOpportunityDraftPayload,
} from './volunteerOpportunityDraftContract';

/**
 * The volunteer-opportunity Blueprint sheet: the record-agnostic
 * `BlueprintSheet` composed with the typed composer, the Why now strip, and a
 * live preview of the real opportunity card.
 *
 * Replaces `OpportunityCreateModal`, a centred four-step wizard that showed one
 * quarter of the form at a time and never showed the record being made. Same
 * fields, same columns, same `volunteerOpportunitiesApi.create` call at the
 * end; what it gains is the side-panel shape Programs, Campaigns and Events
 * already create in, and a contract that validates before the write instead of
 * a `canProceed` check per step.
 *
 * CREATE ONLY, on purpose. The Programs sheet takes a `mode` because Programs
 * has an edit affordance and a `toUpdateData` to serve it. Nothing in the
 * product edits a volunteer opportunity yet: neither `OpportunityCard` nor
 * `OpportunitiesTable` offers the action. A `mode="edit"` here would have
 * relabelled the button "Save changes" and then posted a create payload, so it
 * is absent rather than dormant. Adding edit means adding `toUpdateData` and an
 * entry point in the same change.
 */
export interface VolunteerOpportunityBlueprintSheetProps {
  open: boolean;
  onClose: () => void;
  /** Prefill, e.g. from a Phil-staged draft. Defaults to an empty one. */
  initialDraft?: VolunteerOpportunityDraftPayload;
  nonprofitId?: string;
  /** The org's existing postings. Feeds Why now; never refetched here. */
  opportunities?: Array<Record<string, unknown>>;
  // eslint-disable-next-line no-unused-vars
  onSave: (formData: Record<string, unknown>) => Promise<void> | void;
  accent?: string;
}

export function VolunteerOpportunityBlueprintSheet({
  open,
  onClose,
  initialDraft,
  nonprofitId,
  opportunities = [],
  onSave,
  accent = DASHBOARD_TAB_ACCENTS.volunteers,
}: VolunteerOpportunityBlueprintSheetProps): JSX.Element {
  const [draft, setDraft] = React.useState<VolunteerOpportunityDraftPayload>(
    () => initialDraft ?? VOLUNTEER_OPPORTUNITY_DRAFT_CONTRACT.empty(),
  );
  const [issues, setIssues] = React.useState<Array<{ field: string; message: string }>>([]);
  const [error, setError] = React.useState<string | null>(null);
  const [busy, setBusy] = React.useState(false);

  // Reset on each open, not only when `initialDraft` changes: most callers
  // mount this for creation and pass no draft at all, and a sheet that reopened
  // holding the last attempt would silently re-post it.
  React.useEffect(() => {
    if (!open) return;
    setDraft(initialDraft ?? VOLUNTEER_OPPORTUNITY_DRAFT_CONTRACT.empty());
    setIssues([]);
    setError(null);
    setBusy(false);
  }, [initialDraft, open]);

  const { facts, suggestions } = useVolunteerWhyNow({ nonprofitId, opportunities });

  const patch = (partial: Partial<VolunteerOpportunityDraftPayload>): void =>
    setDraft((prev) => ({ ...prev, ...partial }));

  const fieldError = (field: string): string | undefined =>
    issues.find((issue) => issue.field === field)?.message;

  const handlePrimary = async (): Promise<void> => {
    const result = VOLUNTEER_OPPORTUNITY_DRAFT_CONTRACT.validate(draft);
    // `in` narrowing rather than the boolean discriminant: this repo compiles
    // with strictNullChecks off, where discriminated-union narrowing does not
    // fire. Same reason as the Programs sheet.
    if ('issues' in result) {
      setIssues(result.issues);
      setError(null);
      return;
    }
    setIssues([]);
    setError(null);
    setBusy(true);
    try {
      await onSave(toCreateData(result.draft));
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Could not save. Your changes are kept.');
    } finally {
      setBusy(false);
    }
  };

  /**
   * Seed from one of the org's own past postings. Dates are dropped: a repeat
   * is the same shift on a new day, and carrying last month's date forward is
   * how a posting goes out already expired.
   */
  const handleSuggestion = (suggestion: WhyNowSuggestion): void => {
    const source = opportunities.find((record) => record.id === suggestion.id);
    if (!source) return;
    const seeded = opportunityRecordToDraft(source);
    setDraft({
      ...seeded,
      start_date: null,
      start_time: null,
      end_date: null,
      end_time: null,
      status: 'active',
    });
    setIssues([]);
  };

  // Title and category are what the contract requires, so they weigh double.
  const completion = draftCompletion([
    { value: draft.title, required: true },
    { value: draft.category, required: true },
    { value: draft.description },
    { value: draft.is_virtual ? 'virtual' : draft.address },
    { value: draft.start_date },
    { value: draft.start_time },
    { value: draft.end_date },
    { value: draft.volunteers_needed },
    { value: draft.requirements },
    { value: draft.contact_name },
    { value: draft.contact_email },
  ]);

  return (
    <BlueprintSheet
      open={open}
      onClose={onClose}
      title="New volunteer opportunity"
      ariaLabel="Create a volunteer opportunity"
      accent={accent}
      whyNow={
        <WhyNowStrip
          facts={facts}
          suggestions={suggestions}
          onSelectSuggestion={handleSuggestion}
          accent={accent}
        />
      }
      composer={
        <VolunteerOpportunityComposer
          draft={draft}
          accent={accent}
          patch={patch}
          fieldError={fieldError}
        />
      }
      preview={<VolunteerOpportunityDraftPreview draft={draft} accent={accent} />}
      primaryLabel="Create opportunity"
      onPrimary={() => void handlePrimary()}
      busy={busy}
      error={error}
      completion={completion}
      data-testid="volunteer-opportunity-blueprint-sheet"
    />
  );
}
