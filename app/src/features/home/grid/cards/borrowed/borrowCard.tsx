/**
 * Turns another page's lazy card entry into a stencil card module Home lists like its own
 * (spec.md, "The card": a card can be placed on another page). The grid needs the card's
 * name, sizes, group and icon before anything loads, so those are a copy of the page's
 * own, held to it by `index.test.tsx`. Its code loads lazily through its feature barrel
 * the first time the card is drawn or opened, while Home draws a standard `figure` stencil
 * on the grid and an `action-queue` expanded stencil in place with a direct link into the
 * owning workspace.
 */
import { useEffect, useMemo, useSyncExternalStore } from 'react';
import type { ComponentType, ReactNode } from 'react';
import type { LucideIcon } from 'lucide-react';
import { useWorkspaceDataOptional } from '@contexts/WorkspaceDataContext';
import { defineCard } from '@features/widgets';
import type {
  ActionQueueModel,
  CardDefinition,
  CardModule,
  CardPage,
  CardSpec,
  CardState,
  CardViewer,
  ExpandedStencilContext,
  FigureModel,
  StencilView,
} from '@features/widgets';
import { useHomeShell } from '../../homeShell';
import { sourceLoader } from './sourceLoader';
import type { SourceLoader, SourceSnapshot } from './sourceLoader';

/** The open organization, from the workspace payload every page shares. */
export interface BorrowedOrg {
  id: string;
  /** The organization's row, as the workspace payload holds it. */
  row: Record<string, unknown>;
  /** The workspace's gift rows, the same ones the Donors page reads. */
  donations: unknown[];
}

export interface BorrowedHostProps {
  org: BorrowedOrg;
  /** Opens a dashboard tab through Home's shell, for a door to another page. */
  openTab: (tabId: string) => void;
  /** Draws with the page's own module, inside the data that module reads. */
  children: (module: CardModule) => ReactNode;
}

/** What a page's lazy entry becomes once loaded: its data provider, around its own card. */
export type BorrowedHost = ComponentType<BorrowedHostProps>;

export interface BorrowedCardSpec {
  /** The card as its own page defines it. */
  card: CardSpec;
  icon: LucideIcon;
  popup: CardModule['popup'];
  /** Who can act when this viewer can only look, as the page's own module says. */
  viewOnly?: (viewer: CardViewer) => string | null;
  /** Loads the page's lazy entry, through its feature barrel only. */
  load: () => Promise<BorrowedHost>;
}

const LOADING: CardState = { status: 'loading' };
const READY: CardState = { status: 'ready' };

const PAGE_LABELS: Partial<Record<CardPage, string>> = {
  finances: 'Finances',
  grants: 'Grants',
  donors: 'Donors',
  programs: 'Programs',
  events: 'Events',
  campaigns: 'Campaigns',
  team: 'Team',
};

const PAGE_TABS: Partial<Record<CardPage, string>> = {
  finances: 'financials',
  grants: 'grants',
  donors: 'donors',
  programs: 'programs',
  events: 'events',
  campaigns: 'campaigns',
  team: 'team',
};

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null;

/** A key a page opens, as Home saves it: a bare key is that page's own card. */
export function keyOnHome(page: CardPage, key: string): string {
  return key.includes('.') ? key : `${page}.${key}`;
}

/**
 * The page's module still names the card, page, group and summary face this copy does.
 * If it does not, the card is not drawn, so a group changed on its page can never show
 * it here to someone that page would not show it to.
 */
export function sameAccess(own: CardDefinition, copy: CardDefinition): boolean {
  return (
    own.key === copy.key &&
    own.page === copy.page &&
    own.group === copy.group &&
    own.hasSummaryFace === copy.hasSummaryFace
  );
}

/** The load as it stands, started the first time anything that draws the card mounts. */
function useSource<T>(loader: SourceLoader<T>): SourceSnapshot<T> {
  const snapshot = useSyncExternalStore(loader.subscribe, loader.read);
  useEffect(() => {
    loader.start();
  }, [loader]);
  return snapshot;
}

