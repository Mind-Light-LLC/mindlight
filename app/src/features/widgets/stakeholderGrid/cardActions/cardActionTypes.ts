import { createContext, useContext } from 'react';
import type {
  StakeholderCardDefinition,
  TeamVolunteerShiftHold,
  WorkspaceStakeholderKind,
} from '@api';
import type { StagedActionEnvelope, StagedActionKind } from '@features/phil';
import type { StakeholderRecordRow, StakeholderRecordStatus } from '../stakeholderRecordRows';
import type { StakeholderCardResolvedData } from '../useStakeholderRoomData';

export type ImportantTaskCategory =
  | 'money_movement'
  | 'grant_submission'
  | 'restricted_fund_release'
  | 'external_publication'
  | 'role_or_access_change'
  | 'destructive_delete'
  | 'org_policy_threshold';

export interface CardActionFieldOption {
  readonly value: string;
  readonly label: string;
}

export interface CardActionFieldSpec {
  readonly key: string;
  readonly label: string;
  readonly kind: 'text' | 'number' | 'select';
  readonly placeholder?: string;
  readonly defaultValue: string;
  readonly options?: readonly CardActionFieldOption[];
  readonly required?: boolean;
}

export interface CardActionExecutionContext {
  readonly principalKind: WorkspaceStakeholderKind;
  readonly principalId: string | null;
  readonly workspaceScopeId: string | null;
  readonly targetNonprofitId: string | null;
  readonly orgName: string;
  readonly card: StakeholderCardDefinition;
  readonly data: StakeholderCardResolvedData | null;
  readonly formValues: Readonly<Record<string, string>>;
  readonly latestRecordUpdatedAtIso?: string;
}

export interface CardActionUndoResult {
  readonly ok: boolean;
  readonly errorMessage?: string;
}

export interface CardActionExecutionResult {
  readonly ok: boolean;
  readonly summary: string;
  readonly auditNote?: string;
  readonly appendedRow?: StakeholderRecordRow;
  readonly updatedShiftHold?: TeamVolunteerShiftHold;
  readonly createdStoreRowId?: string;
  readonly undo?: () => Promise<CardActionUndoResult>;
  readonly errorMessage?: string;
}

export interface CardActionSpec {
  readonly id: string;
  readonly cardKeys: readonly string[];
  readonly disciplines?: readonly WorkspaceStakeholderKind[];
  readonly buttonLabel: (ctx: CardActionExecutionContext) => string;
  readonly variant: 'primary' | 'secondary';
  readonly testId?: string;
  /**
   * Non-bypassable or org-configured Important Task class. Always requires
   * authenticated Mind Light verification (zero SMS keyword approvals).
   */
  readonly importantTask?: ImportantTaskCategory;
  readonly requiresReviewModal?: boolean;
  readonly fields?: readonly CardActionFieldSpec[];
  readonly buildEnvelope: (ctx: CardActionExecutionContext) => StagedActionEnvelope;
  readonly execute: (ctx: CardActionExecutionContext) => Promise<CardActionExecutionResult>;
  readonly undo?: (ctx: CardActionExecutionContext) => Promise<CardActionUndoResult>;
}

const CardAppendedRowsContext = createContext<readonly StakeholderRecordRow[]>([]);

export const CardAppendedRowsProvider = CardAppendedRowsContext.Provider;

export function useCardAppendedRows(): readonly StakeholderRecordRow[] {
  return useContext(CardAppendedRowsContext);
}

export function buildStagedEnvelope(params: {
  id: string;
  actionKind?: StagedActionKind;
  title: string;
  subtitle: string;
  beforeLabel: string;
  beforeValue: string;
  afterLabel: string;
  afterValue: string;
  citation: string;
  latestRecordUpdatedAtIso?: string;
}): StagedActionEnvelope {
  const iso = params.latestRecordUpdatedAtIso ?? '2026-12-10T18:00:00.000Z';
  return {
    id: params.id,
    actionKind: params.actionKind ?? 'board_allocation',
    title: params.title,
    subtitle: params.subtitle,
    stagedAtIso: iso,
    recordUpdatedAtIso: iso,
    undoWindowSeconds: 30,
    citations: [params.citation],
    beforeDiff: [{ label: params.beforeLabel, value: params.beforeValue }],
    afterDiff: [{ label: params.afterLabel, value: params.afterValue }],
  };
}

export function buildExecutedRecordRow(params: {
  id: string;
  title: string;
  category: string;
  status?: StakeholderRecordStatus;
  amountDisplay: string;
  sourceLabel?: string;
  provenanceSummary: string;
  detailFields?: ReadonlyArray<{ label: string; value: string }>;
}): StakeholderRecordRow {
  const today = new Date().toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
  return {
    id: params.id,
    title: params.title,
    category: params.category,
    status: params.status ?? 'Verified',
    amountDisplay: params.amountDisplay,
    updatedAt: today,
    sourceLabel: params.sourceLabel ?? 'Verified ledger',
    provenanceSummary: params.provenanceSummary,
    detailFields: params.detailFields ?? [
      { label: 'Verification', value: 'Authenticated Mind Light session' },
    ],
  };
}
