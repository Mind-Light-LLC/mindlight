/**
 * Workspace Genesis contract v1 (Edge / Deno runtime).
 *
 * Closed lists, limits, and typed shapes for proposing a new custom workspace
 * from a plain-English description and an optional column-only sheet summary.
 * The browser mirror lives at `src/lib/workspaceGenesis/genesisContract.ts`;
 * `genesisContract.parity.test.ts` reads this file as text and fails on drift,
 * so keep the exported arrays and numeric limits as plain literals.
 */

import type { WidgetViewDataset, WidgetViewMark } from '../widgets/descriptorV1.ts';

export const GENESIS_CONTRACT_VERSION = 1 as const;

export const GENESIS_COLUMN_TYPES = [
  'text',
  'long_text',
  'number',
  'date',
  'phone',
  'choice',
] as const;

export const GENESIS_AUDIENCES = [
  'all_allowed',
  'staff_and_up',
  'directors_and_up',
  'leadership_only',
] as const;

export const GENESIS_SOURCE_PAGES = [
  'grants',
  'donors',
  'programs',
  'financials',
  'verification',
] as const;

export const GENESIS_CANNOT_SHOW_REASONS = [
  'no_data_source',
  'role',
  'unsupported',
  'lists_unavailable',
] as const;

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

export const GENESIS_ICON_IDS = [
  'cases',
  'intake',
  'pantry',
  'meals',
  'housing',
  'grants',
  'audit',
  'donors',
  'finances',
  'events',
  'campaigns',
  'health',
  'mental-health',
  'youth',
  'college',
  'school',
  'mentoring',
  'workforce',
  'legal',
  'seniors',
  'environment',
  'arts',
  'disaster',
  'community',
  'general',
] as const;

export const GENESIS_COLOR_IDS = [
  'cases',
  'programs',
  'finances',
  'grants',
  'donors',
  'events',
  'team',
  'cyan',
  'emerald',
  'gold',
] as const;

export const GENESIS_FORBIDDEN_BODY_KEYS = ['rows', 'values', 'cells'] as const;

export const GENESIS_CARD_KEY_PATTERN = /^[a-z][a-z0-9.-]{0,79}$/;

export const GENESIS_MAX_BODY_BYTES = 16384;
export const GENESIS_MAX_DESCRIPTION = 1200;
export const GENESIS_MAX_NAME = 60;
export const GENESIS_MIN_TITLE = 3;
export const GENESIS_MAX_TITLE = 80;
export const GENESIS_MAX_REASON = 240;
export const GENESIS_MAX_CARDS = 8;
export const GENESIS_MAX_CANNOT_SHOW = 4;
export const GENESIS_MAX_COLUMNS = 40;
export const GENESIS_MAX_SHEET_ROWS = 10000;
export const GENESIS_MAX_SHEET_BYTES = 5242880;
export const GENESIS_MAX_CATALOG_KEYS = 80;

export type GenesisColumnType = (typeof GENESIS_COLUMN_TYPES)[number];
export type GenesisAudience = (typeof GENESIS_AUDIENCES)[number];
export type GenesisSourcePage = (typeof GENESIS_SOURCE_PAGES)[number];
export type GenesisCannotShowReason = (typeof GENESIS_CANNOT_SHOW_REASONS)[number];
export type GenesisErrorCode = (typeof GENESIS_ERROR_CODES)[number];
export type GenesisIconId = (typeof GENESIS_ICON_IDS)[number];
export type GenesisColorId = (typeof GENESIS_COLOR_IDS)[number];

export interface GenesisSheetColumnSummary {
  header: string;
  type: GenesisColumnType;
}

export interface GenesisSheetSummary {
  fileName: string;
  sheetName: string;
  rowCount: number;
  columns: readonly GenesisSheetColumnSummary[];
}

export interface GenesisProposeRequest {
  nonprofitId: string;
  description: string;
  sheet: GenesisSheetSummary | null;
  catalogKeys: readonly string[];
}

export type GenesisCardSource =
  | {
      kind: 'record';
      page: GenesisSourcePage;
      fromLabel: string;
      count?: { value: number; noun: string };
    }
  | { kind: 'new_list'; listName: string }
  | { kind: 'sheet'; fileName: string; rowCount: number };

export type GenesisCardSpec =
  | { kind: 'registry'; key: string }
  | { kind: 'view'; dataset: WidgetViewDataset; mark: WidgetViewMark }
  | { kind: 'list'; listName: string; mark: WidgetViewMark };

export interface GenesisProposedCard {
  key: string;
  title: string;
  reason: string;
  source: GenesisCardSource;
  spec: GenesisCardSpec;
}

export interface GenesisCannotShow {
  topic: string;
  reason: GenesisCannotShowReason;
  detail: string;
}

export interface GenesisProposalProvenance {
  provider: 'anthropic' | 'openai';
  modelId: string;
  promptSha256: string;
  proposedAt: string;
}

export interface GenesisProposalV1 {
  version: 1;
  kind: 'proposal';
  name: string;
  iconId: GenesisIconId;
  colorId: GenesisColorId;
  cards: readonly GenesisProposedCard[];
  cannotShow: readonly GenesisCannotShow[];
  provenance: GenesisProposalProvenance;
}

export interface GenesisCannotBuild {
  version: 1;
  kind: 'cannot_build';
  reason: string;
  provenance: GenesisProposalProvenance;
}

export type GenesisResponseV1 = GenesisProposalV1 | GenesisCannotBuild;
