import { useEffect, useMemo, useState, type CSSProperties } from 'react';
import { useLocation } from 'react-router';
import { useWorkspace } from '@contexts/WorkspaceContext';
import { workspaceAccentVars } from '@features/phil';
import { WorkspaceCardPage, type CardLayoutStore, type CardViewer } from '@features/widgets';
import { useMlScene } from '@hooks/useMlScene';
import { PhilCardsDataProvider, buildPhilCardRegistry } from './philActionCards';
import { briefLine, statusPill } from './philPageModel';
import { lastConversationLine } from './philPageNow';
import { parsePhilPageTab } from './philPageTabModel';
import { usePhilPageData } from './usePhilPageData';
import titledStyles from './philTitledPage.module.css';

const SUBTITLE =
  'Connections to platforms and agents, guardrails, activity, and your conversations.';

const FIXED_PHIL_LAYOUT: CardLayoutStore = {
  load: () => Promise.resolve([]),
  save: () => Promise.resolve(),
};

const NO_CUSTOM_VIEWS = (): void => undefined;

/** Maps legacy `phil:overview:<section>` deep links directly to the matching Action Card sheet. */
export function resolveInitialPhilCard(routeTabId?: string | null, search?: string): string | null {
  const tabFromSearch = search ? new URLSearchParams(search).get('tab') : null;
  const parsed = parsePhilPageTab(tabFromSearch) ?? parsePhilPageTab(routeTabId);
  if (parsed === 'access') return 'connections';
  if (parsed === 'activity') return 'activity';
  if (parsed === 'guardrails') return 'guardrails';
  return null;
}

/**
 * The Phil page (`phil:overview`), unified onto `WorkspaceCardPage` like Memory:
 * - Canonical `Phil` heading with gold accent bar, status pill, and brief
 * - `Connections` (1x1): platforms, messaging channels, and outside MCP agents
 * - `Guardrails` (1x1): Pause Phil, autonomy ceilings, and web verification rules
 * - `Activity` / `Your activity` (2x1): full org + shared admin activity for admins;
 *   own activity + shared admin updates for standard members
 * - `Your chats` (4x2 large rectangle): chat previews with live Operating indicators
 */
export function PhilPage({ routeTabId }: { routeTabId?: string }) {
  const { expandedStencilV8Enabled } = useWorkspace() as { expandedStencilV8Enabled?: boolean };
  const data = usePhilPageData();
  const scene = useMlScene();
  const location = useLocation();
  const deepLinkedCard = useMemo(
    () => resolveInitialPhilCard(routeTabId, location.search),
    [location.search, routeTabId],
  );
  const [openCard, setOpenCard] = useState<string | null>(deepLinkedCard);

  useEffect(() => {
    if (deepLinkedCard) setOpenCard(deepLinkedCard);
  }, [deepLinkedCard]);

  const now = new Date();
  const brief = briefLine(data.ledger);
  const lastLine = data.log.readable ? lastConversationLine(data.log.rows, now) : '';
  const pill = statusPill(data.ledger, data.guardrails.state?.paused === true);

  const built = useMemo(() => buildPhilCardRegistry(data.isAdminViewer), [data.isAdminViewer]);
  const viewer = useMemo<CardViewer>(
    () => (data.isAdminViewer ? { tier: 0, role: 'admin' } : { tier: 2, role: 'staff' }),
    [data.isAdminViewer],
  );

  return (
    <div
      className={titledStyles.titledGold}
      data-testid="phil-page"
      data-titled-gold-page="true"
      style={workspaceAccentVars('home', scene) as unknown as CSSProperties}
    >
      <PhilCardsDataProvider data={data} now={now}>
        <WorkspaceCardPage
          registry={built.registry}
          defaults={built.seeds}
          store={FIXED_PHIL_LAYOUT}
          orgKey={data.nonprofitId || 'phil-page'}
          viewer={viewer}
          label="Phil cards"
          openCard={openCard}
          onOpenCardChange={setOpenCard}
          arranging={false}
          onBuildWithPhil={NO_CUSTOM_VIEWS}
          expandedStencil={expandedStencilV8Enabled}
          title="Phil"
          subtitle={SUBTITLE}
          freshnessLabel={pill ?? undefined}
          headerTools={
            pill ? (
              <span className="sr-only" data-testid="phil-page-status">
                {pill}
              </span>
            ) : undefined
          }
          brief={
            <span data-testid="phil-page-brief">
              {brief.strong ? <b>{brief.strong}</b> : null}
              {brief.rest}
              {lastLine}
            </span>
          }
        />
      </PhilCardsDataProvider>
    </div>
  );
}
