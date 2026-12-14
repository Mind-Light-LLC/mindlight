/**
 * Thin factory turning a `BlueprintCardSpec` into a `CardModule` via
 * `createCustomViewCardModule({ model, onAction, ... })`.
 * Every list-card keeps `page: 'programs'` (preserving the Programs teal series
 * and green CTA) and `popup: { size: 'lg', source }`.
 */
import {
  Award,
  BarChart3,
  BookOpen,
  Building2,
  Calendar,
  ClipboardCheck,
  DollarSign,
  FileText,
  Handshake,
  Home,
  Hourglass,
  Layers,
  ShieldCheck,
  ShoppingBasket,
  Sparkles,
  Users,
  Utensils,
  type LucideIcon,
} from 'lucide-react';
import { workspaceIconById } from '@lib/workspaceVisualIdentity';
import type { CardModule } from '../cardModule';
import { cardSize } from '../cardSizes';
import { createCustomViewCardModule } from '../V8ViewCard';
import type { EvaluatedMarkModel, EvaluatedViewModel, GanttLaneDatum } from '../viewEvaluator';
import type { V8Cell, V8PillSpec, V8PillTone, V8ViewActionHandler } from '../viewFaceModel';
import type { ViewMarkKind, ViewRenderDescriptor } from '../viewNormalize';
import type { BlueprintCardSpec, WorkspaceBlueprint } from './blueprintTypes';

const ICON_BY_NAME: Readonly<Record<string, LucideIcon>> = {
  Award,
  BarChart3,
  BookOpen,
  Building2,
  Calendar,
  ClipboardCheck,
  DollarSign,
  FileText,
  Handshake,
  Home,
  Hourglass,
  Layers,
  ShieldCheck,
  ShoppingBasket,
  Sparkles,
  Users,
  Utensils,
};

const str = (v: unknown): string => (typeof v === 'string' ? v : '');
const num = (v: unknown, fallback = 0): number =>
  typeof v === 'number' && Number.isFinite(v) ? v : fallback;

function resolveCardIcon(card: BlueprintCardSpec, blueprint?: WorkspaceBlueprint): LucideIcon {
  if (card.icon && ICON_BY_NAME[card.icon]) return ICON_BY_NAME[card.icon];
  const iconRow = card.rows?.find((r) => r.kind === 'icon');
  const rowName = iconRow ? str(iconRow.name) : '';
  if (rowName && ICON_BY_NAME[rowName]) return ICON_BY_NAME[rowName];
  if (blueprint) return workspaceIconById(blueprint.workspace.iconId).Icon;
  return BarChart3;
}

function buildCannotShowModel(card: BlueprintCardSpec): EvaluatedViewModel {
  const descRow = card.rows?.find((r) => r.kind === 'description');
  const message =
    (descRow ? str(descRow.text) : '') ||
    card.sub ||
    (card.source.kind === 'list'
      ? `This card reads ${card.source.label || 'a custom list'}, which is not connected yet.`
      : `No data is connected for ${card.title} yet.`);
  const primaryLabel = card.actions?.[0] ?? 'Create a list';
  const secondaryLabel = card.actions?.[1];
  return {
    empty: true,
    headlineValue: card.headline ?? "Phil can't show this yet",
    headlineSub: message,
    groundedFooter: card.source.label,
    cardGroup: card.group,
    markModel: { mark: 'table', columns: [], rows: [] },
    cannotShow: {
      message,
      primary: { label: primaryLabel, actionId: `primary:${card.key}` },
      ...(secondaryLabel
        ? { secondary: { label: secondaryLabel, actionId: `secondary:${card.key}` } }
        : {}),
      ...(card.lookedIn?.length ? { footnote: card.source.label } : {}),
    },
  };
}

