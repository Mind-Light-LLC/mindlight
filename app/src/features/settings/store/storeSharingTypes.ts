/** The four steps of the review stepper, in order. */
export type StoreReviewStatus = 'draft' | 'submitted' | 'in_review' | 'listed';

export const STORE_REVIEW_STEPS: readonly StoreReviewStatus[] = [
  'draft',
  'submitted',
  'in_review',
  'listed',
] as const;

/** Result envelope, matching the `{ data, error }` shape `@api` domains return. */
export type StoreResult<T> = { data: T; error: null } | { data: null; error: Error };

export interface StoreSharingSettings {
  /** Switch 1: staff may browse the store when they make a new workspace. */
  staffMayStartFromStore: boolean;
  /** Switch 2: nothing this organization makes can be listed; its name is hidden. */
  neverListPublicly: boolean;
}

/** A blocker Phil found in a Draft that must be fixed before it can be shared. */
export interface StoreBlocker {
  id: string;
  title: string;
  detail: string;
}

/** One row of the "Shared by" list. `iconId` and `colorId` key into @lib/workspaceVisualIdentity. */
export interface SharedWorkspaceSummary {
  id: string;
  name: string;
  /** Key of WORKSPACE_ICON_OPTIONS. */
  iconId: string;
  /** Key of WORKSPACE_COLOR_OPTIONS. */
  colorId: string;
  status: StoreReviewStatus;
  cardCount: number;
  listCount: number;
  /** Only meaningful when status is 'listed'. */
  usedByCount: number | null;
  /** ISO date (UTC midnight is fine). Shown as "Nov 18". */
  lastUpdatedAt: string | null;
  /** ISO date the pack was submitted. Null for a draft. */
  submittedAt: string | null;
  /** Count of unresolved blockers (draft only). */
  blockerCount: number;
  /**
   * The workspace's id in the rail toolkit, `custom:<base>:<slug>` where base is one of
   * financials, donors, programs, grants. Null when the rail has no row for it.
   */
  railId: string | null;
}

/** A visual face for a mini card in the pack preview. Shapes only, never real data. */
export type PackFace =
  | {
      kind: 'stage_bars';
      labels: readonly [string, string, string];
      widths: readonly [number, number, number];
    }
  | { kind: 'column_bars'; heights: readonly number[] }
  | { kind: 'table_rows'; columns: readonly [string, string, string]; rows: number }
  | { kind: 'meter_bars'; widths: readonly number[] };

/** Lucide icon keys the mini cards may use. */
export type PackCardIconKey = 'chart-column' | 'list' | 'dollar-sign';

export interface PackCardPreview {
  id: string;
  title: string;
  iconKey: PackCardIconKey;
  face: PackFace;
  /** "From your Landlords list" or "From Finances, signing bonuses fund". */
  sourceLabel: string;
}

export interface PackListField {
  label: string;
  /** Present when the field is limited to a team, for example "Housing team only". */
  restrictedTo: string | null;
}

export type StoreRemovedKind = 'card_filter' | 'field' | 'author' | 'records';

/** One thing Phil removed from the pack before sharing. Shown struck through. */
export interface StoreRemovedItem {
  id: string;
  kind: StoreRemovedKind;
  title: string;
  reason: string;
}

/** Provenance for the Phil check. `confirmedBy` null means nobody has confirmed yet. */
export interface StorePhilCheck {
  cards: number;
  filters: number;
  fields: number;
  checkedAt: string;
  confirmedBy: string | null;
  confirmedAt: string | null;
}

export interface StoreReviewNote {
  id: string;
  author: string;
  /** ISO date. */
  at: string;
  text: string;
}

export interface StorePublishReview {
  workspaceId: string;
  packName: string;
  /** Label of the color option, for example "Warm Amber". */
  accentLabel: string;
  /** Audience tag, for example "Housing nonprofit". */
  audienceLabel: string;
  cards: readonly PackCardPreview[];
  listName: string;
  listFields: readonly PackListField[];
  removed: readonly StoreRemovedItem[];
  philCheck: StorePhilCheck;
  blockers: readonly StoreBlocker[];
  /** The two explicit confirmations. Both true once the pack has been submitted. */
  assertions: { noClientInfo: boolean; acceptedTerms: boolean };
  /** Reviewer notes shown by "View review notes". Omitted means none yet. */
  reviewNotes?: readonly StoreReviewNote[];
}

export interface ShareableWorkspace {
  id: string;
  name: string;
  iconId: string;
  colorId: string;
}

export interface StoreSharingSnapshot {
  orgName: string;
  settings: StoreSharingSettings;
  workspaces: readonly SharedWorkspaceSummary[];
  /** Keyed by workspace id. A listed or submitted pack always has one. */
  reviews: Readonly<Record<string, StorePublishReview>>;
  shareable: readonly ShareableWorkspace[];
}

export interface StoreSharingAssertions {
  noClientInfo: boolean;
  acceptedTerms: boolean;
}

/** The seam. The unavailable port and the fixture port both implement this. */
export interface StoreSharingPort {
  load(nonprofitId: string): Promise<StoreResult<StoreSharingSnapshot>>;
  saveSettings(
    nonprofitId: string,
    patch: Partial<StoreSharingSettings>,
  ): Promise<StoreResult<StoreSharingSettings>>;
  startDraft(
    nonprofitId: string,
    workspaceId: string,
  ): Promise<StoreResult<SharedWorkspaceSummary>>;
  submitForReview(
    nonprofitId: string,
    workspaceId: string,
    assertions: { noClientInfo: true; acceptedTerms: true },
  ): Promise<StoreResult<SharedWorkspaceSummary>>;
  withdraw(nonprofitId: string, workspaceId: string): Promise<StoreResult<SharedWorkspaceSummary>>;
}
