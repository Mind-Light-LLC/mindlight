/**
 * "This week" as a stencil card module (pages.md: 2x1 to 4x1, default 2x1).
 * Declares `stencil: { kind: 'calendar', useModel }` for the 7-day week strip and dated
 * rows, and `expanded: { kind: 'calendar-matrix', shape: 'wide', useModel }` for the
 * 7-day schedule matrix with direct workspace links and Weekly Priorities Brief streaming.
 */
import { useEffect, useMemo, useState } from 'react';
import { CalendarDays } from 'lucide-react';
import { askPhilDoor, cardSize as s, defineCard } from '@features/widgets';
import type {
  CalendarMatrixModel,
  CalendarModel,
  CardModule,
  CardState,
  ExpandedAction,
  ExpandedStencilContext,
  StencilView,
} from '@features/widgets';
import type { HomeDatedKind } from '../../data/homeWeek';
import { useHomePageData } from '../../data/HomePageDataProvider';
import { useHomeShell } from '../../homeShell';
import { openHomeSidePortalDraft } from '../../workbench/homeSidePortalBridge';
import { HOME_CARD_GROUP, cardStateOf } from '../homeCard';
import { WEEK_EMPTY_SENTENCE, WEEK_EMPTY_TITLE, weekFace } from './weekFace';

type WeekLens = 'all' | HomeDatedKind;

export const weekCard = defineCard({
  key: 'week',
  title: 'This week',
  page: 'home',
  group: HOME_CARD_GROUP,
  hasSummaryFace: true,
  size: { min: s(2, 1), max: s(4, 1), presets: [s(2, 1), s(3, 1), s(4, 1)], defaultSize: s(2, 1) },
});

const TAB_FOR_KIND: Record<Exclude<HomeDatedKind, 'task'>, string> = {
  grant: 'grants',
  bill: 'financials:spending:vendors',
  pledge: 'donors:commitments',
  event: 'events',
};

function useWeekState(): CardState {
  const data = useHomePageData();
  return cardStateOf(weekFace(data, 2), data.retry, {
    title: WEEK_EMPTY_TITLE,
    action: askPhilDoor(
      "Ask Phil what's coming",
      'What is due in the next seven days? Include grant deadlines, unpaid bills, pledge payments, events, and tasks given to me.',
    ),
  });
}

function useWeekCalendar(view: StencilView): CalendarModel {
  const data = useHomePageData();
  const face = weekFace(data, view.size.colSpan);
  if (face.state !== 'ready') {
    return { week: [], entries: [], zeroLine: WEEK_EMPTY_SENTENCE };
  }
  const week = face.days.map((day) => ({
    date: day.day,
    weekday: day.weekday,
    day: day.dayNumber,
    count: day.count,
    ...(day.isToday ? { today: true } : {}),
  }));
  if (view.visibility === 'summary') {
    return { week, entries: [], zeroLine: WEEK_EMPTY_SENTENCE };
  }
  return {
    week,
    entries: face.allRows.map((row) => ({
      id: row.id,
      title: row.title,
      detail: row.amountLabel ? `${row.kindLabel} · ${row.amountLabel}` : row.kindLabel,
      date: row.day,
      when: row.whenLabel,
    })),
    zeroLine: WEEK_EMPTY_SENTENCE,
  };
}

