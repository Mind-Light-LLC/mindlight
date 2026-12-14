/**
 * Pure model mappers for the Spring Gala workspace pack (`spring-gala.json`).
 * Turns blueprint sample rows into `EvaluatedViewModel` instances for all six
 * cards rendered through `createListCardModule` and `V8ViewCard`.
 */
import { v8Usd } from '../../v8Parts';
import type { CardGroup } from '../../gridTypes';
import type { EvaluatedViewModel, GanttLaneDatum } from '../../viewEvaluator';
import type { V8Cell, V8PillTone } from '../../viewFaceModel';
import type { BlueprintCardSpec, WorkspaceBlueprint } from '../blueprintTypes';

export const GALA_CAMPAIGN_START = '2026-08-01';
export const GALA_EVENT_DATE = '2027-04-18';
export const GALA_REFERENCE_NOW = '2026-12-02';

export interface GalaPaceMetrics {
  readonly totalDays: number;
  readonly elapsedDays: number;
  readonly daysLeft: number;
  readonly pct: number;
}

export interface SponsorUnpaidRow {
  readonly label: string;
  readonly amount: number;
  readonly display: string;
}

interface SponsorUnpaidBase {
  readonly caption: string;
  readonly lockLabel: string;
  readonly count: number;
  readonly totalAmount: number;
}

export type SponsorUnpaidList =
  | (SponsorUnpaidBase & { readonly restricted: false; readonly rows: readonly SponsorUnpaidRow[] })
  | (SponsorUnpaidBase & { readonly restricted: true; readonly summary: string });

export interface GalaModelOptions {
  readonly restricted?: boolean;
}

const MS_PER_DAY = 86_400_000;
const GALA_DONOR_DETAIL_KEYS = new Set<string>(['raise-goal', 'sponsor-pledges']);

const str = (v: unknown): string => (typeof v === 'string' ? v : '');
const num = (v: unknown, fallback = 0): number =>
  typeof v === 'number' && Number.isFinite(v) ? v : fallback;

export function galaCardGroup(card: BlueprintCardSpec): CardGroup {
  return GALA_DONOR_DETAIL_KEYS.has(card.key) ? 'donor-detail' : card.group;
}

function parseUtcDate(iso: string): number {
  const [y, m, d] = iso.split('-').map(Number);
  return Date.UTC(y ?? 1970, (m ?? 1) - 1, d ?? 1);
}

export function computeGalaPace(
  nowIso: string = GALA_REFERENCE_NOW,
  startsOnIso: string = GALA_CAMPAIGN_START,
  eventDateIso: string = GALA_EVENT_DATE,
): GalaPaceMetrics {
  const startMs = parseUtcDate(startsOnIso);
  const endMs = parseUtcDate(eventDateIso);
  const nowMs = parseUtcDate(nowIso);
  const totalDays = Math.max(1, Math.round((endMs - startMs) / MS_PER_DAY));
  const daysLeft = Math.max(0, Math.round((endMs - nowMs) / MS_PER_DAY));
  const elapsedDays = Math.max(0, Math.min(totalDays, totalDays - daysLeft));
  return { totalDays, elapsedDays, daysLeft, pct: Math.round((elapsedDays / totalDays) * 100) };
}

function mapPillTone(raw: string): V8PillTone {
  if (raw === 'ok' || raw === 'warn' || raw === 'accent' || raw === 'quiet') return raw;
  return raw === 'muted' ? 'quiet' : 'warn';
}

function mapGanttTone(raw: string, index: number): GanttLaneDatum['tone'] {
  if (raw === 'deep') return 's1';
  if (raw === 'mid') return 's2';
  if (raw === 'ink') return 's3';
  const cycle: readonly GanttLaneDatum['tone'][] = ['s1', 's2', 's3', 's4'];
  return cycle[index % cycle.length] ?? 's1';
}

const groundedFooter = (card: BlueprintCardSpec): string =>
  card.footnote ? `${card.source.label} ${card.footnote}` : card.source.label;

