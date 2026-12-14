/**
 * Unified v8 Grants card page (`grants.card_grid`), replacing the legacy double header,
 * sub-tab bar, and double page inset with one `WorkspaceCardPage` header (`Grants`,
 * subtitle, and deterministic lit-orb Phil brief). No freshness pill: nothing records
 * when grant search last ran, so the header claims no time it cannot show.
 */
import React, { Suspense, useCallback, useEffect, useMemo, useState } from 'react';
import { Plus } from 'lucide-react';
import { useSearchParams } from 'react-router';
import { useWorkspace } from '@contexts/WorkspaceContext';
import {
  WorkspaceCardPage,
  createSavedCardLayoutStore,
  readCardParam,
  v8Faces,
  writeCardParam,
} from '@features/widgets';
import type { CardLayoutStore, CardModule, CardViewer } from '@features/widgets';
import {
  APPLICATIONS_LENS_VIEWS,
  applicationsInLens,
} from '../workspace-v2/portfolio/applicationsLensViews';
import { toDisplayStatus } from '../workspace-v2/portfolio/statusModel';
import { deadlinesFace } from './cards/deadlines/faceModels';
import { isInProgress } from './cards/pipeline/pipelineModel';
import { GRANTS_SEEDS, grantsCardRegistry } from './cardRegistry';
import { useGrantsPageData, type GrantsPageData } from './data/GrantsPageDataProvider';
import { cardForTabId, type GrantsCardLink } from './deepLinks';
import { useGrantsCardViewer, type GrantsCardPageProps } from './GrantsCardPage';
import { GrantsCardsHost } from './GrantsCardsHost';
import {
  buildGrantWorkspaceTabId,
  openGrantWorkspace,
  type OpenGrantWorkspaceFn,
} from './openLink';
import {
  buildGrantAskPhilDraft,
  openGrantSidePortalDraft,
} from './workbench/grantSidePortalBridge';

const GRANTS_SUBTITLE = "Every grant you're working, from first read to hearing back.";
const EMPTY_BRIEF =
  'Upload a grant guideline or open a matched opportunity below, and Phil drafts each section from your record.';

const countPhrase = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

function effectiveTab(routeTabId: string | null, tabParam: string | null): string | null {
  return routeTabId && routeTabId !== 'grants' ? routeTabId : (tabParam ?? routeTabId);
}

function resolveCardLink(tabId: string | null): GrantsCardLink | null {
  if (typeof tabId === 'string') {
    const parts = tabId.split(':').map((part) => part.trim());
    const named =
      parts.length === 1
        ? parts[0]
        : parts.length === 2 && parts[0] === 'grants'
          ? parts[1]
          : undefined;
    if (named && grantsCardRegistry.catalog.has(named)) {
      return { card: named as GrantsCardLink['card'], applicationId: null, stage: null };
    }
  }
  return cardForTabId(tabId);
}

function briefBody(data: GrantsPageData): React.ReactNode {
  const appState = data.reads?.applications?.state ?? 'ready';
  if (appState === 'loading') return 'Reading your grant applications and deadlines.';
  if (appState === 'failed') return 'Your grant applications could not load right now.';
  const apps = Array.isArray(data.applications) ? data.applications : [];
  if (apps.length === 0) return EMPTY_BRIEF;

  const now = new Date();
  const deadlines = deadlinesFace(data, '1x1', now);
  const matches = applicationsInLens(apps, APPLICATIONS_LENS_VIEWS.matches, now).length;
  const active = apps.filter(isInProgress).length;
  const awarded = apps.filter((row) => toDisplayStatus(row.status).key === 'awarded').length;

  if (deadlines.state === 'ready') {
    const name = deadlines.line.replace(/ is (?:past its date|due today|due next)\.$/, '');
    const amt = `${deadlines.figure.value} ${deadlines.figure.unit}`;
    const dueLabel = deadlines.needsPerson ? amt : deadlines.figure.value === 0 ? 'today' : amt;
    const prefix = deadlines.needsPerson
      ? `${name} is `
      : `${name} is due ${deadlines.figure.value === 0 ? '' : 'in '}`;
    return (
      <>
        {prefix}
        <b>{dueLabel}</b>
        {matches > 0 ? (
          <>
            , with <b>{countPhrase(matches, 'saved match', 'saved matches')}</b> to check for fit.
          </>
        ) : active > 1 ? (
          <>
            , across <b>{active} active applications</b> in your pipeline.
          </>
        ) : (
          <>, and Phil drafts each section from your record.</>
        )}
      </>
    );
  }
  if (active > 0) {
    return (
      <>
        <b>{countPhrase(active, 'application', 'applications')}</b> in progress
        {matches > 0 ? (
          <>
            {' '}
            and <b>{countPhrase(matches, 'saved match', 'saved matches')}</b>
          </>
        ) : null}{' '}
        on your Grants record.
      </>
    );
  }
  if (matches > 0) {
    return (
      <>
        <b>{countPhrase(matches, 'saved match', 'saved matches')}</b> waiting to check for fit on
        your Grants record.
      </>
    );
  }
  const summary =
    awarded > 0
      ? countPhrase(awarded, 'award', 'awards')
      : countPhrase(apps.length, 'grant', 'grants');
  return (
    <>
      <b>{summary}</b> on your Grants record. Open a card below to review status and deadlines.
    </>
  );
}

