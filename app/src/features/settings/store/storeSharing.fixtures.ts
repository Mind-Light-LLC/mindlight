/**
 * Synthetic fixtures for Settings > Workspace Store tests ONLY.
 * Never imported by production code.
 */
import type {
  SharedWorkspaceSummary,
  StorePublishReview,
  StoreResult,
  StoreReviewStatus,
  StoreSharingPort,
  StoreSharingSettings,
  StoreSharingSnapshot,
} from './storeSharingTypes';

export const FIXTURE_ORG_NAME = 'Bayside Housing Collective';

const LANDLORD_REVIEW: StorePublishReview = {
  workspaceId: 'ws-landlord-outreach',
  packName: 'Landlord Outreach',
  accentLabel: 'Warm Amber',
  audienceLabel: 'Housing nonprofit',
  cards: [
    {
      id: 'card-landlords-by-stage',
      title: 'Landlords by stage',
      iconKey: 'chart-column',
      face: {
        kind: 'stage_bars',
        labels: ['Contacted', 'Toured', 'Signed'],
        widths: [100, 58, 30],
      },
      sourceLabel: 'From your Landlords list',
    },
    {
      id: 'card-units-per-month',
      title: 'Units offered each month',
      iconKey: 'chart-column',
      face: { kind: 'column_bars', heights: [35, 55, 42, 70, 60, 85] },
      sourceLabel: 'From your Landlords list',
    },
    {
      id: 'card-follow-ups-due',
      title: 'Follow-ups due',
      iconKey: 'list',
      face: { kind: 'table_rows', columns: ['Landlord', 'Property', 'Due'], rows: 2 },
      sourceLabel: 'From your Landlords list',
    },
    {
      id: 'card-incentives-paid',
      title: 'Incentives paid',
      iconKey: 'dollar-sign',
      face: { kind: 'meter_bars', widths: [64, 38, 81] },
      sourceLabel: 'From Finances, signing bonuses fund',
    },
  ],
  listName: 'Landlords',
  listFields: [
    { label: 'Landlord name', restrictedTo: null },
    { label: 'Property', restrictedTo: null },
    { label: 'Units offered', restrictedTo: null },
    { label: 'Bedrooms', restrictedTo: null },
    { label: 'Rent asked', restrictedTo: null },
    { label: 'Accepts vouchers', restrictedTo: null },
    { label: 'Stage', restrictedTo: null },
    { label: 'Next follow-up', restrictedTo: null },
    { label: 'Owner phone', restrictedTo: 'Housing team only' },
  ],
  removed: [
    {
      id: 'rm-filter',
      kind: 'card_filter',
      title: 'Card filter: Alder Court Apartments',
      reason: 'A property name can point to one landlord. The card now shows every property.',
    },
    {
      id: 'rm-notes',
      kind: 'field',
      title: 'Notes field and its contents',
      reason: 'Free text often holds tenant names. Others can add their own notes field.',
    },
    {
      id: 'rm-author',
      kind: 'author',
      title: 'Author: Maya Okafor',
      reason: 'Shared under Bayside Housing Collective, never a staff name.',
    },
    {
      id: 'rm-records',
      kind: 'records',
      title: '214 landlord records',
      reason: 'Imported from Landlords.xlsx. They stay in your workspace. The list ships empty.',
    },
  ],
  philCheck: {
    cards: 4,
    filters: 2,
    fields: 10,
    checkedAt: '2026-12-01',
    confirmedBy: 'Rosa Delgado',
    confirmedAt: '2026-12-01',
  },
  blockers: [],
  assertions: { noClientInfo: true, acceptedTerms: true },
};

const MOVE_IN_REVIEW: StorePublishReview = {
  workspaceId: 'ws-move-in-supplies',
  packName: 'Move-in Supplies',
  accentLabel: 'Garden Emerald',
  audienceLabel: 'Housing nonprofit',
  cards: [
    {
      id: 'card-kits-by-month',
      title: 'Kits given each month',
      iconKey: 'chart-column',
      face: { kind: 'column_bars', heights: [30, 48, 40, 66, 52] },
      sourceLabel: 'From your Supplies list',
    },
  ],
  listName: 'Supplies',
  listFields: [
    { label: 'Item', restrictedTo: null },
    { label: 'Quantity on hand', restrictedTo: null },
    { label: 'Recipient household', restrictedTo: 'Housing team only' },
  ],
  removed: [],
  philCheck: {
    cards: 1,
    filters: 0,
    fields: 3,
    checkedAt: '2026-12-01',
    confirmedBy: null,
    confirmedAt: null,
  },
  blockers: [
    {
      id: 'bl-household-field',
      title: 'A field name looks like a client detail',
      detail: 'Recipient household can point to one family. Rename it or remove it.',
    },
    {
      id: 'bl-no-cards',
      title: 'Only one card',
      detail: 'A pack needs at least two cards so others can see how it fits together.',
    },
  ],
  assertions: { noClientInfo: false, acceptedTerms: false },
};