export function mapRaiseGoalCard(card: BlueprintCardSpec): EvaluatedViewModel {
  const rows = card.rows ?? [];
  const subRow = rows.find((r) => r.kind === 'sub');
  const pillRow = rows.find((r) => r.kind === 'pill');
  const paceRow = rows.find((r) => r.kind === 'pace');
  const noteRow = rows.find((r) => r.kind === 'note');
  const ringRows = rows.filter((r) => r.kind === 'ring');

  const rings = ringRows.map((r) => {
    const raised = num(r.raised);
    const target = Math.max(1, num(r.target, 1));
    return {
      label: str(r.label),
      pct: Math.round((raised / target) * 100),
      valueLabel: str(r.display) || v8Usd(raised),
      ofLabel: `of ${str(r.of) || v8Usd(target)}`,
    };
  });

  const pacePct = paceRow ? num(paceRow.pct) : undefined;
  const noteParts = [pillRow ? str(pillRow.text) : '', noteRow ? str(noteRow.text) : ''].filter(
    Boolean,
  );

  return {
    empty: false,
    headlineValue: card.headline ?? v8Usd(ringRows.reduce((s, r) => s + num(r.raised), 0)),
    headlineSub: subRow ? str(subRow.text) : (card.sub ?? ''),
    headPill: card.lockPill
      ? { label: card.lockPill, tone: 'quiet', icon: 'lock' }
      : pillRow
        ? { label: str(pillRow.text), tone: mapPillTone(str(pillRow.tone)) }
        : undefined,
    note: noteParts.length > 0 ? noteParts.join(' · ') : undefined,
    groundedFooter: groundedFooter(card),
    cardGroup: galaCardGroup(card),
    markModel: {
      mark: 'rings',
      rings,
      ...(pacePct !== undefined ? { pace: pacePct / 100 } : {}),
      ...(paceRow
        ? {
            paceRow: {
              label: str(paceRow.label),
              value: str(paceRow.display) || `${pacePct ?? 0}%`,
              note: str(paceRow.tail) || undefined,
            },
          }
        : {}),
    },
  };
}

export function mapSeatsSoldCard(card: BlueprintCardSpec): EvaluatedViewModel {
  const meterRows = (card.rows ?? []).filter((r) => r.kind === 'meter');
  const items = meterRows.map((r) => {
    const value = num(r.value);
    const max = Math.max(1, num(r.max, 1));
    return {
      label: str(r.label),
      pct: Math.min(100, Math.round((value / max) * 100)),
      valueLabel: '',
      valueText: `${value} of ${max}`,
    };
  });
  return {
    empty: false,
    headlineValue: card.headline ?? '',
    headlineSub: card.sub ?? '',
    groundedFooter: groundedFooter(card),
    cardGroup: card.group,
    markModel: { mark: 'meters', items },
  };
}

export function extractSponsorUnpaidList(
  card: BlueprintCardSpec,
  options: GalaModelOptions = {},
): SponsorUnpaidList {
  const rows = card.rows ?? [];
  const captionRow = rows.find((r) => r.kind === 'locked_caption');
  const lockedRows = rows
    .filter((r) => r.kind === 'locked_row')
    .map((r) => {
      const amount = num(r.amount);
      return { label: str(r.label), amount, display: str(r.display) || v8Usd(amount) };
    });
  const caption = captionRow ? str(captionRow.text) : 'Not paid yet';
  const lockLabel = card.lockPill ?? 'Finance team';
  const totalAmount = lockedRows.reduce((sum, r) => sum + r.amount, 0);
  const count = lockedRows.length;

  if (options.restricted) {
    return {
      caption,
      lockLabel,
      count,
      totalAmount,
      restricted: true,
      summary: `${count} sponsors, ${v8Usd(totalAmount)} not paid yet. Names are shared with the ${lockLabel}.`,
    };
  }
  return { caption, lockLabel, count, totalAmount, restricted: false, rows: lockedRows };
}

export function mapSponsorPledgesCard(
  card: BlueprintCardSpec,
  options: GalaModelOptions = {},
): EvaluatedViewModel {
  const rows = card.rows ?? [];
  const unitRow = rows.find((r) => r.kind === 'unit');
  const stageRows = rows.filter((r) => r.kind === 'stage');
  const topAmount = Math.max(1, num(stageRows[0]?.amount, 1));
  const stages = stageRows.map((r) => {
    const amount = num(r.amount);
    return {
      label: str(r.label),
      count: num(r.count),
      amountLabel: v8Usd(amount),
      pct: Math.round((amount / topAmount) * 100),
    };
  });
  const unpaid = extractSponsorUnpaidList(card, options);
  const note =
    unpaid.restricted === true
      ? unpaid.summary
      : `${unpaid.caption}: ${unpaid.rows.map((r) => `${r.label} ${r.display}`).join(' · ')}`;

  return {
    empty: false,
    headlineValue: card.headline ?? v8Usd(topAmount),
    headlineUnit: unitRow ? str(unitRow.text) : undefined,
    headlineSub: card.sub ?? '',
    headPill: card.lockPill ? { label: card.lockPill, tone: 'quiet', icon: 'lock' } : undefined,
    note,
    groundedFooter: groundedFooter(card),
    cardGroup: galaCardGroup(card),
    markModel: { mark: 'funnel', stages },
  };
}