function extractHeadExtras(card: BlueprintCardSpec): {
  headlineValue: string;
  headlineUnit?: string;
  headlineSub: string;
  headPill?: V8PillSpec;
} {
  const partsRow = card.rows?.find((r) => r.kind === 'headline_parts');
  const subRow = card.rows?.find((r) => r.kind === 'subline');
  const pillRow = card.rows?.find((r) => r.kind === 'pill');
  const headlineValue = partsRow ? str(partsRow.value) : (card.headline ?? card.title);
  const headlineUnit = partsRow ? str(partsRow.unit) || undefined : undefined;
  const headlineSub = card.sub ?? (subRow ? str(subRow.text) : '');
  let headPill: V8PillSpec | undefined;
  if (card.lockPill) {
    headPill = { label: card.lockPill, tone: 'quiet', icon: 'lock' };
  } else if (card.pill) {
    headPill = { label: card.pill, tone: 'warn' };
  } else if (pillRow) {
    const tone = str(pillRow.tone);
    const validTone: V8PillTone =
      tone === 'ok' || tone === 'warn' || tone === 'quiet' || tone === 'accent' ? tone : 'warn';
    headPill = { label: str(pillRow.text), tone: validTone };
  }
  return { headlineValue, headlineUnit, headlineSub, headPill };
}

function buildSampleMarkModel(card: BlueprintCardSpec): EvaluatedMarkModel {
  const rows = card.rows ?? [];
  switch (card.face) {
    case 'funnel':
      return {
        mark: 'funnel',
        stages: rows
          .filter((r) => r.kind === 'stage' || typeof r.count === 'number')
          .map((r) => ({
            label: str(r.label),
            count: num(r.count),
            amountLabel: str(r.valueLabel) || `${num(r.pct)}%`,
            pct: num(r.pct),
          })),
      };
    case 'battery': {
      const gauge = rows.find((r) => r.kind === 'gauge');
      const done = gauge ? num(gauge.done) : 0;
      const target = gauge ? num(gauge.target, 1) : 1;
      const months = Math.max(0, Math.min(12, (done / Math.max(1, target)) * 12));
      return {
        mark: 'battery',
        months,
        monthlyBurnLabel: card.footnote ?? '',
        exact: true,
        label: gauge ? str(gauge.ariaLabel) || undefined : undefined,
      };
    }
    case 'area':
      return {
        mark: 'area',
        points: rows.map((r) => num(r.hours ?? r.value)).filter((n) => n >= 0),
        axis: card.axis ?? [],
      };
    case 'rings':
      return {
        mark: 'rings',
        rings: rows
          .filter((r) => typeof r.pct === 'number')
          .map((r) => ({
            label: str(r.label),
            pct: num(r.pct),
            valueLabel: str(r.valueLabel) || String(num(r.count)),
            ...(typeof r.ofLabel === 'string' ? { ofLabel: r.ofLabel } : {}),
          })),
      };
    case 'meters':
      return {
        mark: 'meters',
        items: rows
          .filter((r) => typeof r.pct === 'number' || typeof r.value === 'number')
          .map((r) => ({
            label: str(r.label),
            pct: num(r.pct, num(r.value)),
            valueLabel: str(r.valueLabel) || `${num(r.pct)}%`,
            ...(typeof r.valueText === 'string' ? { valueText: r.valueText } : {}),
          })),
      };
    case 'gantt': {
      const lanes: GanttLaneDatum[] = rows
        .filter((r) => typeof r.label === 'string' && r.kind !== 'icon' && r.kind !== 'subline')
        .map((r, i) => ({
          id: str(r.id) || `lane-${i}`,
          label: str(r.label),
          sublabel: str(r.sublabel) || str(r.note),
          startPct: num(r.startPct, i * 15),
          widthPct: num(r.widthPct, 25),
          tone: (['s1', 's2', 's3', 's4'] as const)[i % 4],
          amountLabel: str(r.amountLabel) || str(r.time),
          warn: Boolean(r.warn),
        }));
      const ax = card.axis ?? [];
      return {
        mark: 'gantt',
        lanes,
        axis: [ax[0] ?? '', ax[1] ?? '', ax[2] ?? ''],
      };
    }
    case 'bars': {
      const dataRows = rows.filter(
        (r) => r.kind === 'bar' || Array.isArray(r.values) || typeof r.held === 'number',
      );
      const cols = dataRows.map((r) => {
        if (Array.isArray(r.values)) return (r.values as unknown[]).map((v) => num(v));
        if (typeof r.held === 'number') return [num(r.held), num(r.missed)];
        return [num(r.spent ?? r.current), num(r.left ?? r.prior)];
      });
      const ax = card.axis ?? dataRows.map((r) => str(r.label));
      return {
        mark: 'bars',
        bars: {
          cols: cols.length > 0 ? cols : [[0]],
          slots: Math.max(cols.length, ax.length, 1),
          ax,
          channels: card.legend?.filter((l) => l.series !== 'future').map((l) => l.label),
        },
        legend: card.legend?.map((l) => ({
          label: l.label,
          ...(typeof l.total === 'number' ? { value: l.total.toLocaleString('en-US') } : {}),
          swatch: l.series === 'future' ? 'future' : l.series === 's3' ? 'k1' : 'k0',
        })),
      };
    }
    default: {
      const colRow = rows.find((r) => r.kind === 'columns');
      const columns =
        card.columns ?? (colRow && Array.isArray(colRow.labels) ? (colRow.labels as string[]) : []);
      const dataRows = rows.filter((r) => r.kind === 'row' || (!r.kind && Array.isArray(r.cells)));
      return {
        mark: 'table',
        columns,
        rows: dataRows.map((r, i) => {
          const rawCells = Array.isArray(r.cells) ? (r.cells as unknown[]) : [];
          const emphasis = Array.isArray(r.emphasis) ? (r.emphasis as number[]) : [];
          const cells: V8Cell[] = rawCells.map((c, ci) => {
            const text = str(c);
            return emphasis.includes(ci) ? { kind: 'warn', text } : text;
          });
          if (typeof r.action === 'string' && r.action) {
            cells.push({
              kind: 'action',
              label: r.action,
              actionId: `${card.key}:${i}`,
              ariaLabel: str(r.ariaLabel) || r.action,
            });
          }
          return { id: str(r.id) || `${card.key}-${i}`, cells };
        }),
        more: card.footnote ?? undefined,
      };
    }
  }
}

