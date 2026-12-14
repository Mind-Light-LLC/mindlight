/**
 * Pure expanded model builder for Portfolio (`portfolio`, `media-gallery`, shape `wide`).
 * Renders a 3-column program showcase with real budget, 90-day spend, cost-per-person,
 * health status badges, and wired actions, keeping summary visibility strictly aggregate-only.
 */
import {
  clampStencilText,
  compactSlotMoney,
  type ExpandedAction,
  type ExpandedChip,
  type MediaGalleryModel,
} from '@features/widgets';
import type { ProgramsPageData } from '../../data/programsPageData';
import { countOf, expandedReadState } from '../expandedModelState';
import { compactUsd } from './fundingFace';
import { buildPortfolioMatrixEntries, type PortfolioMatrixEntry } from './fundingWorkbenchModel';

export type PortfolioLensId = 'all' | 'risk_watch' | 'costed' | 'uncovered';
export type PortfolioViewMode = 'funding' | 'edit' | 'archive' | 'delete';

export interface PortfolioExpandedInput {
  data: ProgramsPageData;
  visibility: 'full' | 'summary';
  lensId: PortfolioLensId;
  viewMode?: PortfolioViewMode;
  focusedProgramId?: string | null;
  statusNote?: string | null;
}

const ZERO_LINE = 'No programs on record yet. Create a program to track portfolio health.';

const LENS_CHIPS: readonly ExpandedChip[] = [
  { id: 'all', label: 'All programs' },
  { id: 'risk_watch', label: 'At risk & watch' },
  { id: 'costed', label: 'Cost per person' },
  { id: 'uncovered', label: 'Needs coverage' },
];

export function filterPortfolioEntries(
  entries: readonly PortfolioMatrixEntry[],
  lensId: PortfolioLensId,
): PortfolioMatrixEntry[] {
  if (lensId === 'risk_watch') return entries.filter((e) => e.isRiskOrWatch);
  if (lensId === 'costed') return entries.filter((e) => e.costPerParticipantUsd !== null);
  if (lensId === 'uncovered') return entries.filter((e) => e.hasUncoveredGap);
  return [...entries];
}

function tileActionFor(
  entry: PortfolioMatrixEntry,
  viewMode: PortfolioViewMode,
  data: ProgramsPageData,
): ExpandedAction {
  if (viewMode === 'archive' && data.bodies?.onArchive) {
    return {
      id: 'archive-program',
      label: 'Archive',
      tone: 'outline',
      confirm: {
        prompt: `Archive ${clampStencilText(entry.programName, 'eyebrow')}?`,
        confirmLabel: 'Archive program',
      },
    };
  }
  if (viewMode === 'delete' && data.bodies?.onDelete) {
    return {
      id: 'delete-program',
      label: 'Delete',
      tone: 'primary',
      confirm: {
        prompt: `Delete ${clampStencilText(entry.programName, 'eyebrow')}? This cannot be undone.`,
        confirmLabel: 'Delete program',
      },
    };
  }
  if (viewMode === 'edit' && data.bodies?.doors) {
    return { id: 'edit-program', label: 'Edit program', tone: 'outline' };
  }
  return { id: 'open-funding', label: 'Funding details', tone: 'outline' };
}