export function mapTicketCheckInCard(card: BlueprintCardSpec): EvaluatedViewModel {
  const msgRow = (card.rows ?? []).find((r) => r.kind === 'message' || r.kind === 'description');
  const message = msgRow
    ? str(msgRow.text)
    : 'Want a check-in list for the night, made from your guests?';
  const primaryLabel = card.actions?.[0] ?? 'Make the list';
  const secondaryLabel = card.actions?.[1];

  return {
    empty: true,
    headlineValue: card.headline ?? "Phil can't show this yet",
    headlineSub: message,
    groundedFooter: groundedFooter(card),
    cardGroup: card.group,
    markModel: { mark: 'table', columns: [], rows: [] },
    cannotShow: {
      message,
      primary: { label: primaryLabel, actionId: `primary:${card.key}` },
      ...(secondaryLabel
        ? { secondary: { label: secondaryLabel, actionId: `secondary:${card.key}` } }
        : {}),
    },
  };
}

export function mapRunOfShowCard(card: BlueprintCardSpec): EvaluatedViewModel {
  const rows = card.rows ?? [];
  const pillRow = rows.find((r) => r.kind === 'pill');
  const laneRows = rows.filter((r) => r.kind === 'lane');
  const axisRow = rows.find((r) => r.kind === 'axis');
  const totalMinutes = Math.max(
    1,
    laneRows.reduce((maxEnd, r) => Math.max(maxEnd, num(r.startMin) + num(r.durationMin)), 0),
  );
  const lanes: GanttLaneDatum[] = laneRows.map((r, index) => ({
    id: `run-of-show-${index}`,
    label: str(r.label),
    sublabel: str(r.range),
    startPct: (num(r.startMin) / totalMinutes) * 100,
    widthPct: (num(r.durationMin) / totalMinutes) * 100,
    tone: mapGanttTone(str(r.tone), index),
    amountLabel: str(r.duration),
  }));
  const rawAxis = Array.isArray(axisRow?.labels) ? (axisRow.labels as unknown[]) : [];
  const axis: readonly [string, string, string] = [
    str(rawAxis[0]),
    str(rawAxis[1]),
    str(rawAxis[2]),
  ];

  return {
    empty: false,
    headlineValue: card.headline ?? '',
    headlineSub: card.sub ?? '',
    headPill: pillRow
      ? { label: str(pillRow.text), tone: mapPillTone(str(pillRow.tone)) }
      : undefined,
    groundedFooter: groundedFooter(card),
    cardGroup: card.group,
    markModel: { mark: 'gantt', lanes, axis },
  };
}

export function mapAuctionItemsCard(card: BlueprintCardSpec): EvaluatedViewModel {
  const rows = card.rows ?? [];
  const subRow = rows.find((r) => r.kind === 'sub');
  const pillRow = rows.find((r) => r.kind === 'pill');
  const columnsRow = rows.find((r) => r.kind === 'columns');
  const itemRows = rows.filter((r) => r.kind === 'item');
  const moreRow = rows.find((r) => r.kind === 'more');
  const columns =
    columnsRow && Array.isArray(columnsRow.labels)
      ? (columnsRow.labels as unknown[]).map(str)
      : ['Item', 'Status', 'Value'];

  const tableRows = itemRows.map((item, idx) => {
    const cells: readonly V8Cell[] = [
      str(item.name),
      { kind: 'pill', label: str(item.status), tone: mapPillTone(str(item.tone)) },
      str(item.value),
    ];
    return { id: `auction-items-${idx}`, cells };
  });

  return {
    empty: false,
    headlineValue: card.headline ?? '',
    headlineSub: subRow ? str(subRow.text) : (card.sub ?? ''),
    headPill: pillRow
      ? { label: str(pillRow.text), tone: mapPillTone(str(pillRow.tone)) }
      : undefined,
    groundedFooter: groundedFooter(card),
    cardGroup: card.group,
    markModel: {
      mark: 'table',
      tpl: '1.4fr 1fr auto',
      columns,
      align: ['start', 'start', 'end'],
      max: 4,
      more: moreRow ? str(moreRow.text) : undefined,
      rows: tableRows,
    },
  };
}

export function galaCardToModel(
  card: BlueprintCardSpec,
  _blueprint?: WorkspaceBlueprint,
  options: GalaModelOptions = {},
): EvaluatedViewModel | undefined {
  switch (card.key) {
    case 'raise-goal':
      return mapRaiseGoalCard(card);
    case 'seats-sold':
      return mapSeatsSoldCard(card);
    case 'sponsor-pledges':
      return mapSponsorPledgesCard(card, options);
    case 'ticket-check-in':
      return mapTicketCheckInCard(card);
    case 'run-of-show':
      return mapRunOfShowCard(card);
    case 'auction-items':
      return mapAuctionItemsCard(card);
    default:
      return undefined;
  }
}
