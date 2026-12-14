/**
 * Pure adapters converting between `ViewDescriptorV1` / `InstalledViewCard` and
 * the grid card contracts (`ViewRenderDescriptor`, `CardSpec`, `CustomViewDescriptor`).
 */
import { BarChart3 } from 'lucide-react';
import type { WidgetProposalProvenance } from '@api/domains/taskBank';
import type {
  CustomViewDataset,
  CustomViewDescriptor,
  CustomViewScope,
  InstalledViewCard,
} from '@api/domains/widgets/viewCardsApi';
import type { WorkspaceCardTab } from '@api/domains/widgets/workspaceCardCatalog';
import type { WidgetLevel } from '@api/domains/widgets/widgetTypes';
import type { ViewDescriptorV1 } from '@lib/widgetDescriptorV1';
import { registerDynamicCardFace } from './customFaceRegistry';
import type { V8DevelopingCardProps } from './V8DevelopingCard';
import type { V8TaskCardProps } from './V8TaskCard';
import { createCustomViewCardModule } from './V8ViewCard';
import type { InstalledTaskCard } from './customTaskCompose';
import type { CardModule } from './cardModule';
import { defineCard, cardSize, type CardSpec } from './cardSizes';
import type { CardDefinition, CardPage } from './gridTypes';
import { datasetCardGroup, taskDatasetForDescriptor } from './viewEvaluator';
import {
  VIEW_DATASET_KINDS,
  type ViewDatasetKind,
  type ViewMarkKind,
  type ViewRenderDescriptor,
  type WorkspaceViewDataSnapshot,
} from './viewNormalize';

export interface RawProposalProvenance {
  readonly provider?: string;
  readonly modelId?: string;
  readonly promptSha256?: string;
  readonly proposedAt?: string;
}

const SHA256_HEX_RE = /^[0-9a-f]{64}$/;

const TAB_FALLBACK_DATASET: Record<WorkspaceCardTab, ViewDatasetKind> = {
  home: 'grants_portfolio',
  financials: 'finance_cash_flow',
  grants: 'grants_portfolio',
  donors: 'donations_ledger',
  programs: 'programs_enrollment',
};
const WIDE_MARKS = new Set<ViewMarkKind>(['gantt', 'sankey', 'table', 'bars']);

const API_TO_VIEW_DATASET: Record<CustomViewDataset, ViewDatasetKind> = {
  grants: 'grants_portfolio',
  donations: 'donations_ledger',
  donors: 'donor_stewardship',
  programs: 'programs_enrollment',
  funds: 'finance_cash_flow',
  transactions: 'payroll_and_accounts',
  work_items: 'grants_portfolio',
};

const VIEW_TO_API_DATASET: Record<ViewDatasetKind, CustomViewDataset> = {
  grants_portfolio: 'grants',
  grant_obligations: 'grants',
  donations_ledger: 'donations',
  donor_stewardship: 'donors',
  programs_enrollment: 'programs',
  pantry_inventory: 'programs',
  finance_cash_flow: 'funds',
  payroll_and_accounts: 'transactions',
  cases_caseload: 'programs',
  eligibility_verifications: 'funds',
  proof_locked_disbursements: 'transactions',
  audit_trail_receipts: 'work_items',
  // Saved cards keep the exact `viewDataset`; this coarse bucket only fills the
  // store's closed `dataset` column, which has no events value.
  event_rsvps: 'programs',
};

/** Maps a workspace grid `CardPage` slug (`finances`) to the store `WorkspaceCardTab` (`financials`). */
export function cardPageToTab(page: CardPage): WorkspaceCardTab {
  if (page === 'finances') return 'financials';
  if (page === 'home' || page === 'grants' || page === 'donors' || page === 'programs') return page;
  throw new Error(`No saved tab for the ${page} room; check cardPageHasSavedTab first`);
}

/** Maps a store `WorkspaceCardTab` (`financials`) back to `CardPage` (`finances`). */
export const tabToCardPage = (tab: WorkspaceCardTab): CardPage =>
  tab === 'financials' ? 'finances' : tab;