/**
 * Builds an `EvaluatedViewModel` from a blueprint card's sample rows.
 * For dev previews (`/__previews/card-grid?pack=<id>`) and unit tests only;
 * never call in production for unconnected lists.
 */
export function blueprintCardToSampleModel(card: BlueprintCardSpec): EvaluatedViewModel {
  if (card.face === 'cantshow' || card.outcome === 'needs_data') {
    return buildCannotShowModel(card);
  }
  const head = extractHeadExtras(card);
  return {
    empty: false,
    headlineValue: head.headlineValue,
    headlineUnit: head.headlineUnit,
    headlineSub: head.headlineSub,
    headPill: head.headPill,
    groundedFooter: card.source.label,
    cardGroup: card.group,
    markModel: buildSampleMarkModel(card),
  };
}

export interface CreateListCardModuleOptions {
  readonly card: BlueprintCardSpec;
  readonly blueprint?: WorkspaceBlueprint;
  readonly model?: EvaluatedViewModel;
  readonly onAction?: V8ViewActionHandler;
}

export function createListCardModule(options: CreateListCardModuleOptions): CardModule {
  const { card, blueprint, onAction } = options;
  const mark: ViewMarkKind = card.face === 'cantshow' ? 'table' : card.face;
  const descriptor: ViewRenderDescriptor = {
    title: card.title,
    mark,
    dataset: 'programs_enrollment',
    detailLevel: 'records',
    ...((card.sub ?? card.footnote) ? { summary: (card.sub ?? card.footnote) || undefined } : {}),
  };
  const effectiveModel = options.model ?? buildCannotShowModel(card);
  const handleAction: V8ViewActionHandler =
    onAction ??
    (() => {
      if (typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent('ml-open-phil-island'));
      }
    });

  const base = createCustomViewCardModule({
    key: card.key,
    page: 'programs',
    descriptor,
    model: effectiveModel,
    onAction: handleAction,
    icon: resolveCardIcon(card, blueprint),
    group: card.group,
    hasSummaryFace: card.hasSummaryFace,
    popupSource: card.source.label,
    viewerScope: 'all_allowed',
    sharedPublicly: false,
    canLead: false,
    orgVerified: false,
    sizeSpec: {
      min: cardSize(1, 1),
      max: cardSize(4, 3),
      defaultSize: cardSize(card.grid.cols, card.grid.rows),
    },
  });

  return {
    ...base,
    popup: {
      size: 'lg',
      source: card.source.label,
    },
  };
}
