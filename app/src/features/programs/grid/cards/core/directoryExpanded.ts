/**
 * Pure model builder for the Programs (`directory`) expanded stencil (`media-gallery`, wide).
 * Supports status filtering, program create/edit via `data.bodies.doors`, governed archive and
 * delete via `data.bodies.onArchive` / `onDelete` with confirmation, and MealConnect pickup
 * processing via `listMealConnectInventory` / `processMealConnectPickup`. At `summary`
 * visibility, returns status totals only without program, lead, or donor site names.
 */
import type { MealConnectPickupRow } from '@api';
import {
  clampStencilText,
  type ExpandedAction,
  type ExpandedChip,
  type ExpandedStencilHandlers,
  type MediaGalleryModel,
} from '@features/widgets';
import { resolveProgramStaffing } from '../../../utils/programStaff';
import type { ProgramsPageData, ProgramsPageProgram } from '../../data/programsPageData';
import { readProgramCapacity } from '../../workbench/programWorkbenchData';
import { countOf, programsReadState, wholeDollars } from '../expandedModelState';

export type DirectoryStatusLens = 'all' | 'active' | 'planning' | 'paused';
export type DirectoryViewMode = 'manage' | 'archive' | 'delete' | 'mealconnect';

const ZERO_PROGRAMS = 'No programs yet. Create one or start from a template.';
const ZERO_PICKUPS = 'No MealConnect pickups synced yet.';

export interface DirectoryExpandedInput {
  readonly data: ProgramsPageData;
  readonly visibility: 'full' | 'summary';
  readonly statusLens: DirectoryStatusLens;
  readonly viewMode: DirectoryViewMode;
  readonly focusedProgramId: string | null;
  readonly atProgramLimit: boolean;
  readonly pickups: readonly MealConnectPickupRow[];
  readonly processedPickupIds: ReadonlySet<string>;
  readonly pickupsLoading: boolean;
  readonly pickupsError: string | null;
  readonly handlers?: ExpandedStencilHandlers;
}

function normalizeStatus(raw: unknown): 'active' | 'planning' | 'paused' {
  const s = typeof raw === 'string' ? raw.trim().toLowerCase() : 'active';
  if (s === 'planning') return 'planning';
  if (s === 'paused' || s === 'completed') return 'paused';
  return 'active';
}

function statusLabel(status: 'active' | 'planning' | 'paused'): string {
  return status.charAt(0).toUpperCase() + status.slice(1);
}

function buildHeaderActions(input: DirectoryExpandedInput): readonly ExpandedAction[] {
  const { data, visibility, viewMode, atProgramLimit } = input;
  if (!data.bodies) {
    return [
      { id: 'open-programs', label: clampStencilText('Open Programs', 'cta'), tone: 'primary' },
    ];
  }
  if (visibility === 'summary') return [];
  const actions: ExpandedAction[] = [];
  if (viewMode === 'mealconnect') {
    actions.push({
      id: 'sync-mealconnect',
      label: clampStencilText('Sync MealConnect', 'cta'),
      tone: 'primary',
    });
    return actions;
  }
  if (data.reads.fieldReports.state === 'ready' && data.fieldReports.count > 0) {
    actions.push({
      id: 'review-triage',
      label: clampStencilText(`Triage (${data.fieldReports.count})`, 'cta'),
      tone: 'outline',
    });
  }
  actions.push({
    id: 'browse-templates',
    label: clampStencilText('Browse templates', 'cta'),
    tone: 'outline',
  });
  if (data.bodies.doors) {
    actions.push({
      id: 'create-program',
      label: clampStencilText('New program', 'cta'),
      tone: 'primary',
      disabled: atProgramLimit,
    });
  }
  return actions;
}

function buildSummaryModel(
  data: ProgramsPageData,
  headerActions: readonly ExpandedAction[],
  handlers?: ExpandedStencilHandlers,
): MediaGalleryModel {
  const buckets: Record<'active' | 'planning' | 'paused', number> = {
    active: 0,
    planning: 0,
    paused: 0,
  };
  for (const program of data.programs) buckets[normalizeStatus(program.status)] += 1;

  const items = (['active', 'planning', 'paused'] as const)
    .filter((key) => buckets[key] > 0)
    .map((key) => ({
      id: `status-${key}`,
      eyebrow: 'Status summary',
      title: statusLabel(key),
      meta: 'Totals only',
      metric: countOf(buckets[key], 'program'),
      action: {
        id: 'open-enrolled',
        label: clampStencilText('View totals', 'cta'),
        tone: 'quiet' as const,
      },
    }));

  return {
    headline: String(data.programs.length),
    statusPill: clampStencilText(countOf(buckets.active, 'active', 'active'), 'chip'),
    headerActions,
    handlers,
    zeroLine: ZERO_PROGRAMS,
    items,
  };
}