/** Converts an Edge `ViewDescriptorV1` proposal into a grid `ViewRenderDescriptor`. */
export const viewDescriptorToRenderDescriptor = (d: ViewDescriptorV1): ViewRenderDescriptor => ({
  title: d.title,
  mark: d.mark,
  dataset: d.dataset,
  detailLevel: d.detailLevel,
  span: d.span,
  summary: d.summary,
});

/** Converts a `ViewRenderDescriptor` into the persistent `CustomViewDescriptor` payload. */
export function viewDescriptorToSaveDescriptor(
  desc: ViewRenderDescriptor,
  tab: WorkspaceCardTab,
): CustomViewDescriptor {
  return {
    version: 1,
    kind: 'view',
    title: desc.title,
    ...(desc.summary ? { subtitle: desc.summary } : {}),
    tab,
    units: desc.span === 'wide' ? 4 : 2,
    spec: {
      dataset: VIEW_TO_API_DATASET[desc.dataset],
      mark: desc.mark,
      viewDataset: desc.dataset,
      detailLevel: desc.detailLevel,
      span: desc.span ?? 'standard',
      ...(desc.summary ? { summary: desc.summary } : {}),
    },
  };
}

const isViewDatasetKind = (value: unknown): value is ViewDatasetKind =>
  typeof value === 'string' && (VIEW_DATASET_KINDS as readonly string[]).includes(value);

/** Converts a stored `InstalledViewCard` row back into a renderable `ViewRenderDescriptor`. */
export function installedCardToRenderDescriptor(
  installed: InstalledViewCard,
): ViewRenderDescriptor {
  const { spec, title, subtitle, units, tab } = installed.descriptor;
  const dataset = isViewDatasetKind(spec.viewDataset)
    ? spec.viewDataset
    : (API_TO_VIEW_DATASET[spec.dataset] ?? TAB_FALLBACK_DATASET[tab]);
  const detailLevel = spec.detailLevel === 'records' ? 'records' : 'summary';
  const span =
    spec.span === 'wide' || units === 4 || WIDE_MARKS.has(spec.mark) ? 'wide' : 'standard';
  const summary = typeof spec.summary === 'string' ? spec.summary : subtitle;
  return { title, mark: spec.mark, dataset, detailLevel, span, ...(summary ? { summary } : {}) };
}

/**
 * Validates proposal provenance for the DB constraint: only `'anthropic'` or `'openai'`
 * with a non-empty modelId, 64-hex SHA-256 prompt digest, and valid timestamp pass; all
 * other providers (including Gemini/Google) persist as `null`. Never exposed in UI.
 */
export function sanitizeProposalProvenance(
  raw: RawProposalProvenance | null | undefined,
): WidgetProposalProvenance | null {
  if (!raw) return null;
  if (raw.provider !== 'anthropic' && raw.provider !== 'openai') return null;
  const modelId = typeof raw.modelId === 'string' ? raw.modelId.trim() : '';
  if (!modelId || modelId.length > 160) return null;
  const promptSha256 = typeof raw.promptSha256 === 'string' ? raw.promptSha256.trim() : '';
  if (!SHA256_HEX_RE.test(promptSha256)) return null;
  const proposedAt = typeof raw.proposedAt === 'string' ? raw.proposedAt.trim() : '';
  if (!proposedAt || !Number.isFinite(Date.parse(proposedAt))) return null;
  return { provider: raw.provider, modelId, promptSha256, proposedAt };
}

/** Generates a temporary developing card key satisfying `CARD_KEY_PATTERN`. */
export const draftCardKey = (sequence: number): string =>
  `draft.phil-${Math.max(1, Math.trunc(sequence) || 1)}`;

function viewCardSizeSpec(span: 'standard' | 'wide' = 'standard'): CardSpec['size'] {
  const presets =
    span === 'wide'
      ? [cardSize(2, 1), cardSize(2, 2), cardSize(4, 2)]
      : [cardSize(1, 1), cardSize(2, 1), cardSize(2, 2)];
  return { min: presets[0], max: cardSize(4, 2), presets, defaultSize: presets[1] };
}