export function buildPortfolioExpandedModel(input: PortfolioExpandedInput): MediaGalleryModel {
  const {
    data,
    visibility,
    lensId,
    viewMode = 'funding',
    focusedProgramId = null,
    statusNote,
  } = input;
  const readState = expandedReadState(data.reads.programs, data.reads.financials);
  if (readState.loading || readState.error) {
    return {
      ...readState,
      items: [],
      zeroLine: ZERO_LINE,
    };
  }

  const entries = buildPortfolioMatrixEntries(data);
  if (entries.length === 0) {
    return {
      items: [],
      zeroLine: ZERO_LINE,
    };
  }

  const totalBudget = entries.reduce((sum, e) => sum + (e.budgetUsd ?? 0), 0);
  const totalSpend = entries.reduce((sum, e) => sum + (e.spend90dUsd ?? 0), 0);
  const riskCount = entries.filter((e) => e.isRiskOrWatch).length;
  const onTrackCount = entries.filter((e) => e.healthLabel === 'On track').length;

  if (visibility === 'summary') {
    return {
      headline: compactSlotMoney(totalBudget, 'header'),
      headlineDelta: `${compactUsd(totalSpend)} 90d spend`,
      statusPill: 'Totals only',
      items: [
        {
          id: 'summary-all',
          eyebrow: 'Totals only',
          title: countOf(entries.length, 'program'),
          meta: clampStencilText(
            `${onTrackCount} on track · ${riskCount} flagged · ${compactUsd(totalSpend)} 90d spend`,
            'rowTitle',
          ),
          metric: compactSlotMoney(totalBudget, 'pill'),
          action: { id: 'open-funding', label: 'Funding totals', tone: 'quiet' },
        },
      ],
      zeroLine: ZERO_LINE,
    };
  }

  const focused = focusedProgramId
    ? entries.filter((e) => e.programId === focusedProgramId)
    : entries;
  const filtered = filterPortfolioEntries(focused.length > 0 ? focused : entries, lensId);

  const headerActions: ExpandedAction[] = [
    { id: 'export-csv', label: 'Export CSV', tone: 'outline' },
    { id: 'executive-review', label: 'Executive review', tone: 'outline' },
  ];
  if (data.bodies?.doors) {
    headerActions.push({ id: 'create-program', label: 'New program', tone: 'primary' });
  } else if (!data.bodies) {
    headerActions.push({ id: 'open-programs', label: 'Open Programs', tone: 'primary' });
  }

  const viewChips: ExpandedChip[] = [{ id: 'funding', label: 'Funding' }];
  if (data.bodies?.doors) viewChips.push({ id: 'edit', label: 'Edit' });
  if (data.bodies?.onArchive) viewChips.push({ id: 'archive', label: 'Archive' });
  if (data.bodies?.onDelete) viewChips.push({ id: 'delete', label: 'Delete' });
  const views = viewChips.length > 1 ? { activeId: viewMode, chips: viewChips } : undefined;

  return {
    headline:
      totalBudget > 0
        ? compactSlotMoney(totalBudget, 'header')
        : countOf(entries.length, 'program'),
    headlineDelta: `${compactUsd(totalSpend)} 90d spend`,
    statusPill: statusNote
      ? clampStencilText(statusNote, 'chip')
      : riskCount > 0
        ? clampStencilText(`${riskCount} flagged`, 'chip')
        : 'On track',
    lens: { activeId: lensId, chips: LENS_CHIPS },
    views,
    headerActions,
    items: filtered.map((e) => {
      const spendStr = e.spend90dUsd !== null ? `${compactUsd(e.spend90dUsd)} spent` : 'No spend';
      const costStr =
        e.costPerParticipantUsd !== null
          ? `${compactUsd(e.costPerParticipantUsd)}/person`
          : e.participants !== null
            ? countOf(e.participants, 'person', 'people')
            : 'Needs enrollment';
      const metric =
        e.budgetUsd !== null
          ? compactSlotMoney(e.budgetUsd, 'pill')
          : e.spend90dUsd !== null
            ? compactSlotMoney(e.spend90dUsd, 'pill')
            : 'No budget';
      return {
        id: e.programId,
        eyebrow: clampStencilText(e.healthLabel, 'eyebrow'),
        title: clampStencilText(e.programName, 'rowTitle'),
        meta: clampStencilText(`${spendStr} · ${costStr}`, 'rowTitle'),
        metric,
        action: tileActionFor(e, viewMode, data),
      };
    }),
    zeroLine:
      filtered.length === 0 && entries.length > 0 ? 'No programs match this filter.' : ZERO_LINE,
  };
}
