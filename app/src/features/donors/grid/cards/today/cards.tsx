/**
 * The page's own cards (`today` and `lapsed`), declaring closed stencils (`actions`,
 * `figure`) and expanded stencils (`action-queue`, `graph-explorer`). `today` is the
 * people worth a note today, and Home/Programs borrow it over `DonorPeopleProvider`.
 * `lapsed`, "Not back this year", counts LYBUNT on the calendar year.
 */
import { HeartHandshake, Hourglass } from 'lucide-react';
import { cardSize, defineCard, emptyCardState, tabDoor, v8Usd } from '@features/widgets';
import type {
  ActionsModel,
  CardModule,
  CardState,
  FigureModel,
  StencilItem,
  StencilStatus,
  StencilView,
} from '@features/widgets';
import type { AttentionDonor } from '../../../donor-attention/attentionSignals';
import { useDonorCardData, type DonorPeople } from '../../data/DonorCardData';
import { useDonorPeople, useDonorsPage } from '../../data/cardHost';
import { useLapsedExpanded, useTodayExpanded } from './expanded';
import { LAPSED_SOURCE, TODAY_SOURCE, lapsedFace, todayFace } from './faces';

type TodayBucket = 'To thank' | 'Gone quiet' | 'Becoming major';

function personDetail(donor: AttentionDonor, bucket: TodayBucket): [string, StencilStatus] {
  const total = (donor.totalGiven ?? 0) > 0 ? ` · ${v8Usd(donor.totalGiven ?? 0)} total` : '';
  if (bucket === 'To thank') {
    const d = donor.daysSinceLastGift;
    const when = d == null ? 'Recent gift' : d === 0 ? 'Gave today' : `Gave ${d}d ago`;
    return [`${when}${total}`, { label: 'Thank', tone: 'warn' }];
  }
  if (bucket === 'Gone quiet') {
    const d = donor.daysSinceLastGift;
    return [
      `${d != null ? `Last gift ${d}d ago` : 'Gone quiet'}${total}`,
      { label: 'Reach out', tone: 'warn' },
    ];
  }
  const gifts = donor.giftCount ?? 0;
  return [
    donor.readiness?.reason ?? `${gifts} ${gifts === 1 ? 'gift' : 'gifts'}`,
    { label: 'Call', tone: 'ok' },
  ];
}

function buildTodayItems(people: DonorPeople): StencilItem[] {
  const buckets: Array<[TodayBucket, AttentionDonor[]]> = [
    ['To thank', people.thankYousOpen],
    ['Gone quiet', people.lapsing],
    ['Becoming major', people.rising],
  ];
  const seen = new Set<string>();
  const items: StencilItem[] = [];
  for (const [bucket, donors] of buckets) {
    for (const donor of donors) {
      const id = String(donor.id);
      if (seen.has(id)) continue;
      seen.add(id);
      const [detail, status] = personDetail(donor, bucket);
      items.push({ id, title: donor.name?.trim() || 'Anonymous', detail, status });
    }
  }
  return items;
}

export const todayDefinition = defineCard({
  key: 'today',
  title: 'Today',
  page: 'donors',
  group: 'donor-detail',
  size: {
    min: cardSize(1, 1),
    max: cardSize(2, 2),
    presets: [cardSize(1, 1), cardSize(2, 1), cardSize(1, 2), cardSize(2, 2)],
    defaultSize: cardSize(2, 2),
  },
});

/** The frame's state from the face model, so the two never disagree. */
function useTodayState(): CardState {
  const { people, retry } = useDonorPeople();
  const { importGiving } = useDonorsPage();
  const face = todayFace(people, '1x1');
  if (face.state === 'loading') return { status: 'loading' };
  if (face.state === 'error') return { status: 'error', retry };
  if (face.state === 'empty') {
    return emptyCardState({
      title: 'No one to write today',
      message: face.line,
      action: importGiving
        ? { label: 'Import giving history', onClick: importGiving }
        : tabDoor('donors', 'Import giving history'),
    });
  }
  return { status: 'ready' };
}

function useTodayActions(view: StencilView): ActionsModel {
  const { people } = useDonorPeople();
  const face = todayFace(people, view.sizeClass);
  if (face.state !== 'ready') {
    return {
      total: 0,
      unit: 'people worth a note today',
      items: [],
      zeroLine: face.line,
    };
  }
  const total = face.value ?? 0;
  const unit =
    total === 0
      ? 'waiting on a note today'
      : total === 1
        ? 'person worth a note today'
        : 'people worth a note today';
  const zeroLine = 'Nobody is waiting on a note today.';
  if (view.visibility === 'summary') {
    return { total, unit, items: [], zeroLine };
  }
  return {
    total,
    unit,
    items: buildTodayItems(people),
    zeroLine,
    action: { label: 'Open Today list' },
  };
}

export const todayCard: CardModule = {
  card: todayDefinition,
  icon: HeartHandshake,
  popup: { size: 'wide', source: TODAY_SOURCE },
  useCardState: useTodayState,
  stencil: { kind: 'actions', useModel: useTodayActions },
  expanded: { kind: 'action-queue', shape: 'ledger', useModel: useTodayExpanded },
};

export const lapsedDefinition = defineCard({
  key: 'lapsed',
  title: 'Not back this year',
  page: 'donors',
  group: 'donor-detail',
  size: 'fixed',
});

/** The gift rows arrive with the workspace, so this card is empty or ready, never loading. */
function useLapsedState(): CardState {
  const { giving } = useDonorCardData();
  const face = lapsedFace(giving);
  return face.state === 'empty'
    ? emptyCardState({
        title: 'Everyone gave this year',
        message: face.line,
        action: tabDoor('donors', 'Import giving history'),
      })
    : { status: 'ready' };
}

function useLapsedFigure(): FigureModel {
  const { giving } = useDonorCardData();
  const face = lapsedFace(giving);
  const count = face.value ?? 0;
  return {
    value: { display: count.toLocaleString('en-US'), zero: count === 0 },
    status:
      count > 0
        ? { label: `Gave in ${giving.year - 1}, not yet in ${giving.year}`, tone: 'warn' }
        : { label: `All ${giving.year - 1} donors back`, tone: 'ok' },
    line: face.line,
  };
}

export const lapsedCard: CardModule = {
  card: lapsedDefinition,
  icon: Hourglass,
  popup: { size: 'lg', source: LAPSED_SOURCE },
  useCardState: useLapsedState,
  stencil: { kind: 'figure', useModel: useLapsedFigure },
  expanded: { kind: 'graph-explorer', shape: 'wide', useModel: useLapsedExpanded },
};