function useBorrowedOrg(): BorrowedOrg | null {
  const workspaceData = useWorkspaceDataOptional();
  const nonprofit = workspaceData?.nonprofit;
  const donations = workspaceData?.donations;
  return useMemo(() => {
    const row: unknown = nonprofit;
    if (!isRecord(row) || typeof row.id !== 'string' || row.id === '') return null;
    return { id: row.id, row, donations: Array.isArray(donations) ? donations : [] };
  }, [nonprofit, donations]);
}

export function borrowCard(spec: BorrowedCardSpec): CardModule {
  const card = defineCard(spec.card);
  const loader = sourceLoader(spec.load);
  const pageLabel = PAGE_LABELS[card.page] ?? card.page;
  const pageTab = PAGE_TABS[card.page] ?? card.page;

  /** The frame's state: the page's code loading, failed with a retry, or loaded. */
  function useBorrowedState(): CardState {
    const source = useSource(loader);
    if (source.status === 'ready') return READY;
    if (source.status === 'failed') return { status: 'error', retry: loader.start };
    return LOADING;
  }

  function useBorrowedFigure(_view: StencilView): FigureModel {
    const org = useBorrowedOrg();
    const source = useSource(loader);
    if (!org) {
      return {
        value: { display: pageLabel },
        status: { label: 'Setup', tone: 'quiet' },
        line: `${card.title} shows once an organization is open.`,
      };
    }
    if (source.status !== 'ready') {
      return {
        value: { display: pageLabel },
        status: { label: 'Loading', tone: 'quiet' },
        line: spec.popup.sentence ?? `Live from ${pageLabel}.`,
      };
    }
    return {
      value: { display: pageLabel },
      status: { label: 'Live', tone: 'ok' },
      line: spec.popup.sentence ?? `Live from ${pageLabel}.`,
      action: { label: `Open ${pageLabel}` },
    };
  }

  function useBorrowedExpanded(ctx: ExpandedStencilContext): ActionQueueModel {
    const org = useBorrowedOrg();
    const source = useSource(loader);
    const { setActiveTab } = useHomeShell();

    if (source.status === 'failed') {
      return {
        error: `${card.title} could not load.`,
        headerActions: [{ id: 'retry', label: 'Try again', tone: 'primary' }],
        kpis: [],
        rows: [],
        handlers: {
          onAction: ({ actionId }) => {
            if (actionId === 'retry') loader.start();
          },
        },
        zeroLine: `${card.title} could not load.`,
      };
    }
    if (source.status !== 'ready') {
      return {
        loading: true,
        kpis: [],
        rows: [],
        zeroLine: `Loading ${card.title}.`,
      };
    }
    if (!org) {
      return {
        statusPill: 'No organization open',
        kpis: [],
        rows: [],
        zeroLine: `${card.title} shows once an organization is open.`,
      };
    }

    const openWorkspace = () => {
      setActiveTab(pageTab);
      ctx.collapse();
    };

    return {
      headline: pageLabel,
      statusPill: 'Connected workspace',
      headerActions: [{ id: 'open-page', label: `Open ${pageLabel}`, tone: 'primary' }],
      kpis: [
        { label: 'Workspace', value: pageLabel },
        { label: 'Card', value: card.title },
      ],
      rows: [
        {
          id: `${card.page}.${card.key}`,
          primary: spec.popup.sentence ?? card.title,
          secondary: spec.popup.source ?? `Maintained on the ${pageLabel} page.`,
          chip: pageLabel,
          amount: 'Live',
          actions: [{ id: 'open-page', label: `Open ${pageLabel}`, tone: 'primary' }],
        },
      ],
      handlers: {
        onAction: ({ actionId }) => {
          if (actionId === 'open-page') openWorkspace();
        },
      },
      zeroLine: `${card.title} is maintained on the ${pageLabel} page.`,
    };
  }

  return {
    card,
    icon: spec.icon,
    popup: spec.popup,
    viewOnly: spec.viewOnly,
    useCardState: useBorrowedState,
    stencil: { kind: 'figure', useModel: useBorrowedFigure },
    expanded: { kind: 'action-queue', shape: 'compact', useModel: useBorrowedExpanded },
  };
}
