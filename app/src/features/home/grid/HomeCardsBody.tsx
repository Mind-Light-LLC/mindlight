import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import { Plug } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { WorkspaceCardPage, createSavedCardLayoutStore, v8Faces } from '@features/widgets';
import type { CardLayoutStore, CardModule, CardViewer } from '@features/widgets';
import { getTeamRoleTier } from '@lib/teamRoleTiers';
import { greetingTimeKeyForHour } from '../greeting';
import { HomePageDataProvider, useHomePageData } from './data/HomePageDataProvider';
import { homeCardForTabId } from './deepLinks';
import { HOME_SEEDS, homeCardRegistry } from './homeCardRegistry';
import briefStyles from './homeBrief.module.css';
import { buildHomePhilSentence } from './homePhilSentence';
import { HomeShellProvider } from './homeShell';
import type { HomeShell } from './homeShell';
import type { HomeCardPageProps } from './HomeCardPage';
import {
  buildHomeExecutiveBriefDraft,
  openHomeSidePortalDraft,
} from './workbench/homeSidePortalBridge';

const CONNECTED_TOOLS_KEY = 'ml_connected_tools_v1';
const CONNECTED_TOOLS_UPDATED_EVENT = 'ml-connected-tools-updated';
const OPEN_CONNECT_TOOLS_MODAL_EVENT = 'ml-open-connect-tools-modal';
const RECOMMENDED_TOOL_TARGET = 5;
const CALM_BRIEF_FALLBACK = 'Here is what is moving across your workspace today.';

function countToolNames(items: readonly unknown[]): number {
  const unique = new Set(
    items.filter((item): item is string => typeof item === 'string' && item.trim().length > 0),
  );
  return unique.size;
}

function readConnectedToolCount(): number {
  if (typeof window === 'undefined') return 0;
  try {
    const raw = window.localStorage.getItem(CONNECTED_TOOLS_KEY);
    if (!raw) return 0;
    const parsed: unknown = JSON.parse(raw);
    return Array.isArray(parsed) ? countToolNames(parsed) : 0;
  } catch {
    return 0;
  }
}

function useConnectedToolCount(): number {
  const [count, setCount] = useState<number>(() => readConnectedToolCount());
  useEffect(() => {
    setCount(readConnectedToolCount());
    const onUpdated = (event: Event) => {
      const detail = (event as CustomEvent<{ connectedTools?: unknown }>).detail;
      if (Array.isArray(detail?.connectedTools)) {
        setCount(countToolNames(detail.connectedTools));
        return;
      }
      setCount(readConnectedToolCount());
    };
    const onStorage = (event: StorageEvent) => {
      if (!event.key || event.key === CONNECTED_TOOLS_KEY) {
        setCount(readConnectedToolCount());
      }
    };
    window.addEventListener(CONNECTED_TOOLS_UPDATED_EVENT, onUpdated);
    window.addEventListener('storage', onStorage);
    return () => {
      window.removeEventListener(CONNECTED_TOOLS_UPDATED_EVENT, onUpdated);
      window.removeEventListener('storage', onStorage);
    };
  }, []);
  return count;
}

/** Greeting + Phil's one-line brief rendered beside the lit orb in WorkspaceCardPage. */
function HomePhilBrief({ firstName, hour }: { firstName: string; hour: number }) {
  const { t } = useTranslation('home');
  const data = useHomePageData();
  const parts = buildHomePhilSentence(data);
  const greeting = t(`greeting.${greetingTimeKeyForHour(hour)}`, { name: firstName }).replace(
    /\.+$/,
    '',
  );
  return (
    <span data-testid="home-phil-sentence" className={briefStyles.brief}>
      <span className={briefStyles.greeting} data-brief="greeting">
        {greeting}
        <span className={briefStyles.period}>.</span>{' '}
      </span>
      <span className={briefStyles.lede} data-brief="lede">
        {parts
          ? parts.map((part, index) =>
              part.strong ? <b key={index}>{part.text}</b> : <span key={index}>{part.text}</span>,
            )
          : CALM_BRIEF_FALLBACK}
      </span>
    </span>
  );
}

interface HomeCardGridCanvasProps {
  nonprofitId: string;
  store: CardLayoutStore;
  viewer: CardViewer;
  headerTools: ReactNode;
  firstName: string;
  hour: number;
  openCard: string | null;
  onOpenCardChange: (key: string | null) => void;
  expandedStencil?: boolean;
}

function HomeCardGridCanvas(props: HomeCardGridCanvasProps) {
  const {
    nonprofitId,
    store,
    viewer,
    headerTools,
    firstName,
    hour,
    openCard,
    onOpenCardChange,
    expandedStencil,
  } = props;
  const data = useHomePageData();
  const handleAskPhil = useCallback(
    (module: CardModule) => {
      const draft = buildHomeExecutiveBriefDraft(module, data);
      openHomeSidePortalDraft(draft, () => onOpenCardChange(null));
    },
    [data, onOpenCardChange],
  );

  return (
    <WorkspaceCardPage
      registry={homeCardRegistry}
      defaults={HOME_SEEDS}
      store={store}
      orgKey={nonprofitId}
      viewer={viewer}
      label="Home cards"
      title="Home"
      freshnessLabel="Updated just now"
      headerTools={headerTools}
      brief={<HomePhilBrief firstName={firstName} hour={hour} />}
      openCard={openCard}
      onOpenCardChange={onOpenCardChange}
      onAskPhil={handleAskPhil}
      expandedStencil={expandedStencil}
    />
  );
}

export default function HomeCardsBody(props: HomeCardPageProps) {
  const { nonprofitId, userId, setActiveTab, viewerRole, routeTabId, expandedStencil } = props;
  const { firstName, now } = props;
  const connectedTools = useConnectedToolCount();
  const store = useMemo(() => createSavedCardLayoutStore(), []);
  const shell = useMemo<HomeShell>(() => ({ setActiveTab, userId }), [setActiveTab, userId]);
  const viewer = useMemo<CardViewer>(
    () => ({ tier: getTeamRoleTier(viewerRole), role: viewerRole }),
    [viewerRole],
  );
  const linked = homeCardForTabId(routeTabId)?.card ?? null;
  const [openCard, setOpenCard] = useState<string | null>(linked);
  // A new address while the page is open (Phil, or a pasted link) opens that card.
  useEffect(() => {
    setOpenCard(linked);
  }, [linked]);
  const changeOpenCard = useCallback(
    (key: string | null) => {
      setOpenCard(key);
      setActiveTab(key ? `home:${key}` : 'home');
    },
    [setActiveTab],
  );
  const hour = (now ?? new Date()).getHours();
  const headerTools =
    connectedTools < RECOMMENDED_TOOL_TARGET ? (
      <button
        type="button"
        className={`${v8Faces.v8Btn} ${v8Faces.v8BtnPri}`}
        data-testid="home-connect-tools-btn"
        onClick={() => window.dispatchEvent(new CustomEvent(OPEN_CONNECT_TOOLS_MODAL_EVENT))}
      >
        <Plug size={15} aria-hidden="true" />
        <span>Connect your tools</span>
      </button>
    ) : null;

  return (
    <HomeShellProvider value={shell}>
      <HomePageDataProvider nonprofitId={nonprofitId} now={now}>
        <HomeCardGridCanvas
          nonprofitId={nonprofitId}
          store={store}
          viewer={viewer}
          headerTools={headerTools}
          firstName={firstName}
          hour={hour}
          openCard={openCard}
          onOpenCardChange={changeOpenCard}
          expandedStencil={expandedStencil}
        />
      </HomePageDataProvider>
    </HomeShellProvider>
  );
}