function GrantsPhilBrief() {
  return <span data-testid="grants-phil-sentence">{briefBody(useGrantsPageData())}</span>;
}

interface V8GrantsCardPageInnerProps {
  nonprofitId: string;
  store: CardLayoutStore;
  viewer: CardViewer;
  openCard: string | null;
  onOpenCardChange: (key: string | null) => void;
  onOpenGrant: OpenGrantWorkspaceFn;
}

function V8GrantsCardPageInner({
  nonprofitId,
  store,
  viewer,
  openCard,
  onOpenCardChange,
  onOpenGrant,
}: V8GrantsCardPageInnerProps) {
  const data = useGrantsPageData();
  const { expandedStencilV8Enabled } = useWorkspace();
  const leadApplication = useMemo(() => {
    const apps = Array.isArray(data.applications) ? data.applications : [];
    return apps.find(isInProgress) ?? apps[0] ?? null;
  }, [data.applications]);
  const onAskPhil = useCallback(
    (module: CardModule) => {
      openGrantSidePortalDraft(buildGrantAskPhilDraft(module, data), () => onOpenCardChange(null));
    },
    [data, onOpenCardChange],
  );
  return (
    <Suspense
      fallback={
        <div role="status" aria-busy="true" aria-label="Loading Grants cards">
          <span className="sr-only">Loading Grants cards</span>
        </div>
      }
    >
      <WorkspaceCardPage
        registry={grantsCardRegistry}
        defaults={GRANTS_SEEDS}
        store={store}
        orgKey={nonprofitId}
        viewer={viewer}
        label="Grants cards"
        title="Grants"
        subtitle={GRANTS_SUBTITLE}
        topLeftAction={
          <button
            type="button"
            className={`${v8Faces.v8Btn} ${v8Faces.v8BtnPri}`}
            data-testid="grants-top-left-action-btn"
            onClick={() => onOpenCardChange('matches')}
          >
            <Plus size={15} aria-hidden="true" />
            <span>Find or add grants</span>
          </button>
        }
        headerTools={
          leadApplication ? (
            <button
              type="button"
              className={v8Faces.v8Btn}
              data-testid="grants-open-workspace-btn"
              onClick={() => onOpenGrant(leadApplication.id)}
            >
              <span>Open grant workspace</span>
            </button>
          ) : undefined
        }
        brief={<GrantsPhilBrief />}
        openCard={openCard}
        onOpenCardChange={onOpenCardChange}
        onAskPhil={onAskPhil}
        expandedStencil={
          typeof expandedStencilV8Enabled === 'boolean' ? expandedStencilV8Enabled : undefined
        }
      />
    </Suspense>
  );
}

export function V8GrantsCardPage({
  nonprofitId,
  routeTabId = null,
  onOpenGrant: onOpenGrantProp,
}: GrantsCardPageProps) {
  const [searchParams, setSearchParams] = useSearchParams();
  const resolvedTab = effectiveTab(routeTabId, searchParams.get('tab'));
  const link = useMemo(() => resolveCardLink(resolvedTab), [resolvedTab]);
  const [openCard, setOpenCard] = useState<string | null>(
    () => readCardParam(`?${searchParams.toString()}`) ?? link?.card ?? null,
  );
  useEffect(() => {
    if (link) setOpenCard(link.card);
  }, [link]);
  const store = useMemo(() => createSavedCardLayoutStore(), []);
  const viewer = useGrantsCardViewer();
  const onOpenCardChange = useCallback(
    (key: string | null) => {
      setOpenCard(key);
      setSearchParams((prior) => new URLSearchParams(writeCardParam(`?${prior}`, key)), {
        replace: true,
      });
    },
    [setSearchParams],
  );
  const handleOpenGrant = useCallback<OpenGrantWorkspaceFn>(
    (applicationId, stage) => {
      const trimmed = applicationId.trim();
      if (!trimmed) return;
      setOpenCard(null);
      const tabId = buildGrantWorkspaceTabId(trimmed, stage);
      setSearchParams(
        (prior) => {
          const next = new URLSearchParams(writeCardParam(`?${prior}`, null));
          next.set('tab', tabId);
          return next;
        },
        { replace: true },
      );
      onOpenGrantProp?.(trimmed, stage);
      openGrantWorkspace(trimmed, stage);
    },
    [onOpenGrantProp, setSearchParams],
  );
  return (
    <GrantsCardsHost nonprofitId={nonprofitId} link={link} onOpenGrant={handleOpenGrant}>
      {() => (
        <V8GrantsCardPageInner
          nonprofitId={nonprofitId}
          store={store}
          viewer={viewer}
          openCard={openCard}
          onOpenCardChange={onOpenCardChange}
          onOpenGrant={handleOpenGrant}
        />
      )}
    </GrantsCardsHost>
  );
}
