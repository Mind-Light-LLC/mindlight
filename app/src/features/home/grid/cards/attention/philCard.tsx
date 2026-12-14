/**
 * "What Phil ran" as a stencil card module (pages.md: 2x1 to 2x2, default 2x1).
 * Declares `stencil: { kind: 'actions', useModel }` for the closed face and
 * `expanded: { kind: 'graph-explorer', shape: 'wide', useModel }` for the in-place
 * expanded surface showing stacked bars of Phil runs by day or workspace with lens filters.
 */
import { useMemo, useState } from 'react';
import { Sparkles } from 'lucide-react';
import { workspaceLabelForTab, type AgentTaskRecord } from '@features/agent-tasks';
import { askPhilDoor, cardSize as s, defineCard } from '@features/widgets';
import type {
  ActionsModel,
  CardModule,
  CardState,
  CardViewer,
  ExpandedStencilContext,
  GraphExplorerModel,
  StencilTone,
  StencilView,
} from '@features/widgets';
import { isDashboardLeadershipRole } from '@lib/nonprofitTeamRoles';
import { useHomePageData } from '../../data/HomePageDataProvider';
import { openHomeSidePortalDraft, pinHomeStandingCard } from '../../workbench/homeSidePortalBridge';
import { HOME_CARD_GROUP, cardStateOf } from '../homeCard';
import {
  buildPhilExpandedModel,
  buildPhilRunOutputBody,
  collectPhilRunEntries,
  filterPhilRunEntries,
  statusTextForPhilRun,
  type PhilGroupView,
  type PhilLens,
} from './philExpanded';
import { PHIL_EMPTY_PROMPT, PHIL_EMPTY_TITLE, philFace } from './philFace';
import type { PhilRunRow } from './philFace';

export const philCard = defineCard({
  key: 'phil',
  title: 'What Phil ran',
  page: 'home',
  group: HOME_CARD_GROUP,
  size: {
    min: s(2, 1),
    max: s(2, 2),
    presets: [s(2, 1), s(2, 2)],
    defaultSize: s(2, 1),
  },
});

const STATUS: Record<PhilRunRow['status'], string> = {
  running: 'Running',
  done: 'Done',
  failed: 'Failed',
};

const TONE: Record<PhilRunRow['status'], StencilTone> = {
  running: 'warn',
  done: 'ok',
  failed: 'danger',
};

const STANDING_GRANT_PROMPT = 'Show grant report deadlines and obligations due in the next 14 days';

function usePhilState(): CardState {
  const data = useHomePageData();
  return cardStateOf(philFace(data, 'wide'), data.retry, {
    title: PHIL_EMPTY_TITLE,
    action: askPhilDoor('Ask Phil to start', PHIL_EMPTY_PROMPT),
  });
}

function usePhilActions(view: StencilView): ActionsModel {
  const data = useHomePageData();
  const face = philFace(data, view.sizeClass);
  if (face.state !== 'ready') {
    return { total: 0, unit: 'runs this week', items: [], zeroLine: 'Phil is standing by.' };
  }
  const total = face.rows.length + face.hiddenCount;
  return {
    total,
    unit: total === 1 ? 'run this week' : 'runs this week',
    items: face.rows.map((row) => ({
      id: row.id,
      title: row.title,
      detail: workspaceLabelForTab(row.tab),
      status: { label: STATUS[row.status], tone: TONE[row.status] },
    })),
    zeroLine: face.line,
  };
}

function usePhilExpanded(ctx: ExpandedStencilContext): GraphExplorerModel {
  const data = useHomePageData();
  const [lens, setLens] = useState<PhilLens>('all');
  const [groupView, setGroupView] = useState<PhilGroupView>('day');
  const [receipt, setReceipt] = useState<string | null>(null);

  const allRuns = useMemo(() => collectPhilRunEntries(data), [data]);
  const visible = useMemo(() => filterPhilRunEntries(allRuns, lens), [allRuns, lens]);

  const openRunInPortal = (run: AgentTaskRecord) => {
    const wsLabel = workspaceLabelForTab(run.workspaceTabId);
    const body = buildPhilRunOutputBody(run, wsLabel);
    const status = statusTextForPhilRun(run);
    openHomeSidePortalDraft(
      {
        id: `home-phil-run-${run.id}`,
        kind: 'donor_brief',
        artifactKind: 'workspace-draft',
        bodyLabel: 'Phil Run Output',
        title: `Phil Run · ${run.title}`,
        subject: `Phil run summary: ${run.title}`,
        initialBody: body,
        fallbackBody: body,
        prompt: `Prepare a shareable team brief from Phil run "${run.title}" (${wsLabel}, status: ${status}) grounded strictly in verified workspace records.`,
        citations: [`Phil ledger (${run.id}): ${run.title} · ${wsLabel} · ${status}`],
        autoStream: false,
      },
      ctx.collapse,
    );
  };

  return buildPhilExpandedModel({
    data,
    visibility: ctx.visibility,
    lens,
    groupView,
    receipt,
    handlers: {
      onSelectChip: ({ groupId, chipId }) => {
        if (
          groupId === 'lens' &&
          (chipId === 'all' ||
            chipId === 'approvals' ||
            chipId === 'running' ||
            chipId === 'recent')
        ) {
          setLens(chipId);
          return;
        }
        if (groupId === 'view' && (chipId === 'day' || chipId === 'workspace')) {
          setGroupView(chipId);
        }
      },
      onAction: ({ actionId }) => {
        if (actionId === 'open-waiting') {
          ctx.open('waiting');
          return;
        }
        if (actionId === 'open-latest' && visible[0]) {
          openRunInPortal(visible[0].run);
          return;
        }
        if (actionId === 'pin-template' && data.viewer.canApprove) {
          if (pinHomeStandingCard(STANDING_GRANT_PROMPT)) {
            setReceipt('Pinned "14-day grant reports" as a live card on Home.');
          }
        }
      },
    },
  });
}

/** Who can decide Phil's drafts when this viewer cannot. */
export function philViewOnly(viewer: CardViewer): string | null {
  return isDashboardLeadershipRole(viewer.role) ? null : 'Leadership';
}

export const philModule: CardModule = {
  card: philCard,
  icon: Sparkles,
  popup: {
    size: 'wide',
    sentence: 'What Phil carried out, what is running, and what waits on a decision.',
    source: "Phil's ledger: the newest 100 drafts and 50 runs for this organization.",
  },
  useCardState: usePhilState,
  stencil: { kind: 'actions', useModel: usePhilActions },
  expanded: { kind: 'graph-explorer', shape: 'wide', useModel: usePhilExpanded },
  viewOnly: philViewOnly,
};
