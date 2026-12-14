/**
 * Team as one page of workspace cards, behind `team.card_grid`: one read through
 * `TeamPageDataProvider`, grounded faces for Board, Routing, Staff, and Leadership (hidden
 * when `orgRecordModelV2Enabled` is off), and honest doors for Volunteers, Opportunities,
 * and Field reports. Drawn on `WorkspaceCardPage` (`page: 'team'`) in Team's indigo accent
 * with live Arrange mode and device-persisted layout via `createSavedCardLayoutStore()`.
 */
import {
  Suspense,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
} from 'react';
import { useSearchParams } from 'react-router';
import type { TeamInvitation } from '@api';
import { WORKSPACE_HEADER_COPY } from '@config/workspaceHeaderCopy';
import { useAuth } from '@contexts/AuthContext';
import { useWorkspace } from '@contexts/WorkspaceContext';
import { useWorkspaceData } from '@contexts/WorkspaceDataContext';
import { useOrgFeatureFlag } from '@features/feature-flags';
import { isFieldReportReviewEnabled } from '@features/field-reports';
import { workspaceAccentVars } from '@features/phil';
import {
  WorkspaceCardPage,
  cardRegistry,
  createSavedCardLayoutStore,
  readCardParam,
  v8Faces,
  writeCardParam,
  type CardLayoutStore,
  type CardModule,
  type CardRegistry,
  type CardViewer,
  type LayoutSeed,
} from '@features/widgets';
import { useMlScene } from '@hooks/useMlScene';
import { DASHBOARD_TAB_PARAM } from '@lib/dashboardTabs';
import { getTeamRoleTier } from '@lib/teamRoleTiers';
import type { TeamRosterRow } from '../internal/components/routing/routingModel';
import { RETIRED_TEAM_TAB_HOMES } from '../teamTabGroups';
import { boardFace } from './cards/boardFace';
import {
  BOARD_CARD,
  LEADERSHIP_CARD,
  ROUTING_CARD,
  STAFF_CARD,
  TeamPageDoorsProvider,
  type TeamPageDoors,
} from './cards/coreCards';
import { routingFace, routingSeatsSummary } from './cards/routingFace';
import { staffFace } from './cards/staffFace';
import {
  FIELD_REPORTS_CARD,
  OPPORTUNITIES_CARD,
  VOLUNTEERS_CARD,
} from './cards/volunteerAndFieldCards';
import { TeamPageDataProvider, useTeamPageData } from './data/TeamPageDataProvider';
import { cardForTabId } from './deepLinks';
import styles from './teamCardPage.module.css';

export const TEAM_CARD_MODULES: readonly CardModule[] = [
  BOARD_CARD,
  ROUTING_CARD,
  STAFF_CARD,
  VOLUNTEERS_CARD,
  OPPORTUNITIES_CARD,
  FIELD_REPORTS_CARD,
  LEADERSHIP_CARD,
];

export function visibleTeamCardModules(options: {
  orgRecordVisible: boolean;
  fieldReportsEnabled: boolean;
}): readonly CardModule[] {
  return TEAM_CARD_MODULES.filter((module) => {
    if (module.card.key === 'leadership') return options.orgRecordVisible;
    if (module.card.key === 'field-reports') return options.fieldReportsEnabled;
    return true;
  });
}

export function teamCardRegistry(modules: readonly CardModule[] = TEAM_CARD_MODULES): CardRegistry {
  return cardRegistry('team', modules);
}

/** Reads `team.card_grid` so `TeamView` can mount `<TeamCardPage />` behind the org flag. */
export function useTeamCardGrid(nonprofitId?: string | null): boolean {
  return useOrgFeatureFlag('team.card_grid', nonprofitId ?? undefined);
}

export function askPhilAboutTeamCard(module: CardModule): void {
  const prompt = `What is on record for ${module.card.title} on our Team page, and does anything need my approval or attention?`;
  window.dispatchEvent(new CustomEvent('open-phil', { detail: { prompt } }));
}

function resolveTeamSubTab(raw: string | null | undefined): string | null {
  if (typeof raw !== 'string') return null;
  const parts = raw.split(':').map((part) => part.trim());
  const named = parts.length === 1 ? parts[0] : parts[0] === 'team' ? parts[1] : undefined;
  if (!named) return null;
  return RETIRED_TEAM_TAB_HOMES[named] ?? named;
}

