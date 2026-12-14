/**
 * "Waiting on you, everywhere" as a stencil card module (pages.md: 2x1 to 4x2, default 2x2).
 * Declares `stencil: { kind: 'actions', useModel }` for the closed face and
 * `expanded: { kind: 'action-queue', shape: 'ledger', useModel }` for the in-place
 * expanded surface, uniting Phil drafts awaiting the viewer's decision and open teammate
 * tasks in one canonical queue. Only the viewer's own items are shown, so the card has no
 * view-only line: a draft they may not decide is never counted.
 */
import { useMemo, useState } from 'react';
import { ListChecks } from 'lucide-react';
import { isOpenMemberTask } from '@api';
import { workspaceLabelForTab } from '@features/agent-tasks';
import { askPhilDoor, cardSize as s, defineCard } from '@features/widgets';
import type {
  ActionQueueModel,
  ActionsModel,
  CardModule,
  CardState,
  ExpandedAction,
  ExpandedStencilContext,
  StencilView,
} from '@features/widgets';
import { useHomePageData } from '../../data/HomePageDataProvider';
import { useHomeShell } from '../../homeShell';
import { HOME_CARD_GROUP, cardStateOf } from '../homeCard';
import { waitingFace, waitingQueue } from './waitingFace';
import type { WaitingRow } from './waitingFace';

type WaitingLens = 'all' | 'drafts' | 'tasks';

export const waitingCard = defineCard({
  key: 'waiting',
  title: 'Waiting on you, everywhere',
  page: 'home',
  group: HOME_CARD_GROUP,
  size: {
    min: s(2, 1),
    max: s(4, 2),
    presets: [s(2, 1), s(2, 2), s(4, 2)],
    defaultSize: s(2, 2),
  },
});

function rowMeta(row: WaitingRow): string {
  return row.kind === 'task' ? 'From a teammate' : 'Needs your OK';
}

function rowWorkspaceLabel(row: WaitingRow): string {
  if (row.kind === 'task') return 'Home';
  if (row.tab === 'volunteers' || row.tab?.startsWith('volunteers:')) return 'Team';
  return row.tab ? workspaceLabelForTab(row.tab) : 'Phil';
}

export function resolveWaitingTabTarget(tab: string | null | undefined): string {
  const trimmed = tab?.trim() ?? '';
  if (!trimmed || trimmed === 'trail' || trimmed === 'tasks' || trimmed === 'board') {
    return 'home:phil';
  }
  if (trimmed === 'volunteers' || trimmed.startsWith('volunteers:')) {
    return 'team';
  }
  return trimmed;
}

function zeroLineFor(others: number): string {
  if (others <= 0) return 'Nothing is waiting on you.';
  const drafts = others === 1 ? '1 Phil draft' : `${others} Phil drafts`;
  const pronoun = others === 1 ? 'it' : 'them';
  return `Nothing is waiting on you. Leadership decides ${drafts}. You can read ${pronoun}.`;
}

function useWaitingState(): CardState {
  const data = useHomePageData();
  return cardStateOf(waitingFace(data, 'wide'), data.retry, {
    title: 'Nothing is waiting',
    message: 'Phil drafts that need your decision, and tasks a teammate gave you, show up here.',
    action: askPhilDoor('Ask Phil what is waiting', 'What is waiting on me right now?'),
  });
}

function useWaitingActions(view: StencilView): ActionsModel {
  const data = useHomePageData();
  const queue = waitingQueue(data);
  if (queue.state !== 'ready') {
    return { total: 0, unit: 'waiting on you', items: [], zeroLine: 'Nothing is waiting on you.' };
  }
  const total = queue.rows.length;
  const zeroLine = zeroLineFor(queue.others);
  if (view.visibility === 'summary') {
    return { total, unit: 'waiting on you', items: [], zeroLine };
  }
  return {
    total,
    unit: 'waiting on you',
    items: queue.rows.map((row) => ({
      id: row.id,
      title: row.title,
      detail: rowMeta(row),
      status: { label: rowWorkspaceLabel(row), tone: 'quiet' as const },
    })),
    zeroLine,
    action: total > 0 ? { label: 'Review all' } : undefined,
  };
}