const RAPID_REVIEW: StorePublishReview = {
  workspaceId: 'ws-rapid-rehousing',
  packName: 'Rapid Rehousing Placements',
  accentLabel: 'Case Blue',
  audienceLabel: 'Housing nonprofit',
  cards: [
    {
      id: 'card-case-reviews-due',
      title: 'Case reviews due',
      iconKey: 'list',
      face: { kind: 'table_rows', columns: ['Household', 'Program', 'Due'], rows: 2 },
      sourceLabel: 'From your Placements list',
    },
    {
      id: 'card-households-housed',
      title: 'Households housed',
      iconKey: 'chart-column',
      face: { kind: 'column_bars', heights: [22, 38, 49, 57, 63, 80] },
      sourceLabel: 'From your Placements list',
    },
    {
      id: 'card-placements-by-stage',
      title: 'Placements by stage',
      iconKey: 'chart-column',
      face: {
        kind: 'stage_bars',
        labels: ['Referred', 'Matched', 'Housed'],
        widths: [100, 62, 41],
      },
      sourceLabel: 'From your Placements list',
    },
    {
      id: 'card-move-ins-per-month',
      title: 'Move-ins each month',
      iconKey: 'chart-column',
      face: { kind: 'column_bars', heights: [28, 44, 52, 47, 66, 74] },
      sourceLabel: 'From your Placements list',
    },
    {
      id: 'card-assistance-paid',
      title: 'Assistance paid',
      iconKey: 'dollar-sign',
      face: { kind: 'meter_bars', widths: [72, 45, 58] },
      sourceLabel: 'From Finances, rapid rehousing fund',
    },
  ],
  listName: 'Placements',
  listFields: [
    { label: 'Household code', restrictedTo: null },
    { label: 'Program', restrictedTo: null },
    { label: 'Referral date', restrictedTo: null },
    { label: 'Bedrooms needed', restrictedTo: null },
    { label: 'Stage', restrictedTo: null },
    { label: 'Move-in date', restrictedTo: null },
    { label: 'Case lead', restrictedTo: 'Housing team only' },
  ],
  removed: [],
  philCheck: {
    cards: 5,
    filters: 0,
    fields: 7,
    checkedAt: '2026-10-30',
    confirmedBy: 'Rosa Delgado',
    confirmedAt: '2026-10-30',
  },
  blockers: [],
  assertions: { noClientInfo: true, acceptedTerms: true },
};

export const FIXTURE_WORKSPACES: readonly SharedWorkspaceSummary[] = [
  {
    id: 'ws-rapid-rehousing',
    name: 'Rapid Rehousing Placements',
    iconId: 'housing',
    colorId: 'cases',
    status: 'listed',
    cardCount: 5,
    listCount: 1,
    usedByCount: 14,
    lastUpdatedAt: '2026-11-18',
    submittedAt: '2026-10-30',
    blockerCount: 0,
    railId: 'custom:programs:rapid-rehousing-placements',
  },
  {
    id: 'ws-landlord-outreach',
    name: 'Landlord Outreach',
    iconId: 'mentoring',
    colorId: 'gold',
    status: 'in_review',
    cardCount: 4,
    listCount: 1,
    usedByCount: null,
    lastUpdatedAt: '2026-12-01',
    submittedAt: '2026-12-01',
    blockerCount: 0,
    railId: 'custom:programs:landlord-outreach',
  },
  {
    id: 'ws-move-in-supplies',
    name: 'Move-in Supplies',
    iconId: 'pantry',
    colorId: 'emerald',
    status: 'draft',
    cardCount: 1,
    listCount: 1,
    usedByCount: null,
    lastUpdatedAt: '2026-11-29',
    submittedAt: null,
    blockerCount: 2,
    railId: 'custom:programs:move-in-supplies',
  },
];

export const FIXTURE_LOADED: StoreSharingSnapshot = {
  orgName: FIXTURE_ORG_NAME,
  settings: { staffMayStartFromStore: true, neverListPublicly: false },
  workspaces: FIXTURE_WORKSPACES,
  reviews: {
    'ws-rapid-rehousing': RAPID_REVIEW,
    'ws-landlord-outreach': LANDLORD_REVIEW,
    'ws-move-in-supplies': MOVE_IN_REVIEW,
  },
  shareable: [
    { id: 'ws-case-notes', name: 'Case Notes Review', iconId: 'cases', colorId: 'cases' },
    { id: 'ws-volunteer-shifts', name: 'Volunteer Shifts', iconId: 'community', colorId: 'team' },
  ],
};