function useOpenCard(registry: CardRegistry, routeTabId: string | null | undefined) {
  const [params, setParams] = useSearchParams();
  const openCard = readCardParam(params.toString());
  const tabParam = params.get(DASHBOARD_TAB_PARAM);
  const subTab = resolveTeamSubTab(tabParam) ?? resolveTeamSubTab(routeTabId);
  const linked = cardForTabId(subTab);
  const applied = useRef<string | null>(null);
  const [volunteersBody, setVolunteersBody] = useState<'overview' | 'people'>(() =>
    subTab === 'vol-people' ? 'people' : 'overview',
  );

  const setOpenCard = useCallback(
    (key: string | null) => {
      setParams(
        (prev) => {
          const next = new URLSearchParams(writeCardParam(prev.toString(), key));
          if (next.get(DASHBOARD_TAB_PARAM)?.includes(':')) next.set(DASHBOARD_TAB_PARAM, 'team');
          return next;
        },
        { replace: true },
      );
    },
    [setParams],
  );

  useEffect(() => {
    const link = `${tabParam ?? ''}|${routeTabId ?? ''}`;
    if (applied.current === link) return;
    applied.current = link;
    if (subTab === 'vol-people' || subTab === 'vol-overview') {
      setVolunteersBody(subTab === 'vol-people' ? 'people' : 'overview');
    }
    if (!linked || openCard || !registry.modules.has(linked)) return;
    setOpenCard(linked);
  }, [linked, openCard, registry, routeTabId, setOpenCard, subTab, tabParam]);

  return { openCard, setOpenCard, initialVolunteersBody: volunteersBody };
}

function TeamPhilBrief() {
  const data = useTeamPageData();
  if (data.reads.board.state === 'loading' || data.reads.routing.state === 'loading') {
    return <span data-testid="team-brief">Reading your team, approval routes, and board.</span>;
  }
  if (data.reads.board.state === 'failed' && data.reads.routing.state === 'failed') {
    return (
      <span data-testid="team-brief">
        Board and routing could not load right now. Try again on a card below.
      </span>
    );
  }
  const board = boardFace(data, '1x1');
  const routing = routingFace(data, '1x1');
  const staff = staffFace(data);
  const parts: string[] = [];
  if (board.state === 'ready') {
    parts.push(
      `${board.waitingOnViewer.value} of ${board.waitingOnViewer.of} ${board.waitingOnViewer.unit}`,
    );
  } else if (board.state === 'empty') {
    parts.push('Nothing waits on the board');
  }
  if (routing.state === 'ready') {
    parts.push(routingSeatsSummary(routing.vacant));
  }
  if (staff.state === 'ready') {
    parts.push(`${staff.people.value} of ${staff.people.of} active on the team`);
  }
  const partialFailure =
    data.reads.board.state === 'failed' ||
    data.reads.routing.state === 'failed' ||
    (data.orgRecordVisible && data.reads.orgRecord.state === 'failed') ||
    (data.fieldReportsEnabled && data.reads.fieldReports.state === 'failed') ||
    data.pendingOutbound === null;

  const summary =
    parts.length > 0 ? `${parts.join(', ')}.` : 'Open a card below to review your team.';
  return (
    <span data-testid="team-brief">
      {summary}
      {partialFailure ? ' Part of the page could not load right now.' : ''}
    </span>
  );
}

export interface TeamCardPageProps {
  routeTabId?: string | null;
  setActiveTab?: (tabId: string) => void;
  store?: CardLayoutStore;
}

