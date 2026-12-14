import { useReducedMotion } from 'framer-motion';
import { useTranslation } from 'react-i18next';
import { useWorkspace } from '@contexts/WorkspaceContext';
import { useProfile } from '@contexts/UserProfileContext';
import { useWorkspaceData } from '@contexts/WorkspaceDataContext';
import { FreePlatformOverviewBanner } from '@features/overview';
import { OrgRecordHome } from '@features/org-record';
import { useTrailModel } from '@features/trail';
import { colors, typography } from '@styles/tokens';
import { firstNameFrom } from './greeting';
import { HomeCardPage } from './grid/HomeCardPage';
import homeCardStyles from './grid/homeCardPage.module.css';

const UNRESOLVED_WORKSPACE_ID = 'unclaimed-user-dashboard';

const SHELL_STYLE = {
  position: 'relative' as const,
  display: 'flex' as const,
  flexDirection: 'column' as const,
  width: '100%',
  height: '100%',
  minHeight: 0,
};

const INNER_STYLE = {
  display: 'flex' as const,
  flexDirection: 'column' as const,
  flex: 1,
  minHeight: 0,
};

const CARD_PAGE_SHELL_STYLE = {
  position: 'relative' as const,
  display: 'flex' as const,
  flexDirection: 'column' as const,
  flex: '1 0 auto',
  width: '100%',
  minHeight: '100%',
};

const CARD_PAGE_INNER_STYLE = {
  display: 'flex' as const,
  flexDirection: 'column' as const,
  flex: '1 0 auto',
  width: '100%',
};

export interface HomeViewProps {
  setActiveTab: (tabId: string) => void;
  /** The dashboard tab id the router sent: `home`, a legacy alias, or `home:<card>`. */
  routeTabId?: string | null;
}

/**
 * Explicit day-one Org Record preview (`ml_day_one_home === '1'`). Isolated into
 * its own component so normal v8 Home renders never fire legacy Trail queries.
 */
function DayOneOrgRecordHome({ setActiveTab }: { setActiveTab: (tabId: string) => void }) {
  const { nonprofit, user } = useWorkspaceData();
  const { t } = useTranslation('home');
  const reducedMotion = useReducedMotion() ?? false;
  const model = useTrailModel(nonprofit.id, { reducedMotion });

  if (model.loading && !model.error) {
    return (
      <div style={SHELL_STYLE}>
        <div style={INNER_STYLE}>
          <p
            role="status"
            style={{
              margin: '4rem auto',
              textAlign: 'center',
              color: colors.textTertiary,
              fontSize: typography.base,
              fontWeight: 600,
              fontFamily: typography.family,
            }}
          >
            {t('loading')}
          </p>
        </div>
      </div>
    );
  }

  const mappedPrograms =
    model.programs.length > 0
      ? model.programs.map((p, idx) => ({
          id: p.id || `prog-${idx + 1}`,
          title: p.name,
          description:
            (p as { description?: string | null; focusArea?: string | null }).description ||
            p.focusArea ||
            'Active program from your organization record.',
        }))
      : undefined;

  return (
    <div style={SHELL_STYLE}>
      <div style={INNER_STYLE}>
        <OrgRecordHome
          nonprofit={nonprofit}
          user={user}
          programCount={model.programs.length}
          grantCount={model.grants.length}
          namedProgram={model.programs[0]?.name ?? null}
          programs={mappedPrograms}
          setActiveTab={setActiveTab}
        />
      </div>
    </div>
  );
}

/**
 * Home tab: opens unconditionally on the v8 `HomeCardPage` for every live
 * workspace, holding a calm loading skeleton during the initial boot frame
 * while `nonprofit.id` is still `unclaimed-user-dashboard`. Only an explicit
 * `ml_day_one_home === '1'` preview flag opens `OrgRecordHome`.
 */
export function HomeView({ setActiveTab, routeTabId }: HomeViewProps) {
  const { nonprofit, user } = useWorkspaceData();
  const workspace = useWorkspace() as {
    isDemoMode?: boolean;
    isFree?: boolean;
    userRole?: string | null;
    expandedStencilV8Enabled?: boolean;
  };
  const { i18n } = useTranslation('home');
  const { profile } = useProfile();
  const viewerName = typeof profile?.full_name === 'string' ? profile.full_name : null;

  const isBootingWorkspace = !nonprofit.id || nonprofit.id === UNRESOLVED_WORKSPACE_ID;
  if (isBootingWorkspace) {
    return (
      <div style={SHELL_STYLE}>
        <div style={INNER_STYLE}>
          <div
            className={homeCardStyles.page}
            data-testid="home-card-loading"
            role="status"
            aria-busy="true"
            aria-label="Loading Home cards"
          >
            <span className="sr-only">Loading Home cards</span>
          </div>
        </div>
      </div>
    );
  }

  const forceDayOne =
    typeof window !== 'undefined' && window.localStorage.getItem('ml_day_one_home') === '1';
  if (forceDayOne) {
    return <DayOneOrgRecordHome setActiveTab={setActiveTab} />;
  }

  const formattedDate = new Date()
    .toLocaleDateString(i18n.language, { weekday: 'long', month: 'long', day: 'numeric' })
    .toUpperCase();
  const showFreeBanner = !workspace.isDemoMode && Boolean(workspace.isFree);

  return (
    <div style={CARD_PAGE_SHELL_STYLE} data-testid="home-scroll-shell">
      <div style={CARD_PAGE_INNER_STYLE}>
        {showFreeBanner ? <FreePlatformOverviewBanner nonprofitId={nonprofit.id} /> : null}
        <HomeCardPage
          nonprofitId={nonprofit.id}
          userId={typeof user?.id === 'string' ? user.id : null}
          setActiveTab={setActiveTab}
          viewerRole={workspace.userRole ?? null}
          routeTabId={routeTabId}
          firstName={firstNameFrom(viewerName)}
          formattedDate={formattedDate}
          expandedStencil={workspace.expandedStencilV8Enabled}
        />
      </div>
    </div>
  );
}
