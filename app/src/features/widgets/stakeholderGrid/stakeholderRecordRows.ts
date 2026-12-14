import { type StakeholderCardDefinition } from '@api';
import {
  resolvePlainProvenanceLabel,
  type StakeholderCardResolvedData,
} from './stakeholderCardProjections';
import { appendFallbackChartAndOverlayRows } from './stakeholderRecordFallbackRows';
import type { StakeholderStencilPayload } from './stakeholderStencilModels';

export type StakeholderRecordStatus = 'Verified' | 'Staged' | 'Active' | 'Not recorded';

export interface StakeholderRecordRow {
  readonly id: string;
  readonly title: string;
  readonly category: string;
  readonly status: StakeholderRecordStatus;
  readonly amountDisplay: string;
  readonly updatedAt: string;
  readonly sourceLabel: string;
  readonly provenanceSummary: string;
  readonly detailFields: ReadonlyArray<{ label: string; value: string }>;
  readonly period?: string;
  readonly filterTokens?: readonly string[];
}

function formatHumanDate(iso: string | null | undefined): string {
  if (!iso) return 'Not recorded';
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) return 'Recent';
  return parsed.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

export function resolveCardEmptyPosture(
  card: StakeholderCardDefinition,
): 'Not connected' | 'Not recorded' {
  if (
    card.emptyState.actionTarget.startsWith('settings:') ||
    /\b(connect|link)\b/i.test(card.emptyState.actionLabel) ||
    /not connected/i.test(card.emptyState.heading)
  ) {
    return 'Not connected';
  }
  return 'Not recorded';
}