export function TeamCardPage({
  routeTabId = null,
  setActiveTab,
  store: storeProp,
}: TeamCardPageProps) {
  const { nonprofit, team, invitations, refresh, isOwner, volunteers } = useWorkspaceData();
  const { user } = useAuth();
  const { userRole, orgRecordModelV2Enabled, expandedStencilV8Enabled } = useWorkspace() as {
    userRole?: unknown;
    orgRecordModelV2Enabled?: boolean;
    expandedStencilV8Enabled?: boolean;
  };
  const [, setParams] = useSearchParams();
  const scene = useMlScene();

  const role = typeof userRole === 'string' ? userRole : null;
  const viewer = useMemo<CardViewer>(() => ({ tier: getTeamRoleTier(role), role }), [role]);
  const savedStore = useMemo(() => storeProp ?? createSavedCardLayoutStore(), [storeProp]);
  const orgRecordVisible = orgRecordModelV2Enabled === true;
  const fieldReportsEnabled = isFieldReportReviewEnabled();
  const modules = useMemo(
    () => visibleTeamCardModules({ orgRecordVisible, fieldReportsEnabled }),
    [orgRecordVisible, fieldReportsEnabled],
  );
  const registry = useMemo(() => teamCardRegistry(modules), [modules]);
  const seeds = useMemo<readonly LayoutSeed[]>(
    () => modules.map((module) => module.card.key),
    [modules],
  );
  const { openCard, setOpenCard, initialVolunteersBody } = useOpenCard(registry, routeTabId);

  const onNavigateTab = useCallback(
    (tabId: string) => {
      if (setActiveTab) {
        setActiveTab(tabId);
        return;
      }
      setParams(
        (prev) => {
          const next = new URLSearchParams(writeCardParam(prev.toString(), null));
          next.set(DASHBOARD_TAB_PARAM, tabId);
          return next;
        },
        { replace: true },
      );
    },
    [setActiveTab, setParams],
  );

  const nonprofitId = typeof nonprofit?.id === 'string' ? nonprofit.id : '';
  const nonprofitName = typeof nonprofit?.name === 'string' ? nonprofit.name : null;
  const nonprofitRef = useMemo(
    () => ({ id: nonprofitId || undefined, name: nonprofitName }),
    [nonprofitId, nonprofitName],
  );
  const doors = useMemo<TeamPageDoors>(
    () => ({
      nonprofit: nonprofitRef,
      isOwner: Boolean(isOwner),
      volunteers: Array.isArray(volunteers) ? volunteers : [],
      onRefresh: () => refresh?.(),
      initialVolunteersBody,
      onNavigateTab,
      onOpenCard: setOpenCard,
    }),
    [initialVolunteersBody, isOwner, nonprofitRef, onNavigateTab, refresh, setOpenCard, volunteers],
  );

  const roster = (Array.isArray(team) ? team : []) as TeamRosterRow[];
  const inviteList = (Array.isArray(invitations) ? invitations : []) as TeamInvitation[];
  const topLeftAction = (
    <button
      type="button"
      className={`${v8Faces.v8Btn} ${v8Faces.v8BtnPri}`}
      data-testid="team-invite-btn"
      onClick={() => setOpenCard('staff')}
    >
      Invite teammate
    </button>
  );

  return (
    <div
      className={styles.page}
      data-testid="team-card-page"
      style={workspaceAccentVars('team', scene) as unknown as CSSProperties}
    >
      <TeamPageDataProvider
        nonprofitId={nonprofitId}
        team={roster}
        invitations={inviteList}
        userId={user?.id}
        orgRecordVisible={orgRecordVisible}
        fieldReportsEnabled={fieldReportsEnabled}
      >
        <TeamPageDoorsProvider value={doors}>
          <Suspense
            fallback={
              <div role="status" aria-busy="true" aria-label="Loading Team cards">
                <span className="sr-only">Loading Team cards</span>
              </div>
            }
          >
            <WorkspaceCardPage
              registry={registry}
              defaults={seeds}
              store={savedStore}
              orgKey={nonprofitId}
              expandedStencil={expandedStencilV8Enabled}
              viewer={viewer}
              label="Team cards"
              openCard={openCard}
              onOpenCardChange={setOpenCard}
              onAskPhil={askPhilAboutTeamCard}
              title={WORKSPACE_HEADER_COPY.team.title}
              subtitle={WORKSPACE_HEADER_COPY.team.subtitle}
              topLeftAction={topLeftAction}
              freshnessLabel="Roster synced"
              brief={<TeamPhilBrief />}
            />
          </Suspense>
        </TeamPageDoorsProvider>
      </TeamPageDataProvider>
    </div>
  );
}

export default TeamCardPage;
