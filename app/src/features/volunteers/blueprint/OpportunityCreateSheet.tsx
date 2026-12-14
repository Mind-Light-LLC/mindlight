// dialog-contract: exempt -- 2026-09-02 (D1.1b): create-side wiring only; the dialog is VolunteerOpportunityBlueprintSheet, which renders BlueprintSheet (GlassSheet)
import { useCallback } from 'react';
import { volunteerOpportunitiesApi } from '@api';
import { VolunteerOpportunityBlueprintSheet } from './VolunteerOpportunityBlueprintSheet';

/**
 * The create-side wiring for the volunteer opportunity sheet: owns the one
 * write, so the Overview and Opportunities subtabs mount the same component
 * with the same four props they passed the retired modal.
 *
 * The write throws on error rather than swallowing it. `BlueprintSheet` catches
 * and renders the message inside the sheet with the draft still on screen,
 * which is what the modal's alert dialog could not do: it dismissed to nothing
 * and lost the form.
 */
export interface OpportunityCreateSheetProps {
  isOpen: boolean;
  onClose: () => void;
  nonprofitId?: string;
  /** Existing postings, for the Why now strip and the "run it again" chips. */
  opportunities?: Array<Record<string, unknown>>;
  onCreated?: () => void;
}

export function OpportunityCreateSheet({
  isOpen,
  onClose,
  nonprofitId,
  opportunities = [],
  onCreated,
}: OpportunityCreateSheetProps): JSX.Element {
  const handleSave = useCallback(
    async (formData: Record<string, unknown>): Promise<void> => {
      const { error } = await volunteerOpportunitiesApi.create({
        ...formData,
        nonprofit_id: nonprofitId,
      } as Parameters<typeof volunteerOpportunitiesApi.create>[0]);
      if (error) throw error instanceof Error ? error : new Error(String(error.message ?? error));
      onCreated?.();
      onClose();
    },
    [nonprofitId, onCreated, onClose],
  );

  return (
    <VolunteerOpportunityBlueprintSheet
      open={isOpen}
      onClose={onClose}
      nonprofitId={nonprofitId}
      opportunities={opportunities}
      onSave={handleSave}
    />
  );
}