function buildMealConnectModel(
  input: DirectoryExpandedInput,
  headerActions: readonly ExpandedAction[],
  views: { readonly chips: readonly ExpandedChip[]; readonly activeId: string },
): MediaGalleryModel {
  const { pickups, processedPickupIds, pickupsLoading, pickupsError, handlers } = input;
  const incomingCount = pickups.filter((p) => !processedPickupIds.has(p.id)).length;

  const items = pickups.map((pickup) => {
    const isProcessed = processedPickupIds.has(pickup.id);
    const siteLabel = pickup.donorSite || 'MealConnect Donor Site';
    const unit = pickup.unitOfMeasure || 'lb';
    const qtyLabel = `${pickup.quantityLb.toLocaleString('en-US')} ${unit}`;
    const action: ExpandedAction = isProcessed
      ? { id: 'processed', label: 'Processed', tone: 'done', disabled: true }
      : {
          id: 'process-pickup',
          label: clampStencilText('Process pickup', 'cta'),
          tone: 'primary',
          confirm: {
            prompt: clampStencilText(
              `Process ${qtyLabel} from ${siteLabel} into pantry and scale sheet?`,
              'calloutNote',
            ),
            confirmLabel: 'Process',
          },
        };
    return {
      id: pickup.id,
      eyebrow: clampStencilText(pickup.category || 'Rescue pickup', 'eyebrow'),
      title: clampStencilText(siteLabel, 'rowTitle'),
      meta: clampStencilText(`${pickup.asOfDate} - ${wholeDollars(pickup.totalValue)}`, 'eyebrow'),
      metric: clampStencilText(qtyLabel, 'chip'),
      action,
    };
  });

  return {
    headline: countOf(pickups.length, 'pickup'),
    statusPill: clampStencilText(`${incomingCount} incoming`, 'chip'),
    views,
    headerActions,
    handlers,
    loading: pickupsLoading && pickups.length === 0,
    error: pickupsError ?? undefined,
    zeroLine: ZERO_PICKUPS,
    items,
  };
}

function programAction(
  program: ProgramsPageProgram,
  viewMode: DirectoryViewMode,
  hasBodies: boolean,
): ExpandedAction {
  if (!hasBodies) {
    return {
      id: 'open-programs',
      label: clampStencilText('Open Programs', 'cta'),
      tone: 'outline',
    };
  }
  if (viewMode === 'archive') {
    const nextAction = normalizeStatus(program.status) === 'paused' ? 'Resume' : 'Archive';
    return {
      id: 'archive-program',
      label: clampStencilText(nextAction, 'cta'),
      tone: 'outline',
      confirm: {
        prompt: clampStencilText(`${nextAction} ${program.name}?`, 'calloutNote'),
        confirmLabel: `Confirm ${nextAction.toLowerCase()}`,
      },
    };
  }
  if (viewMode === 'delete') {
    return {
      id: 'delete-program',
      label: clampStencilText('Delete', 'cta'),
      tone: 'primary',
      confirm: {
        prompt: clampStencilText(`Delete ${program.name} permanently?`, 'calloutNote'),
        confirmLabel: 'Confirm delete',
      },
    };
  }
  return { id: 'edit-program', label: clampStencilText('Edit program', 'cta'), tone: 'outline' };
}

export function buildDirectoryExpandedModel(input: DirectoryExpandedInput): MediaGalleryModel {
  const { data, visibility, statusLens, viewMode, focusedProgramId, atProgramLimit, handlers } =
    input;
  const readState = programsReadState(data);
  const headerActions = buildHeaderActions(input);

  if (readState.loading || readState.error) {
    return {
      ...readState,
      headerActions,
      handlers,
      zeroLine: ZERO_PROGRAMS,
      items: [],
    };
  }

  if (visibility === 'summary') {
    return buildSummaryModel(data, headerActions, handlers);
  }

  const views = data.bodies
    ? {
        chips: [
          { id: 'manage', label: 'Manage' },
          { id: 'archive', label: 'Archive' },
          { id: 'delete', label: 'Delete' },
          { id: 'mealconnect', label: 'MealConnect' },
        ] as readonly ExpandedChip[],
        activeId: viewMode,
      }
    : undefined;

  if (viewMode === 'mealconnect' && views) {
    return buildMealConnectModel(input, headerActions, views);
  }

  const lens = {
    chips: [
      { id: 'all', label: 'All' },
      { id: 'active', label: 'Active' },
      { id: 'planning', label: 'Planning' },
      { id: 'paused', label: 'Paused' },
    ] as readonly ExpandedChip[],
    activeId: statusLens,
  };

  const focused = focusedProgramId
    ? data.programs.filter((p) => p.id === focusedProgramId)
    : data.programs;
  const visible =
    statusLens === 'all'
      ? focused
      : focused.filter((p) => normalizeStatus(p.status) === statusLens);

  const items = visible.map((program) => {
    const status = normalizeStatus(program.status);
    const lead = resolveProgramStaffing(program, data.roster).lead?.name ?? null;
    const fin = data.financials[program.id];
    const cap = readProgramCapacity(program);
    const enrolled = data.activeEnrollment?.byProgram[program.id];
    const eyebrowParts = [
      statusLabel(status),
      data.mappedProgramIds.has(program.id) ? 'On map' : null,
    ].filter(Boolean);
    const metaParts = [
      lead ? `Lead: ${lead}` : 'Lead unassigned',
      cap !== null ? `Cap ${cap.toLocaleString('en-US')}` : null,
    ].filter(Boolean);
    const metric =
      typeof fin?.budget === 'number' && fin.budget > 0
        ? wholeDollars(fin.budget)
        : typeof enrolled === 'number'
          ? countOf(enrolled, 'person', 'people')
          : 'No budget';

    return {
      id: program.id,
      eyebrow: clampStencilText(eyebrowParts.join(' - '), 'eyebrow'),
      title: clampStencilText(program.name, 'rowTitle'),
      meta: clampStencilText(metaParts.join(' - '), 'eyebrow'),
      metric: clampStencilText(metric, 'chip'),
      action: programAction(program, viewMode, Boolean(data.bodies)),
    };
  });

  const activeCount = data.programs.filter((p) => normalizeStatus(p.status) === 'active').length;
  const statusPill = atProgramLimit
    ? clampStencilText('Plan limit', 'chip')
    : clampStencilText(`${activeCount} active`, 'chip');

  return {
    headline: countOf(data.programs.length, 'program'),
    statusPill,
    lens,
    views,
    headerActions,
    handlers,
    zeroLine: ZERO_PROGRAMS,
    items,
  };
}
