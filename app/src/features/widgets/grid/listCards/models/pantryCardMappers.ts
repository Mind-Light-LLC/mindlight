/**
 * Blueprint-to-EvaluatedViewModel card mappers for the
 * `pantry-food-distribution` (Food Distribution) workspace pack.
 */
import type { EvaluatedViewModel, GanttLaneDatum } from '../../viewEvaluator';
import type { V8Cell, V8LegendItem, V8PillSpec, V8PillTone } from '../../viewFaceModel';
import type {
  BlueprintCardSpec,
  BlueprintModelMapper,
  WorkspaceBlueprint,
} from '../blueprintTypes';

export const MAX_RUNWAY_ROWS_SHOWN = 4;
export const PANTRY_LANE_TONES = ['s1', 's2', 's3', 's4'] as const;

interface GoalPaceInput {
  readonly valueLb: number;
  readonly targetLb: number;
  readonly periodStart: string;
  readonly periodEnd: string;
  readonly asOf: string;
}

interface GoalPaceResult {
  readonly fillPct: number;
  readonly paceAt: number;
  readonly pacePct: number;
  readonly paceTargetLb: number;
  readonly remainingLb: number;
  readonly statusLabel: 'Ahead of pace' | 'On pace' | 'Behind pace';
  readonly statusTone: V8PillTone;
}

export const parseIsoUtc = (iso: string): Date => {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(Date.UTC(y || 2026, (m || 1) - 1, d || 1));
};

export function buildGoalPaceModel(input: GoalPaceInput): GoalPaceResult {
  const start = parseIsoUtc(input.periodStart);
  const end = parseIsoUtc(input.periodEnd);
  const asOf = parseIsoUtc(input.asOf);
  const daysInPeriod = Math.max(1, Math.round((end.getTime() - start.getTime()) / 86_400_000) + 1);
  const elapsedDays = Math.max(
    0,
    Math.min(daysInPeriod, Math.round((asOf.getTime() - start.getTime()) / 86_400_000) + 1),
  );
  const paceAt = Number((elapsedDays / daysInPeriod).toFixed(3));
  const pacePct = Number(((elapsedDays / daysInPeriod) * 100).toFixed(1));
  const exactPaceLb = (input.targetLb * elapsedDays) / daysInPeriod;
  const paceTargetLb = Math.round(exactPaceLb / 10) * 10;
  const fillPct =
    input.targetLb > 0 ? Number(((input.valueLb / input.targetLb) * 100).toFixed(1)) : 0;
  const remainingLb = Math.max(0, input.targetLb - input.valueLb);
  const ratio = exactPaceLb > 0 ? input.valueLb / exactPaceLb : 1;
  const statusLabel = ratio >= 1.02 ? 'Ahead of pace' : ratio <= 0.98 ? 'Behind pace' : 'On pace';
  const statusTone: V8PillTone = ratio >= 1.02 ? 'ok' : ratio <= 0.98 ? 'warn' : 'quiet';
  return { fillPct, paceAt, pacePct, paceTargetLb, remainingLb, statusLabel, statusTone };
}

const str = (v: unknown): string => (typeof v === 'string' ? v : '');
const num = (v: unknown, fallback = 0): number =>
  typeof v === 'number' && Number.isFinite(v) ? v : fallback;

export const slugifyPantryLabel = (v: string): string =>
  v
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '') || 'item';

function mapPillRow(card: BlueprintCardSpec): V8PillSpec | undefined {
  if (card.lockPill) return { label: card.lockPill, tone: 'quiet', icon: 'lock' };
  const pillRow = card.rows?.find((r) => r.kind === 'pill');
  if (!pillRow) return undefined;
  const raw = str(pillRow.tone);
  const tone: V8PillTone = raw === 'ok' || raw === 'quiet' || raw === 'accent' ? raw : 'warn';
  return { label: str(pillRow.text), tone };
}

const mapSubRow = (card: BlueprintCardSpec): string => {
  const r = card.rows?.find((row) => row.kind === 'sub' || row.kind === 'subline');
  return (r ? str(r.text) : '') || card.sub || '';
};

function mapPairedBarsCard(card: BlueprintCardSpec): EvaluatedViewModel {
  const rows = card.rows ?? [];
  const groups = rows.filter((r) => r.kind === 'bar_group');
  const legend: V8LegendItem[] = rows
    .filter((r) => r.kind === 'legend')
    .map((l) => {
      const swatch: V8LegendItem['swatch'] =
        l.swatch === 'solid' ? 'k0' : l.swatch === 'ghost' ? 'ghost' : undefined;
      return {
        label: str(l.label),
        ...(typeof l.value === 'string' ? { value: l.value } : {}),
        ...(swatch ? { swatch } : {}),
      };
    });
  return {
    empty: false,
    headlineValue: card.headline ?? card.title,
    headlineSub: mapSubRow(card),
    headPill: mapPillRow(card),
    groundedFooter: card.source.label,
    cardGroup: card.group,
    markModel: {
      mark: 'bars',
      bars: {
        cols: groups.map((g) => [num(g.value)]),
        slots: Math.max(1, groups.length),
        ax: groups.map((g) => str(g.label)),
        prior: groups.map((g) => num(g.ghost)),
        totals: true,
      },
      legend,
    },
  };
}