/** Builds a valid `CardDefinition` for an in-place developing or draft custom card. */
export function developingCardDefinition(
  key: string,
  page: CardPage,
  title: string,
  dataset: ViewDatasetKind,
  span: 'standard' | 'wide' = 'wide',
): CardDefinition {
  return defineCard({
    key,
    title,
    page,
    group: datasetCardGroup(dataset),
    hasSummaryFace: true,
    size: viewCardSizeSpec(span),
  });
}

export interface CustomViewCardEntry {
  readonly key: string;
  readonly isDraft: boolean;
  readonly module: CardModule;
}

export function makeEntry(
  key: string,
  isDraft: boolean,
  card: CardDefinition,
  popup: CardModule['popup'],
  stencil: CardModule['stencil'],
  expanded: CardModule['expanded'],
): CustomViewCardEntry {
  const module: CardModule = {
    card,
    icon: BarChart3,
    popup,
    useCardState: () => ({ status: 'ready' }),
    stencil,
    expanded,
  };
  return { key, isDraft, module };
}

interface BaseViewEntryArgs {
  readonly key: string;
  readonly page: CardPage;
  readonly descriptor: ViewRenderDescriptor;
  readonly snapshot: Partial<WorkspaceViewDataSnapshot>;
  readonly viewerScope: CustomViewScope;
  readonly canLead: boolean;
  readonly orgVerified: boolean;
  readonly onChangeMark: (mark: ViewMarkKind) => void;
  readonly onChangeViewerScope: (scope: CustomViewScope) => void;
}

/** Builds the multi-stage developing CardModule while Phil drafts, compiles, and verifies. */
export function createDevelopingViewEntry(
  args: Omit<V8DevelopingCardProps, 'promptPreview' | 'onCancel'> & {
    readonly key: string;
    readonly page: CardPage;
    readonly prompt: string;
    readonly dataset: ViewDatasetKind;
    readonly span: 'standard' | 'wide';
    readonly onCancel: () => void;
  },
): CustomViewCardEntry {
  const { key, page, dataset, span, prompt, stage, errorMessage, onCancel, ...restCardProps } =
    args;
  const card = developingCardDefinition(
    key,
    page,
    stage === 'error' ? 'Card draft paused' : 'Drafting card',
    dataset,
    span,
  );
  const statusLine = errorMessage ?? `Stage: ${stage}`;
  return makeEntry(
    key,
    true,
    card,
    { size: 'lg', sentence: 'Phil is drafting this card from your records.' },
    registerDynamicCardFace(
      {
        kind: 'setup',
        useModel: () => ({
          title: card.title,
          message: prompt,
          start: {
            label: stage === 'error' ? 'Dismiss draft' : 'Cancel draft',
            run: onCancel,
          },
        }),
      },
      {
        kind: 'developing',
        props: { promptPreview: prompt, stage, errorMessage, onCancel, ...restCardProps },
      },
    ),
    {
      kind: 'dossier-split',
      shape: 'compact',
      useModel: () => ({
        statusPill: stage,
        listTitle: 'Draft progress',
        items: [{ id: key, title: card.title, sub: statusLine, badge: stage }],
        selectedId: key,
        detail: {
          eyebrow: 'Build with Phil',
          title: card.title,
          subtitle: prompt,
          pairs: [{ label: 'Status', value: statusLine }],
          actions: [{ id: 'cancel', label: 'Cancel draft', tone: 'outline' }],
        },
        handlers: {
          onAction: (ev) => {
            if (ev.actionId === 'cancel') onCancel();
          },
        },
        zeroLine: statusLine,
      }),
    },
  );
}

/** Builds the draft review CardModule with explicit Save/Discard confirmation controls. */
export function createDraftReviewViewEntry(
  args: BaseViewEntryArgs & {
    readonly saving?: boolean;
    readonly onConfirmSave: () => void;
    readonly onDiscardDraft: () => void;
  },
): CustomViewCardEntry {
  const span = args.descriptor.span ?? (args.descriptor.mark === 'gantt' ? 'wide' : 'standard');
  return {
    key: args.key,
    isDraft: true,
    module: createCustomViewCardModule({
      ...args,
      sharedPublicly: false,
      draft: true,
      onConfirmSave: args.saving ? undefined : args.onConfirmSave,
      sizeSpec: viewCardSizeSpec(span),
    }),
  };
}

