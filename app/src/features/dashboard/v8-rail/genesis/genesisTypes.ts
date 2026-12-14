import type { StoreSchemaColumn, WidgetProposalProvenance } from '@api';
import type { WidgetViewDataset, WidgetViewMark } from '@lib/widgetDescriptorV1';

/** The six column types supported in the Describe it tab. */
export const GENESIS_COLUMN_TYPES = [
  'text',
  'long_text',
  'number',
  'date',
  'phone',
  'choice',
] as const;
export type GenesisColumnType = (typeof GENESIS_COLUMN_TYPES)[number];

/**
 * Who can see a column. Mirrors CUSTOM_VIEW_SCOPES in
 * src/api/domains/widgets/viewCardsApi.ts.
 */
export const GENESIS_AUDIENCES = [
  'all_allowed',
  'staff_and_up',
  'directors_and_up',
  'leadership_only',
] as const;
export type GenesisAudience = (typeof GENESIS_AUDIENCES)[number];

export const GENESIS_MAX_DESCRIPTION = 1200;
export const GENESIS_MAX_COLUMNS = 40;
export const GENESIS_MAX_SHEET_ROWS = 10000;
export const GENESIS_MAX_SHEET_BYTES = 5 * 1024 * 1024;

/** Active tab in the workspace genesis popover. */
export type GenesisMode = 'describe' | 'store';

/** What the browser reads from a file. Local only. */
export interface SheetColumn {
  header: string;
  type: GenesisColumnType;
  audience: GenesisAudience;
  /** Distinct values, computed in the browser for a choice column. Never sent to Phil. */
  choiceOptions?: readonly string[];
}

export interface SheetPreview {
  fileName: string;
  sheetName: string;
  rowCount: number;
  columns: readonly SheetColumn[];
}

/** What is sent to Phil about the sheet: names and types only. */
export interface GenesisSheetSummary {
  fileName: string;
  sheetName: string;
  rowCount: number;
  columns: readonly { header: string; type: GenesisColumnType }[];
}

export type GenesisSourcePage = 'grants' | 'donors' | 'programs' | 'financials' | 'verification';

export type GenesisCardSource =
  | {
      kind: 'record';
      page: GenesisSourcePage;
      /** Words after "From ", for example "Case Management". */
      fromLabel: string;
      /** Optional suffix such as ", 3 awards". Only filled where an existing @api read returns the count. */
      count?: { value: number; noun: string };
    }
  | { kind: 'new_list'; listName: string }
  | { kind: 'sheet'; fileName: string; rowCount: number };

export type GenesisCardSpec =
  | { kind: 'registry'; key: string }
  | { kind: 'view'; dataset: WidgetViewDataset; mark: WidgetViewMark }
  | { kind: 'list'; listName: string; mark: WidgetViewMark };

export interface GenesisProposedCard {
  /** Unique inside the proposal. Matches GENESIS_CARD_KEY_PATTERN. */
  key: string;
  /** 3 to 80 characters. */
  title: string;
  /** One plain sentence. Row tooltip and screen reader description. */
  reason: string;
  source: GenesisCardSource;
  spec: GenesisCardSpec;
}

export type GenesisCannotShowReason =
  'no_data_source' | 'role' | 'unsupported' | 'lists_unavailable';

export interface GenesisCannotShow {
  topic: string;
  reason: GenesisCannotShowReason;
  detail: string;
}

export interface GenesisProposalV1 {
  version: 1;
  kind: 'proposal';
  /** 1 to 60 characters. */
  name: string;
  /** One of the 25 ids in WORKSPACE_ICON_OPTIONS (src/lib/workspaceVisualIdentity.ts). */
  iconId: string;
  /** One of the 10 ids in WORKSPACE_COLOR_OPTIONS. */
  colorId: string;
  cards: readonly GenesisProposedCard[];
  cannotShow: readonly GenesisCannotShow[];
  provenance: WidgetProposalProvenance;
}

export const GENESIS_ERROR_CODES = [
  'unauthorized',
  'forbidden',
  'widgets_off',
  'quota_exhausted',
  'invalid_request',
  'request_too_large',
  'invalid_proposal',
  'provider_unavailable',
  'usage_unavailable',
  'unavailable',
] as const;
export type GenesisErrorCode = (typeof GENESIS_ERROR_CODES)[number];

export type GenesisPhase =
  'idle' | 'proposing' | 'proposed' | 'editing' | 'confirming' | 'saved' | 'cannot_build' | 'error';

export interface EditableCard extends GenesisProposedCard {
  checked: boolean;
  origin: 'phil' | 'user';
}

/** Third argument of NewWorkspaceSheet.onCreate. Optional, so existing callers keep working. */
export interface GenesisCreatePayload {
  cards: readonly EditableCard[];
  columns: readonly SheetColumn[];
  sheetFileName: string | null;
  provenance: WidgetProposalProvenance;
  editedFields: readonly string[];
}

export interface GenesisCapabilities {
  /** False until the custom lists cell lands. List and sheet cards then show as "can't show yet". */
  customLists: boolean;
}

export interface GenesisCsvStoreSeed {
  fileName: string;
  csvText: string;
  columns: readonly StoreSchemaColumn[];
  rowCount: number;
}

/** Input passed when creating a workspace through the Genesis popover. */
export interface GenesisCreateInput {
  name: string;
  iconId: string;
  colorId: string;
  payload?: GenesisCreatePayload;
  csvStore?: GenesisCsvStoreSeed | null;
}

/** Configuration passed into NewWorkspaceSheet when workspace.genesis is enabled. */
export interface GenesisSheetConfig {
  storeEnabled: boolean;
  onCreateGenesis: (input: GenesisCreateInput) => void;
}