function mapRunwayTableCard(card: BlueprintCardSpec): EvaluatedViewModel {
  const rows = card.rows ?? [];
  const headRow = rows.find((r) => r.kind === 'table_head');
  const baseCols = headRow && Array.isArray(headRow.cells) ? (headRow.cells as string[]) : [];
  const columns = [...baseCols, headRow ? str(headRow.actionHeadLabel) || 'Action' : 'Action'];
  const moreRow = rows.find((r) => r.kind === 'more');
  const mappedRows = rows
    .filter((r) => r.kind === 'table_row')
    .slice(0, MAX_RUNWAY_ROWS_SHOWN)
    .map((r, idx) => {
      const rawCells = Array.isArray(r.cells) ? (r.cells as unknown[]).map(str) : [];
      const urgent = Boolean(r.urgent);
      const cells: V8Cell[] = rawCells.map((text, ci) =>
        urgent && ci === 2 ? { kind: 'warn', text } : text,
      );
      const itemSlug = slugifyPantryLabel(rawCells[0] ?? `row-${idx}`);
      const actionLabel = str(r.action) || 'Reorder';
      cells.push({
        kind: 'action',
        label: actionLabel,
        actionId: `reorder:${itemSlug}`,
        ariaLabel: str(r.actionAriaLabel) || actionLabel,
      });
      return { id: itemSlug, cells };
    });
  return {
    empty: false,
    headlineValue: card.headline ?? card.title,
    headlineSub: mapSubRow(card),
    headPill: mapPillRow(card),
    groundedFooter: card.source.label,
    cardGroup: card.group,
    markModel: {
      mark: 'table',
      tpl: '1.4fr 1fr 0.8fr auto',
      columns,
      hideHead: [columns.length - 1],
      rows: mappedRows,
      max: MAX_RUNWAY_ROWS_SHOWN,
      more: moreRow ? str(moreRow.text) : undefined,
    },
  };
}

function mapShiftsGanttCard(card: BlueprintCardSpec): EvaluatedViewModel {
  const rows = card.rows ?? [];
  const axisRow = rows.find((r) => r.kind === 'axis');
  const ax = axisRow && Array.isArray(axisRow.labels) ? (axisRow.labels as string[]) : [];
  const lanes: GanttLaneDatum[] = rows
    .filter((r) => r.kind === 'lane')
    .map((l, idx) => {
      const raw = str(l.tone);
      const tone =
        raw === 's1' || raw === 's2' || raw === 's3' || raw === 's4'
          ? raw
          : PANTRY_LANE_TONES[idx % 4];
      return {
        id: slugifyPantryLabel(str(l.label)),
        label: str(l.label),
        sublabel: str(l.sublabel),
        startPct: num(l.startPct),
        widthPct: num(l.widthPct),
        tone,
        amountLabel: str(l.amountLabel),
        warn: num(l.needs) > 0,
      };
    });
  return {
    empty: false,
    headlineValue: card.headline ?? card.title,
    headlineSub: mapSubRow(card),
    headPill: mapPillRow(card),
    groundedFooter: card.source.label,
    cardGroup: card.group,
    markModel: { mark: 'gantt', lanes, axis: [ax[0] ?? '', ax[1] ?? '', ax[2] ?? ''] },
  };
}

function mapGoalPaceCard(card: BlueprintCardSpec): EvaluatedViewModel {
  const meterRow = card.rows?.find((r) => r.kind === 'goal_meter');
  const fillPct = meterRow ? num(meterRow.fillPct) : 0;
  const paceAt = (meterRow ? num(meterRow.pacePct) : 0) / 100;
  return {
    empty: false,
    headlineValue: card.headline ?? card.title,
    headlineUnit: mapSubRow(card),
    headlineSub: '',
    headPill: mapPillRow(card),
    groundedFooter: card.source.label,
    cardGroup: card.group,
    markModel: {
      mark: 'meters',
      items: [{ label: '', pct: fillPct, valueLabel: '' }],
      pace: {
        at: paceAt,
        start: meterRow ? str(meterRow.startLabel) : undefined,
        label: meterRow ? str(meterRow.paceLabel) : undefined,
        end: meterRow ? str(meterRow.endLabel) : undefined,
      },
    },
  };
}

function mapCannotShowCard(card: BlueprintCardSpec): EvaluatedViewModel {
  const descRow = card.rows?.find((r) => r.kind === 'description');
  const message = (descRow ? str(descRow.text) : '') || card.sub || '';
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
      primary: { label: card.actions?.[0] ?? 'Create a list', actionId: `primary:${card.key}` },
      ...(secondaryLabel
        ? { secondary: { label: secondaryLabel, actionId: `secondary:${card.key}` } }
        : {}),
    },
  };
}

export const mapPantryCardModel: BlueprintModelMapper = (
  card: BlueprintCardSpec,
  _blueprint: WorkspaceBlueprint,
): EvaluatedViewModel | undefined => {
  if (card.face === 'cantshow' || card.outcome === 'needs_data') return mapCannotShowCard(card);
  if (card.face === 'bars') return mapPairedBarsCard(card);
  if (card.face === 'table') return mapRunwayTableCard(card);
  if (card.face === 'gantt') return mapShiftsGanttCard(card);
  if (card.face === 'meters') return mapGoalPaceCard(card);
  return undefined;
};
