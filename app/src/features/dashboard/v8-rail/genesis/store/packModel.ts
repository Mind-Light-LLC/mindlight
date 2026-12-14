import type { CardSize } from '@features/widgets';
import type { WidgetViewMark } from '@lib/widgetDescriptorV1';

/** Record sets an organization may already hold. Closed list: a pack hint outside it does not typecheck. */
export type RecordSetKey =
  'people' | 'programs' | 'cases' | 'grants' | 'donors' | 'finances' | 'events' | 'team';

/** Fixed display order. It exists so the mapping sentence reads "Programs and People" exactly as the board does. */
export const RECORD_SET_ORDER: readonly RecordSetKey[] = [
  'programs',
  'people',
  'cases',
  'grants',
  'donors',
  'finances',
  'events',
  'team',
];

export const RECORD_SET_LABEL: Readonly<Record<RecordSetKey, string>> = {
  people: 'People',
  programs: 'Programs',
  cases: 'Case Management',
  grants: 'Grants',
  donors: 'Donors',
  finances: 'Finances',
  events: 'Events',
  team: 'Team',
};

/** Who may see a list field. A pack can only tighten access, never loosen what the product already enforces. */
export type PackAudience = 'everyone' | 'staff' | 'program_staff' | 'leads' | 'admins';

export const PACK_AUDIENCE_LABEL: Readonly<Record<PackAudience, string>> = {
  everyone: 'everyone',
  staff: 'staff',
  program_staff: 'program staff only',
  leads: 'leads only',
  admins: 'admins only',
};

/** The column types the Main board offers: Text, Phone, Number, Date, Choice, Long text. */
export type PackFieldType = 'text' | 'phone' | 'number' | 'date' | 'choice' | 'long_text';

export interface PackField {
  key: string;
  /** Sentence case. The field summary lowercases every label after the first. */
  label: string;
  type: PackFieldType;
  /** Present only when type is 'choice'. Option names are structure, not data. */
  choices?: readonly string[];
  audience: PackAudience;
}

/** A list the pack creates. It ships EMPTY. There is deliberately no field here that can hold a row. */
export interface PackList {
  key: string;
  title: string;
  fields: readonly PackField[];
  /** The existing record set this list most likely maps to. null means "always a New list". */
  suggestsRecordSet: RecordSetKey | null;
}

export type PackCardReads =
  { kind: 'list'; listKey: string } | { kind: 'record'; recordSet: RecordSetKey };

/** Closed icon set for card tiles. Unknown ids are impossible by type, so nothing renders a blank tile. */
export type PackCardIconId =
  | 'hourglass'
  | 'calendar-days'
  | 'trending-up'
  | 'clock'
  | 'users'
  | 'user-plus'
  | 'list-checks'
  | 'wallet'
  | 'landmark'
  | 'clipboard-list'
  | 'package'
  | 'truck'
  | 'heart-handshake'
  | 'book-open'
  | 'layout-grid';

export interface PackCard {
  key: string;
  title: string;
  /** One of the nine view marks the product already draws. Drives the thumbnail. */
  mark: WidgetViewMark;
  /** The size line as the board writes it, for example "Table, longest wait first". Starts with the mark's label. */
  shape: string;
  size: CardSize;
  iconId: PackCardIconId;
  reads: PackCardReads;
}

export type PackOrigin =
  { kind: 'mind_light' } | { kind: 'nonprofit'; orgName: string; city: string; verified: boolean };

/** Present only for a listed nonprofit pack. Both values come from the review record, never from the author. */
export interface PackReview {
  /** ISO date, for example 2026-11-18. */
  reviewedOn: string;
  /** Distinct nonprofits that started from this pack. */
  usedBy: number;
}

export interface WorkspacePack {
  id: string;
  name: string;
  /** One line shown under the name for a Mind Light pack. A nonprofit pack's row shows `by {origin.orgName}` instead; its blurb is for search. */
  blurb: string;
  /** A WORKSPACE_ICON_OPTIONS id from @lib/workspaceVisualIdentity. */
  iconId: string;
  /** A WORKSPACE_COLOR_OPTIONS id from @lib/workspaceVisualIdentity. */
  colorId: string;
  origin: PackOrigin;
  review: PackReview | null;
  cards: readonly PackCard[];
  lists: readonly PackList[];
  /** Optional plain-words requirement, for the "cannot build" state. No board pack sets it yet. */
  requires?: string;
}

export type StorePacksState =
  | { status: 'loading' }
  | { status: 'error'; retry: () => void }
  | { status: 'ready'; packs: readonly WorkspacePack[]; truncated: boolean };
