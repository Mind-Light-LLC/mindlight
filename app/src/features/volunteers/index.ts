export { default as VolunteersView } from './VolunteersView';

// Mounted inside the Team workspace's Volunteers group since 2026-08-12 (the
// standalone volunteers workspace retired; its tab id aliases to `team`).
// Events, Promote, and Settings subtabs stay unmounted on purpose: placeholder
// data or non-persistent surfaces, per the honest-framing rule.
export { default as VolunteersOverviewSubtab } from './OverviewSubtab';
export { default as VolunteersPeopleSubtab } from './PeopleSubtab';
export { default as VolunteersOpportunitiesSubtab } from './OpportunitiesSubtab';

// The create surface, on the Blueprint side-sheet standard shared with
// Programs, Campaigns and Events. `OpportunityCreateSheet` is the one to mount:
// it owns the write. The sheet and the contract are exported for Phil's staged
// creation path, which needs to validate and preview the same draft.
export { OpportunityCreateSheet } from './blueprint/OpportunityCreateSheet';
export type { OpportunityCreateSheetProps } from './blueprint/OpportunityCreateSheet';
export { VolunteerOpportunityBlueprintSheet } from './blueprint/VolunteerOpportunityBlueprintSheet';
export type { VolunteerOpportunityBlueprintSheetProps } from './blueprint/VolunteerOpportunityBlueprintSheet';
export { VolunteerOpportunityDraftPreview } from './blueprint/VolunteerOpportunityDraftPreview';
export {
  VOLUNTEER_CATEGORY_EMOJI,
  VOLUNTEER_CATEGORY_LABELS,
  VOLUNTEER_CATEGORY_OPTIONS,
  VOLUNTEER_OPPORTUNITY_DRAFT_CONTRACT,
  VOLUNTEER_RECURRENCE_LABELS,
  VOLUNTEER_RECURRENCE_OPTIONS,
  opportunityRecordToDraft,
  toCreateData as volunteerOpportunityToCreateData,
} from './blueprint/volunteerOpportunityDraftContract';
export type {
  VolunteerCategory,
  VolunteerOpportunityDraftPayload,
  VolunteerRecurrence,
} from './blueprint/volunteerOpportunityDraftContract';