/** Builds an installed custom view CardModule carrying `viewerScope` audience metadata. */
export function createInstalledViewEntry(
  args: BaseViewEntryArgs & {
    readonly sharedPublicly: boolean;
    readonly onToggleShare: (shared: boolean) => void;
  },
): CustomViewCardEntry {
  const mod = createCustomViewCardModule(args);
  return {
    key: args.key,
    isDraft: false,
    module: { ...mod, card: Object.assign({}, mod.card, { viewerScope: args.viewerScope }) },
  };
}

export function createTaskCardEntry(args: {
  readonly key: string;
  readonly page: CardPage;
  readonly dataset: ViewDatasetKind;
  readonly sentence: string;
  readonly taskProps: V8TaskCardProps;
}): CustomViewCardEntry {
  const { key, page, dataset, sentence, taskProps } = args;
  const title = taskProps.mode === 'draft' ? taskProps.descriptor.title : taskProps.task.title;
  return makeEntry(
    key,
    taskProps.mode === 'draft',
    developingCardDefinition(key, page, title, dataset, 'standard'),
    { size: 'wide', sentence },
    registerDynamicCardFace(
      {
        kind: 'actions',
        useModel: () => ({
          total: 1,
          unit: taskProps.mode === 'draft' ? 'draft task' : 'active task',
          items: [
            {
              id: key,
              title,
              detail: sentence,
              status: {
                label: taskProps.mode === 'draft' ? 'Review draft' : taskProps.task.level,
                tone: taskProps.mode === 'draft' ? ('warn' as const) : ('ok' as const),
              },
            },
          ],
          zeroLine: sentence,
        }),
      },
      { kind: 'task', props: taskProps },
    ),
    {
      kind: 'action-queue',
      shape: 'compact',
      useModel: () => ({
        statusPill: taskProps.mode === 'draft' ? 'Draft' : taskProps.task.level,
        kpis: [
          { label: 'Status', value: taskProps.mode === 'draft' ? 'Awaiting review' : 'Active' },
        ],
        rows: [
          {
            id: key,
            primary: title,
            secondary: sentence,
            chip: taskProps.mode === 'draft' ? 'Draft' : taskProps.task.level,
            amount: '',
            actions:
              taskProps.mode === 'draft'
                ? [
                    { id: 'confirm', label: 'Save task', tone: 'primary' as const },
                    { id: 'discard', label: 'Discard', tone: 'outline' as const },
                  ]
                : [
                    { id: 'run', label: 'Run now', tone: 'primary' as const },
                    { id: 'remove', label: 'Remove', tone: 'outline' as const },
                  ],
          },
        ],
        handlers: {
          onAction: (ev) => {
            if (taskProps.mode === 'draft') {
              if (ev.actionId === 'confirm') taskProps.onConfirmSave?.();
              else if (ev.actionId === 'discard') taskProps.onDiscardDraft?.();
            } else {
              if (ev.actionId === 'run') taskProps.onRunNow();
              else if (ev.actionId === 'remove') taskProps.onRemove();
            }
          },
        },
        zeroLine: sentence,
      }),
    },
  );
}

export function createInstalledTaskEntry(
  task: InstalledTaskCard,
  page: CardPage,
  ops: {
    readonly pendingOf: (id: string) => 'run' | 'level' | 'remove' | null;
    readonly errorFor: (id: string) => string | null;
    readonly runNow: (id: string) => Promise<void>;
    readonly setLevel: (id: string, lvl: WidgetLevel) => Promise<void>;
    readonly remove: (id: string) => Promise<void>;
  },
): CustomViewCardEntry {
  const id = task.installId;
  return createTaskCardEntry({
    key: task.cardKey,
    page,
    dataset: taskDatasetForDescriptor(task.descriptor, task.tab),
    sentence: task.summary,
    taskProps: {
      mode: 'installed',
      task,
      pending: ops.pendingOf(id),
      error: ops.errorFor(id),
      onRunNow: () => void ops.runNow(id),
      onSetLevel: (l) => void ops.setLevel(id, l),
      onRemove: () => void ops.remove(id),
    },
  });
}