function useWeekExpanded(ctx: ExpandedStencilContext): CalendarMatrixModel {
  const data = useHomePageData();
  const { setActiveTab } = useHomeShell();
  const [lens, setLens] = useState<WeekLens>('all');
  const [selectedPeriod, setSelectedPeriod] = useState<string | undefined>(
    ctx.initialFilter?.period,
  );
  const summary = ctx.visibility === 'summary';

  useEffect(() => {
    setSelectedPeriod(ctx.initialFilter?.period);
  }, [ctx.initialFilter?.period]);

  const face = weekFace(data, 4);
  const allRows = useMemo(() => (face.state === 'ready' ? face.allRows : []), [face]);

  const rowById = useMemo(() => {
    const map = new Map<string, (typeof allRows)[number]>();
    for (const row of allRows) map.set(row.id, row);
    return map;
  }, [allRows]);

  const columns = useMemo(() => {
    if (face.state !== 'ready') return [];
    const days = selectedPeriod ? face.days.filter((d) => d.day === selectedPeriod) : face.days;
    const rowsByDay = new Map<string, (typeof allRows)[number][]>();
    for (const row of allRows) {
      if (lens !== 'all' && row.kind !== lens) continue;
      const list = rowsByDay.get(row.day) ?? [];
      list.push(row);
      rowsByDay.set(row.day, list);
    }
    return days.map((day) => {
      const dayRows = summary ? [] : (rowsByDay.get(day.day) ?? []);
      return {
        id: day.day,
        dayLabel: day.weekday,
        dateLabel: String(day.dayNumber),
        ...(day.isToday ? { today: true } : {}),
        events: dayRows.map((row) => ({
          id: row.id,
          time: row.amountLabel ?? row.whenLabel,
          title: row.title,
          tag: row.kindLabel,
          accent: row.id === ctx.initialFilter?.item || row.kind === 'grant',
        })),
      };
    });
  }, [allRows, ctx.initialFilter?.item, face, lens, selectedPeriod, summary]);

  const handleOpenBrief = () => {
    const lines = allRows.length
      ? allRows.map(
          (row) =>
            `- [${row.day}] ${row.title} (${row.kindLabel}${row.amountLabel ? ` · ${row.amountLabel}` : ''})`,
        )
      : ['- Nothing is due in the next seven days.'];
    const fallbackBody = [
      `Weekly Priorities Brief (${data.week.from} to ${data.week.to})`,
      '',
      ...lines,
      '',
      'Note: Payroll dates are not recorded yet.',
    ].join('\n');
    openHomeSidePortalDraft(
      {
        id: `home-week-brief-${data.nonprofitId}-${data.week.from}`,
        kind: 'donor_brief',
        artifactKind: 'workspace-draft',
        bodyLabel: 'Weekly Priorities Brief',
        title: 'Weekly Priorities Brief',
        subject: `Weekly Priorities Brief (${data.week.from} to ${data.week.to})`,
        fallbackBody,
        prompt: `Stream a concise Weekly Priorities Brief for ${data.week.from} through ${data.week.to} grounded strictly in our ${allRows.length} recorded deadlines, bills, pledges, events, and tasks. Note clearly that payroll dates are not recorded yet.`,
        citations: [`7-day window: ${data.week.from} to ${data.week.to} (${allRows.length} items)`],
        autoStream: true,
      },
      ctx.collapse,
    );
  };

  const handleAction = (actionId: string) => {
    if (actionId === 'show-all-days') {
      setSelectedPeriod(undefined);
      return;
    }
    if (actionId === 'open-waiting') {
      ctx.open('waiting');
      return;
    }
    if (actionId === 'weekly-brief') {
      handleOpenBrief();
    }
  };

  const handleSelectItem = (itemId: string) => {
    const row = rowById.get(itemId);
    if (!row) return;
    if (row.kind === 'task') {
      ctx.open('waiting');
      return;
    }
    setActiveTab(TAB_FOR_KIND[row.kind]);
    ctx.collapse();
  };

  const headerActions: ExpandedAction[] = [
    ...(selectedPeriod
      ? [{ id: 'show-all-days', label: 'Show all 7 days', tone: 'outline' as const }]
      : []),
    { id: 'weekly-brief', label: 'Weekly brief', tone: 'primary' },
    { id: 'open-waiting', label: 'Open Waiting', tone: 'outline' },
  ];

  const totalCount = allRows.length;

  return {
    loading: face.state === 'loading',
    error: face.state === 'failed' ? face.sentence : undefined,
    headline: `${totalCount} ${totalCount === 1 ? 'item' : 'items'}`,
    statusPill: selectedPeriod ? `Day ${selectedPeriod}` : `${data.week.from} to ${data.week.to}`,
    lens: {
      activeId: lens,
      chips: [
        { id: 'all', label: 'All' },
        { id: 'grant', label: 'Grants' },
        { id: 'bill', label: 'Bills' },
        { id: 'pledge', label: 'Pledges' },
        { id: 'event', label: 'Events' },
        { id: 'task', label: 'Tasks' },
      ],
    },
    headerActions,
    columns,
    summary:
      face.state === 'ready'
        ? `${totalCount} due across the next 7 days. ${face.note}`
        : 'Payroll dates are not recorded yet.',
    handlers: {
      onSelectChip: ({ groupId, chipId }) => {
        if (
          groupId === 'lens' &&
          (chipId === 'all' ||
            chipId === 'grant' ||
            chipId === 'bill' ||
            chipId === 'pledge' ||
            chipId === 'event' ||
            chipId === 'task')
        ) {
          setLens(chipId);
        }
      },
      onAction: ({ actionId }) => handleAction(actionId),
      onSelectItem: handleSelectItem,
    },
    zeroLine: face.state === 'empty' ? face.sentence : WEEK_EMPTY_SENTENCE,
  };
}

export const weekModule: CardModule = {
  card: weekCard,
  icon: CalendarDays,
  popup: {
    size: 'lg',
    sentence: 'Deadlines, bills, pledge payments, events and tasks across the next seven days.',
    source:
      'From open grant applications, unpaid vendor bills, active donor pledges, upcoming events and tasks given to you. Payroll dates are not recorded yet.',
  },
  useCardState: useWeekState,
  stencil: { kind: 'calendar', useModel: useWeekCalendar },
  expanded: { kind: 'calendar-matrix', shape: 'wide', useModel: useWeekExpanded },
};
