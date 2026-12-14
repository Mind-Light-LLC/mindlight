/**
 * The Grants page as one grid of cards (workspace-card-grid/spec.md). It reads once for every
 * card through the page data provider, hands the shell the registry, the default layout and
 * the viewer, and keeps the open card in the `card` parameter so a shared link lands on the
 * same pop-up. Today's addresses keep working: `grants:<lens>` opens that lens's card, and
 * `grants:<applicationId>[:<stage>]` opens the `draft` card on that application.
 */
import React, { Suspense, useCallback, useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router';
import { useWorkspace } from '@contexts/WorkspaceContext';
import { WorkspaceCardPage, createSavedCardLayoutStore } from '@features/widgets';
import { readCardParam, writeCardParam } from '@features/widgets';
import type {
  CardLayoutStore,
  CardModule,
  CardViewer,
  CrossWorkspaceCardLink,
} from '@features/widgets';
import { getTeamRoleTier } from '@lib/teamRoleTiers';
import { GRANTS_SEEDS, grantsCardRegistry } from './cardRegistry';
import { useGrantsPageData } from './data/GrantsPageDataProvider';
import { GrantsCardsHost } from './GrantsCardsHost';
import { cardForTabId } from './deepLinks';
import {
  buildGrantWorkspaceTabId,
  openGrantWorkspace,
  type OpenGrantWorkspaceFn,
} from './openLink';
import {
  buildGrantAskPhilDraft,
  openGrantSidePortalDraft,
} from './workbench/grantSidePortalBridge';

export interface GrantsCardPageProps {
  /** The open organization. The page mounts only when there is one. */
  nonprofitId: string;
  /** The dashboard tab id the page was reached by, for today's deep links. */
  routeTabId?: string | null;
  /** Optional callback invoked when a card navigates into the 7-stage `GrantScreen`. */
  onOpenGrant?: OpenGrantWorkspaceFn;
}

/** True once the resolved organization id is ready (never the unclaimed boot placeholder). */
export function useGrantsCardGrid(nonprofitId: string | null | undefined): boolean {
  return Boolean(nonprofitId && nonprofitId !== 'unclaimed-user-dashboard');
}

/**
 * The person looking at the page, as the shell decides what each card shows them
 * (access.md): their role's tier, with a platform admin read as leadership.
 */
export function useGrantsCardViewer(): CardViewer {
  const { userRole, isPlatformAdmin } = useWorkspace();
  const role = typeof userRole === 'string' ? userRole : null;
  const admin = isPlatformAdmin === true;
  return useMemo(() => ({ tier: admin ? 0 : getTeamRoleTier(role), role }), [admin, role]);
}

/** The open card from a search string, else from the address the page was reached by. */
function openCardAtFirst(search: string, routeTabId: string | null): string | null {
  return readCardParam(search) ?? cardForTabId(routeTabId)?.card ?? null;
}

interface GrantsCardPageInnerProps {
  nonprofitId: string;
  store: CardLayoutStore;
  viewer: CardViewer;
  openCard: string | null;
  onOpenCardChange: (key: string | null) => void;
}

function GrantsCardPageInner({
  nonprofitId,
  store,
  viewer,
  openCard,
  onOpenCardChange,
}: GrantsCardPageInnerProps) {
  const data = useGrantsPageData();
  const { expandedStencilV8Enabled } = useWorkspace();
  const onAskPhil = useCallback(
    (module: CardModule) => {
      openGrantSidePortalDraft(buildGrantAskPhilDraft(module, data), () => onOpenCardChange(null));
    },
    [data, onOpenCardChange],
  );
  const connectedLinks = useMemo<readonly CrossWorkspaceCardLink[]>(() => {
    const apps = Array.isArray(data?.applications) ? data.applications : [];
    const awarded = apps.filter(
      (app) => app.status === 'awarded' || app.status === 'approved',
    ).length;
    const total = apps.length;
    const grantSummary =
      awarded > 0
        ? `${awarded} ${awarded === 1 ? 'award' : 'awards'}`
        : total > 0
          ? `${total} ${total === 1 ? 'application' : 'applications'}`
          : 'Grant portfolio';
    const canSeeDonors = viewer.tier >= 0 && viewer.tier <= 4;
    return [
      {
        id: 'grants-to-programs',
        targetPage: 'programs',
        targetCardKey: 'funding',
        workspaceLabel: 'Programs',
        detail: 'Funded-through windows & delivery',
      },
      {
        id: 'grants-to-finances',
        targetPage: 'finances',
        targetCardKey: 'funds',
        workspaceLabel: 'Finances',
        detail: `${grantSummary} · Restricted funds`,
      },
      ...(canSeeDonors
        ? [
            {
              id: 'grants-to-donors',
              targetPage: 'donors' as const,
              targetCardKey: 'giving',
              workspaceLabel: 'Donors',
              detail: 'Matching gifts & YTD giving',
            },
          ]
        : []),
    ];
  }, [data?.applications, viewer.tier]);
  const resolveConnectedLinks = useCallback(() => connectedLinks, [connectedLinks]);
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
        openCard={openCard}
        onOpenCardChange={onOpenCardChange}
        onAskPhil={onAskPhil}
        resolveConnectedLinks={resolveConnectedLinks}
        expandedStencil={
          typeof expandedStencilV8Enabled === 'boolean' ? expandedStencilV8Enabled : undefined
        }
      />
    </Suspense>
  );
}

export function GrantsCardPage({
  nonprofitId,
  routeTabId = null,
  onOpenGrant: onOpenGrantProp,
}: GrantsCardPageProps) {
  const [searchParams, setSearchParams] = useSearchParams();
  const link = useMemo(() => cardForTabId(routeTabId), [routeTabId]);
  const [openCard, setOpenCard] = useState<string | null>(() =>
    openCardAtFirst(`?${searchParams.toString()}`, routeTabId),
  );
  // Phil or a bookmark can name a card while the page is open. Follow it.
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
  // The same host a borrowing page mounts, so the page and a borrowed card read alike.
  return (
    <GrantsCardsHost nonprofitId={nonprofitId} link={link} onOpenGrant={handleOpenGrant}>
      {() => (
        <GrantsCardPageInner
          nonprofitId={nonprofitId}
          store={store}
          viewer={viewer}
          openCard={openCard}
          onOpenCardChange={onOpenCardChange}
        />
      )}
    </GrantsCardsHost>
  );
}