function rowsFromStencilPayload(
  card: StakeholderCardDefinition,
  payload: StakeholderStencilPayload,
  ctx: {
    updatedAt: string;
    sourceLabel: string;
    orgName: string;
    baseFields: ReadonlyArray<{ label: string; value: string }>;
  },
): StakeholderRecordRow[] {
  const { updatedAt, sourceLabel, orgName, baseFields } = ctx;
  const prov = `${sourceLabel} for ${orgName}. Verified on ${updatedAt}.`;
  const row = (
    id: string,
    title: string,
    amountDisplay: string,
    opts?: {
      category?: string;
      status?: StakeholderRecordStatus;
      updatedAt?: string;
      period?: string;
      filterTokens?: readonly string[];
      extra?: ReadonlyArray<{ label: string; value: string }>;
    },
  ): StakeholderRecordRow => ({
    id,
    title,
    category: opts?.category ?? card.title,
    status: opts?.status ?? 'Verified',
    amountDisplay,
    updatedAt: opts?.updatedAt ?? updatedAt,
    sourceLabel,
    provenanceSummary: prov,
    detailFields: [...(opts?.extra ?? []), ...baseFields],
    ...(opts?.period ? { period: opts.period } : {}),
    ...(opts?.filterTokens ? { filterTokens: opts.filterTokens } : {}),
  });

  switch (payload.kind) {
    case 'figure':
      return [
        row(
          `${card.key}-figure`,
          payload.line || card.title,
          [payload.value.display, payload.value.unit].filter(Boolean).join(' ') || 'Not recorded',
        ),
      ];
    case 'actions':
      return payload.items.map((item) =>
        row(item.id, item.title, item.status?.label ?? item.detail ?? 'Pending', {
          status:
            item.status?.tone === 'warn' || item.status?.tone === 'danger' ? 'Staged' : 'Verified',
          filterTokens: [item.id],
          extra: item.detail ? [{ label: 'Details', value: item.detail }] : undefined,
        }),
      );
    case 'feed':
      return payload.entries.map((entry) => {
        const day = entry.at.slice(0, 10);
        return row(entry.id, entry.title, entry.when, {
          updatedAt: formatHumanDate(entry.at),
          period: day,
          filterTokens: [entry.id, day],
          extra: entry.detail ? [{ label: 'Details', value: entry.detail }] : undefined,
        });
      });
    case 'pipeline':
      return payload.stages.map((stage) =>
        row(stage.id, stage.label, stage.amount ?? `${stage.count} items`, {
          category: stage.id,
          status: 'Active',
          filterTokens: [stage.id],
          extra: [{ label: 'Count', value: String(stage.count) }],
        }),
      );
    case 'calendar':
      return payload.entries.map((entry) => {
        const day = entry.date.slice(0, 10);
        return row(entry.id, entry.title, entry.when, {
          status: 'Active',
          period: day,
          filterTokens: [entry.id, day],
          extra: entry.detail ? [{ label: 'Details', value: entry.detail }] : undefined,
        });
      });
    case 'checklist':
      return payload.items.map((item) =>
        row(item.id, item.title, item.due ?? item.state, {
          status: item.state === 'done' ? 'Verified' : item.state === 'due' ? 'Staged' : 'Active',
          filterTokens: [item.id],
          extra: [{ label: 'Checklist state', value: item.state }],
        }),
      );
    case 'roster':
      return payload.members.map((member) =>
        row(member.id, member.title, member.status.label, {
          category: member.kind ?? card.title,
          status: member.status.tone === 'ok' ? 'Verified' : 'Active',
          filterTokens: [member.id],
          extra: member.detail ? [{ label: 'Details', value: member.detail }] : undefined,
        }),
      );
    case 'goal':
      return [
        row(
          `${card.key}-goal`,
          payload.line || card.title,
          `${payload.value.display} (${payload.target})`,
          { extra: [{ label: 'Progress', value: `${Math.round(payload.pct)}%` }] },
        ),
      ];
    case 'setup':
      return payload.steps && payload.steps.length > 0
        ? payload.steps.map((step, idx) =>
            row(`${card.key}-step-${idx}`, step.label, step.done ? 'Complete' : 'Pending', {
              status: step.done ? 'Verified' : 'Active',
            }),
          )
        : [row(`${card.key}-setup`, payload.title, payload.startLabel, { status: 'Active' })];
    case 'chart': {
      const plot = payload.plot;
      switch (plot.variant) {
        case 'donut':
          return plot.rings.map((ring) =>
            row(ring.id, ring.label, ring.display, {
              category: ring.id,
              filterTokens: [ring.id],
              extra: [{ label: 'Share', value: `${ring.pct}%` }],
            }),
          );
        case 'meters':
          return plot.rows.map((item) =>
            row(item.id, item.label, item.display, {
              category: item.id,
              filterTokens: [item.id],
              extra: [{ label: 'Allocation', value: `${item.value} of ${item.max}` }],
            }),
          );
        case 'strip':
          return plot.parts.map((part) =>
            row(part.id, part.label, part.display, {
              category: part.id,
              filterTokens: [part.id],
              extra: [{ label: 'Value', value: String(part.value) }],
            }),
          );
        case 'bars':
          return plot.columns.map((col, idx) =>
            row(
              `${card.key}-bar-${idx}-${col.label}`,
              col.label,
              col.values.map((v) => v.toLocaleString('en-US')).join(' / '),
              { period: col.label, filterTokens: [col.label, `bar-${idx}`] },
            ),
          );
        case 'area':
        case 'spark':
          return plot.points.map((pt, idx) => {
            const axisLabel = plot.variant === 'area' ? plot.axis?.[idx] : undefined;
            return row(`${card.key}-pt-${idx}`, axisLabel ?? `Period ${idx + 1}`, String(pt), {
              period: axisLabel,
              filterTokens: axisLabel ? [axisLabel] : undefined,
            });
          });
        case 'sankey':
          return [
            ...plot.flow.src.map(([name, val], idx) =>
              row(`${card.key}-src-${idx}`, name, val.toLocaleString('en-US'), {
                category: 'Source',
                filterTokens: [name],
              }),
            ),
            ...plot.flow.dst.map(([name, val], idx) =>
              row(`${card.key}-dst-${idx}`, name, val.toLocaleString('en-US'), {
                category: 'Destination',
                filterTokens: [name],
              }),
            ),
          ];
        case 'gantt':
          return plot.lanes.map((lane) =>
            row(lane.id, lane.label, lane.amountLabel, {
              category: lane.sublabel,
              status: lane.warn ? 'Staged' : 'Active',
              filterTokens: [lane.id, lane.label],
            }),
          );
      }
      return [];
    }
  }
  return [];
}

export function deriveCardRecordRows(
  card: StakeholderCardDefinition,
  data: StakeholderCardResolvedData | null,
  orgName: string,
): StakeholderRecordRow[] {
  if (!data || data.isEmpty) return [];

  const sourceLabel = data.provenanceBadge || resolvePlainProvenanceLabel(card);
  const updatedAt = formatHumanDate(data.citation.syncedAtIso);
  const baseFields = data.citation.fields;
  const rows: StakeholderRecordRow[] = data.stencilPayload
    ? rowsFromStencilPayload(card, data.stencilPayload, {
        updatedAt,
        sourceLabel,
        orgName,
        baseFields,
      })
    : [];

  appendFallbackChartAndOverlayRows(rows, card, data, {
    updatedAt,
    sourceLabel,
    orgName,
    baseFields,
  });

  if (rows.length === 0) {
    const headlineAmount = [data.headlineValue, data.headlineUnit].filter(Boolean).join(' ').trim();
    rows.push({
      id: `${card.key}-summary`,
      title: data.subline || card.title,
      category: card.title,
      status: 'Verified',
      amountDisplay: headlineAmount || 'Not recorded',
      updatedAt,
      sourceLabel,
      provenanceSummary: `${sourceLabel} for ${orgName}. Verified on ${updatedAt}.`,
      detailFields: baseFields,
    });
  }

  return rows;
}
