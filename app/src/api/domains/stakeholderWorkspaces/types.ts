/**
 * Types for scope-safe stakeholder workspaces, store rows, and card layouts.
 *
 * Every record is keyed by `workspaceScopeId`, a text id that holds either a
 * `nonprofits.id` value or a `stakeholder_principals.id` rendered as text. The
 * same calls therefore work for a nonprofit workspace and for a board,
 * foundation, corporate, donor, or beneficiary principal whose nonprofit id is
 * null. Names carry a `Workspace`/`Store`/`Card` prefix so they never collide
 * with the principal domain when re-exported through the `@api` barrel.
 */

export const CARD_SIZE_SPANS = ['1x1', '2x1', '2x2', '4x1'] as const;
export type CardSizeSpan = (typeof CARD_SIZE_SPANS)[number];

export const STAKEHOLDER_STENCIL_KINDS = [
  'figure',
  'actions',
  'feed',
  'pipeline',
  'calendar',
  'chart',
  'checklist',
  'roster',
  'goal',
  'setup',
] as const;
export type StakeholderStencilKind = (typeof STAKEHOLDER_STENCIL_KINDS)[number];

export const STAKEHOLDER_CHART_VARIANTS = [
  'bars',
  'area',
  'spark',
  'donut',
  'meters',
  'strip',
  'sankey',
  'gantt',
] as const;
export type StakeholderChartVariant = (typeof STAKEHOLDER_CHART_VARIANTS)[number];

export type StakeholderStencilSpec =
  | { readonly kind: Exclude<StakeholderStencilKind, 'chart'> }
  | { readonly kind: 'chart'; readonly variant: StakeholderChartVariant };

export type StakeholderCardFrameStatus = 'loading' | 'error' | 'not-connected' | 'empty' | 'ready';

export const WORKSPACE_STAKEHOLDER_KINDS = [
  'nonprofit',
  'board',
  'foundation',
  'corporate',
  'donor',
  'beneficiary',
] as const;
export type WorkspaceStakeholderKind = (typeof WORKSPACE_STAKEHOLDER_KINDS)[number];

export const WORKSPACE_ROLE_TIERS = ['owner', 'admin', 'approver', 'member', 'observer'] as const;
export type WorkspaceRoleTier = (typeof WORKSPACE_ROLE_TIERS)[number];

export type WorkspaceScopeKind = 'nonprofit' | 'principal';

export const WORKSPACE_SOURCE_MODES = ['describe', 'store', 'csv', 'template'] as const;
export type WorkspaceSourceMode = (typeof WORKSPACE_SOURCE_MODES)[number];

export const STORE_ROW_ORIGINS = ['manual', 'csv', 'describe', 'template', 'phil'] as const;
export type StoreRowOrigin = (typeof STORE_ROW_ORIGINS)[number];

export const STORE_COLUMN_TYPES = ['currency', 'number', 'date', 'status', 'text'] as const;
export type StoreColumnType = (typeof STORE_COLUMN_TYPES)[number];

export type StoreCellValue = string | number | null;
export type StoreRowData = Record<string, StoreCellValue>;

export interface StoreSchemaColumn {
  /** Stable snake_case key used inside `row_data`. */
  key: string;
  /** Human header as it appeared in the source. */
  label: string;
  type: StoreColumnType;
  /** Distinct values, only for `status` columns. */
  options?: string[];
}

export interface StakeholderCustomWorkspace {
  id: string;
  workspaceScopeId: string;
  scopeKind: WorkspaceScopeKind;
  slug: string;
  label: string;
  iconName: string;
  colorId: string;
  sourceMode: WorkspaceSourceMode;
  schemaColumns: StoreSchemaColumn[];
  provenanceSummary: string;
  sortOrder: number;
  createdBy: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface CreateCustomWorkspaceInput {
  workspaceScopeId: string;
  scopeKind: WorkspaceScopeKind;
  label: string;
  slug?: string;
  iconName?: string;
  colorId?: string;
  sourceMode?: WorkspaceSourceMode;
  schemaColumns?: StoreSchemaColumn[];
  provenanceSummary?: string;
  sortOrder?: number;
}

export type UpdateCustomWorkspaceInput = Partial<
  Pick<
    StakeholderCustomWorkspace,
    'label' | 'iconName' | 'colorId' | 'schemaColumns' | 'provenanceSummary' | 'sortOrder'
  >
>;

export interface StakeholderStoreRow {
  id: string;
  workspaceId: string;
  workspaceScopeId: string;
  rowData: StoreRowData;
  sourceOrigin: StoreRowOrigin;
  provenanceRef: string | null;
  createdBy: string | null;
  createdAt: string;
}

export interface InsertStoreRowInput {
  workspaceId: string;
  workspaceScopeId: string;
  rowData: StoreRowData;
  sourceOrigin?: StoreRowOrigin;
  provenanceRef?: string | null;
}

export interface CsvStoreImportResult {
  insertedCount: number;
  skippedRowCount: number;
  truncated: boolean;
  columns: StoreSchemaColumn[];
  /** Provenance tag stamped on every imported row (`csv:<file>@<iso>`). */
  provenanceTag: string;
}

export interface StakeholderCardLayout {
  id: string | null;
  workspaceScopeId: string;
  roomKey: string;
  cardKey: string;
  sizeSpan: CardSizeSpan;
  positionIndex: number;
  hidden: boolean;
  config: Record<string, unknown>;
  updatedAt: string | null;
}

export interface CardLayoutInput {
  cardKey: string;
  sizeSpan: CardSizeSpan;
  positionIndex: number;
  hidden?: boolean;
  config?: Record<string, unknown>;
}

export type StakeholderWorkspaceErrorCode =
  'missing_scope' | 'invalid_input' | 'not_signed_in' | 'query_failed' | 'malformed_row';

export class StakeholderWorkspaceError extends Error {
  readonly code: StakeholderWorkspaceErrorCode;

  constructor(code: StakeholderWorkspaceErrorCode, message: string) {
    super(message);
    this.name = 'StakeholderWorkspaceError';
    this.code = code;
  }
}

export function isCardSizeSpan(value: unknown): value is CardSizeSpan {
  return typeof value === 'string' && (CARD_SIZE_SPANS as readonly string[]).includes(value);
}

export function isStoreColumnType(value: unknown): value is StoreColumnType {
  return typeof value === 'string' && (STORE_COLUMN_TYPES as readonly string[]).includes(value);
}