function useWaitingExpanded(ctx: ExpandedStencilContext): ActionQueueModel {
  const data = useHomePageData();
  const { setActiveTab } = useHomeShell();
  const [lens, setLens] = useState<WaitingLens>('all');
  const queue = waitingQueue(data);
  const summary = ctx.visibility === 'summary';

  const openTasks = useMemo(() => data.myTasks.filter(isOpenMemberTask), [data.myTasks]);
  const taskById = useMemo(() => {
    const map = new Map<string, (typeof openTasks)[number]>();
    for (const t of openTasks) map.set(`teammate-${t.id}`, t);
    return map;
  }, [openTasks]);

  const rows = useMemo(() => (queue.state === 'ready' ? queue.rows : []), [queue]);
  const draftCount = rows.filter((r) => r.kind === 'approval').length;
  const taskCount = rows.filter((r) => r.kind === 'task').length;

  const visible = useMemo(() => {
    if (summary) return [];
    if (lens === 'drafts') return rows.filter((r) => r.kind === 'approval');
    if (lens === 'tasks') return rows.filter((r) => r.kind === 'task');
    return rows;
  }, [lens, rows, summary]);

  const handleAction = (actionId: string, itemId?: string) => {
    if (actionId === 'open-phil') {
      ctx.open('phil');
      return;
    }
    if (actionId === 'open-ledger') {
      setActiveTab('home:phil');
      ctx.collapse();
      return;
    }
    const row = rows.find((r) => r.id === itemId);
    if (!row) return;
    if (actionId === 'open-workspace') {
      if (row.kind === 'approval') {
        setActiveTab(resolveWaitingTabTarget(row.tab));
        ctx.collapse();
        return;
      }
      setActiveTab('home:phil');
      ctx.collapse();
      return;
    }
    if (actionId === 'review-phil') {
      ctx.open('phil');
    }
  };

  const myTasksFailed = data.reads.myTasks.state === 'failed';
  const ledgerFailed = data.reads.ledger.state === 'failed';
  const error =
    myTasksFailed && ledgerFailed
      ? 'Could not load what is waiting on you.'
      : myTasksFailed
        ? 'Could not load the tasks given to you.'
        : ledgerFailed
          ? (data.reads.ledger.error ?? "Could not read Phil's drafts.")
          : undefined;

  const isLoading = queue.state === 'loading';
  const zeroLine =
    queue.state === 'ready'
      ? lens === 'tasks' && taskCount === 0
        ? 'No teammate has given you an open task.'
        : zeroLineFor(queue.others)
      : 'Nothing is waiting on you.';

  const headerActions: ExpandedAction[] = [
    { id: 'open-phil', label: 'What Phil ran', tone: 'outline' },
    { id: 'open-ledger', label: 'Open Phil ledger', tone: 'quiet' },
  ];

  return {
    loading: isLoading,
    error,
    headline: `${rows.length} ${rows.length === 1 ? 'item' : 'items'}`,
    statusPill: rows.length === 0 ? 'All caught up' : 'Needs your word',
    lens: {
      activeId: lens,
      chips: [
        { id: 'all', label: 'Everything' },
        { id: 'drafts', label: 'Phil drafts' },
        { id: 'tasks', label: 'Teammate tasks' },
      ],
    },
    headerActions,
    kpis: [
      { label: 'Waiting', value: String(rows.length) },
      { label: 'Phil drafts', value: String(draftCount) },
      { label: 'Teammate tasks', value: String(taskCount) },
    ],
    rows: visible.map((row) => {
      const taskRow = row.kind === 'task' ? taskById.get(row.id) : undefined;
      const dueLabel =
        row.kind === 'task'
          ? taskRow?.due_date
            ? `Due ${taskRow.due_date}`
            : 'No due date'
          : rowWorkspaceLabel(row);
      const actions: ExpandedAction[] =
        row.kind === 'approval'
          ? [
              { id: 'open-workspace', label: `Open ${rowWorkspaceLabel(row)}`, tone: 'primary' },
              { id: 'review-phil', label: 'Phil ledger', tone: 'outline' },
            ]
          : [{ id: 'open-workspace', label: 'Open Phil ledger', tone: 'outline' }];
      return {
        id: row.id,
        primary: row.title,
        secondary: rowMeta(row),
        chip: row.kind === 'task' ? 'Task' : 'Phil draft',
        amount: dueLabel,
        actions,
      };
    }),
    handlers: {
      onSelectChip: ({ groupId, chipId }) => {
        if (groupId === 'lens' && (chipId === 'all' || chipId === 'drafts' || chipId === 'tasks')) {
          setLens(chipId);
        }
      },
      onAction: ({ actionId, itemId }) => handleAction(actionId, itemId),
    },
    zeroLine,
  };
}

export const waitingModule: CardModule = {
  card: waitingCard,
  icon: ListChecks,
  popup: {
    size: 'lg',
    sentence: 'Everything that needs your word, from every page.',
    source:
      "Phil's drafts for you and the tasks teammates gave you. Work inside each page is not counted yet.",
  },
  useCardState: useWaitingState,
  stencil: { kind: 'actions', useModel: useWaitingActions },
  expanded: { kind: 'action-queue', shape: 'ledger', useModel: useWaitingExpanded },
};
