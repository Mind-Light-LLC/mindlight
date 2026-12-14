/**
 * Pure stencil model builders for the people cards (`commitments`, `directory`, `segments`,
 * `new-donors`). Keeping these pure functions separate from React hooks and pop-ups keeps
 * every file compact and directly unit-testable.
 */
import { v8Usd } from '@features/widgets';
import type {
  ActionsModel,
  ChartModel,
  FigureModel,
  RosterModel,
  StencilView,
} from '@features/widgets';
import type { CardGiving, CardPledges, CardRead, DonorPeople } from '../../data/DonorCardData';
import {
  NONE_NEW,
  PRESET_COUNT,
  WAITING_ON_YOU,
  commitmentsFace,
  type SavedSegmentSummary,
} from './faces';

const plural = (n: number, word: string): string => (n === 1 ? word : `${word}s`);

/** 12 monthly buckets of open pledge installments due from `asOf` onward. */
export function pledgeMonthColumns(pledges: CardPledges, asOf: Date) {
  const buckets = Array.from({ length: 12 }, (_, idx) => {
    const d = new Date(asOf.getFullYear(), asOf.getMonth() + idx, 1);
    return {
      ym: `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`,
      label: d.toLocaleString('en-US', { month: 'short' }),
      amount: 0,
    };
  });
  for (const pledge of pledges.items) {
    if (['cancelled', 'written_off', 'fulfilled'].includes(pledge.status ?? '')) continue;
    for (const inst of pledge.installments ?? []) {
      if (inst.status === 'paid' || inst.status === 'cancelled') continue;
      const rem = Math.max(0, (Number(inst.amount) || 0) - (Number(inst.received_amount) || 0));
      const ym = (inst.due_date ?? '').slice(0, 7);
      const slot = rem > 0 ? buckets.find((b) => b.ym === ym) : undefined;
      if (slot) slot.amount += rem;
      else if (rem > 0 && ym && ym < buckets[0].ym) buckets[0].amount += rem;
    }
  }
  return buckets.map((b) => ({ label: b.label, values: [b.amount] }));
}

export function commitmentsChartModel(
  pledges: CardPledges,
  asOf: Date,
  view: StencilView,
): ChartModel {
  const face = commitmentsFace(pledges, view.sizeClass);
  const next = face.rows[0];
  const line =
    view.visibility === 'full' && next ? `${next.title}: ${next.detail ?? ''}` : face.line;
  return {
    headline: {
      display: v8Usd(pledges.totals.outstanding),
      unit: 'owed',
      zero: pledges.totals.outstanding === 0,
    },
    status:
      pledges.overdue > 0
        ? {
            label: `${pledges.overdue.toLocaleString('en-US')} ${plural(pledges.overdue, 'pledge')} overdue`,
            tone: 'warn',
          }
        : { label: `${v8Usd(pledges.totals.received)} received`, tone: 'ok' },
    line,
    plot: { variant: 'bars', columns: pledgeMonthColumns(pledges, asOf) },
    plotLabel: 'Pledge installments due by month over the next year.',
    zeroLine: 'No pledge payments due in the next 12 months.',
  };
}

export function directoryRosterModel(people: DonorPeople, view: StencilView): RosterModel {
  const total = people.donors.length;
  const activeCount = people.donors.filter((d) => (d.giftCount || 0) > 0).length;
  const noGiftCount = total - activeCount;
  const byStatus = [
    { label: 'active', tone: 'ok' as const, count: activeCount },
    { label: 'no gifts', tone: 'quiet' as const, count: noGiftCount },
  ].filter((entry) => entry.count > 0);
  const members =
    view.visibility === 'summary'
      ? []
      : [...people.donors]
          .sort((a, b) => (b.totalGiven || 0) - (a.totalGiven || 0))
          .map((donor, idx) => {
            const gifts = donor.giftCount || 0;
            return {
              id: String(donor.id ?? idx),
              title: donor.name?.trim() || 'Anonymous',
              detail: gifts > 0 ? v8Usd(donor.totalGiven || 0) : 'No gifts yet',
              kind: 'person' as const,
              status:
                gifts > 0
                  ? { label: `${gifts} ${plural(gifts, 'gift')}`, tone: 'ok' as const }
                  : { label: 'Contact', tone: 'quiet' as const },
            };
          });
  return {
    total,
    unit:
      people.giftsOnRecord === 0
        ? `${plural(total, 'contact')} on file`
        : `${total === 1 ? 'person' : 'people'} in your directory`,
    members,
    byStatus,
    zeroLine: 'No donors or contacts are recorded yet.',
    action: { label: 'Open directory' },
  };
}

export function segmentsFigureModel(
  saved: CardRead<SavedSegmentSummary>,
  giving: CardGiving,
  view: StencilView,
): FigureModel {
  const count = saved.items.length;
  const givers = giving.set.donors.length;
  return {
    value: { display: count.toLocaleString('en-US'), zero: count === 0 },
    status:
      view.sizeClass !== '1x1' && givers > 0
        ? {
            label: `${givers.toLocaleString('en-US')} ${plural(givers, 'giver')} to filter`,
            tone: 'quiet',
          }
        : { label: `${PRESET_COUNT} presets`, tone: 'quiet' },
    line:
      count === 0
        ? `saved segments, with ${PRESET_COUNT} built-in presets ready`
        : `${plural(count, 'saved segment')}, plus ${PRESET_COUNT} built-in presets`,
  };
}

export function newDonorsActionsModel(people: DonorPeople, view: StencilView): ActionsModel {
  const total = people.newDonors.length;
  return {
    total,
    unit: `first-time ${plural(total, 'giver')} in the last 45 days`,
    items:
      view.visibility === 'summary'
        ? []
        : people.newDonors.map((donor, idx) => ({
            id: String(donor.id ?? idx),
            title: donor.name?.trim() || 'Anonymous',
            detail: v8Usd(donor.totalGiven || 0),
            status: { label: WAITING_ON_YOU, tone: 'warn' as const },
          })),
    zeroLine: NONE_NEW,
    action: { label: 'Draft welcomes' },
  };
}