export const FIXTURE_EMPTY: StoreSharingSnapshot = {
  orgName: FIXTURE_ORG_NAME,
  settings: { staffMayStartFromStore: true, neverListPublicly: false },
  workspaces: [],
  reviews: {},
  shareable: FIXTURE_LOADED.shareable,
};

export const FIXTURE_NEVER_LIST_ON: StoreSharingSnapshot = {
  ...FIXTURE_LOADED,
  settings: { staffMayStartFromStore: true, neverListPublicly: true },
};

export const FIXTURE_NEEDS_DATA_SELECTED_ID = 'ws-move-in-supplies';

export const FIXTURE_STATUS_VARIANTS: Readonly<Record<StoreReviewStatus, SharedWorkspaceSummary>> =
  {
    draft: FIXTURE_WORKSPACES[2],
    submitted: { ...FIXTURE_WORKSPACES[1], status: 'submitted' },
    in_review: FIXTURE_WORKSPACES[1],
    listed: FIXTURE_WORKSPACES[0],
  };

export const FIXTURE_EXPECTED_COPY = {
  groupTitle: 'Shared by Bayside Housing Collective',
  groupDescription: 'Three workspaces. Each one is reviewed by Mind Light before it is listed.',
  listedMeta: 'Used by 14 nonprofits. Last updated Nov 18. 5 cards, 1 list.',
  inReviewMeta:
    'Submitted Dec 1 by your team. Review usually takes 3 business days. 4 cards, 1 list.',
  draftMeta: 'Not submitted. Phil found 2 things to fix before it can be shared.',
  removedCount: '4 items',
  provenance: 'Phil checked 4 cards, 2 filters and 10 fields on Dec 1. Rosa Delgado confirmed.',
  previewSub: 'Warm Amber. 4 cards, 1 list.',
} as const;

export function createFixtureStoreSharingPort(
  initial: StoreSharingSnapshot = FIXTURE_LOADED,
): StoreSharingPort {
  let state: StoreSharingSnapshot = structuredClone(initial);

  return {
    async load(): Promise<StoreResult<StoreSharingSnapshot>> {
      return { data: structuredClone(state), error: null };
    },
    async saveSettings(
      _nonprofitId: string,
      patch: Partial<StoreSharingSettings>,
    ): Promise<StoreResult<StoreSharingSettings>> {
      state = { ...state, settings: { ...state.settings, ...patch } };
      return { data: { ...state.settings }, error: null };
    },
    async startDraft(
      _nonprofitId: string,
      workspaceId: string,
    ): Promise<StoreResult<SharedWorkspaceSummary>> {
      const candidate = state.shareable.find((item) => item.id === workspaceId);
      const created: SharedWorkspaceSummary = {
        id: workspaceId,
        name: candidate?.name ?? workspaceId,
        iconId: candidate?.iconId ?? 'general',
        colorId: candidate?.colorId ?? 'cases',
        status: 'draft',
        cardCount: 2,
        listCount: 1,
        usedByCount: null,
        lastUpdatedAt: '2026-12-02',
        submittedAt: null,
        blockerCount: 0,
        railId: null,
      };
      state = {
        ...state,
        workspaces: [...state.workspaces, created],
        shareable: state.shareable.filter((item) => item.id !== workspaceId),
      };
      return { data: created, error: null };
    },
    async submitForReview(
      _nonprofitId: string,
      workspaceId: string,
    ): Promise<StoreResult<SharedWorkspaceSummary>> {
      const found = state.workspaces.find((w) => w.id === workspaceId);
      if (!found) return { data: null, error: new Error('Workspace not found') };
      const updated: SharedWorkspaceSummary = {
        ...found,
        status: 'submitted',
        submittedAt: '2026-12-02',
      };
      state = {
        ...state,
        workspaces: state.workspaces.map((w) => (w.id === workspaceId ? updated : w)),
      };
      return { data: updated, error: null };
    },
    async withdraw(
      _nonprofitId: string,
      workspaceId: string,
    ): Promise<StoreResult<SharedWorkspaceSummary>> {
      const found = state.workspaces.find((w) => w.id === workspaceId);
      if (!found) return { data: null, error: new Error('Workspace not found') };
      const updated: SharedWorkspaceSummary = {
        ...found,
        status: 'draft',
        submittedAt: null,
      };
      state = {
        ...state,
        workspaces: state.workspaces.map((w) => (w.id === workspaceId ? updated : w)),
      };
      return { data: updated, error: null };
    },
  };
}
