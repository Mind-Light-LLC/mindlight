/**
 * Event and keyboard subscriptions for WorkspaceSidePortal (`Cmd+.` shortcut
 * and `ml-open-side-portal` custom event routing for artifacts, documents/drafts,
 * and run outputs), plus safe external URL opening. No em dashes.
 */
import { useEffect } from 'react';
import { cleanPortalDisplayTitle, normalizeSidePortalOmniInput } from './sidePortalModel';
import {
  OPEN_SIDE_PORTAL_EVENT,
  type OpenSidePortalDetail,
  type SidePortalArtifactItem,
  type SidePortalLiveDraftPayload,
  type SidePortalTab,
} from './sidePortalTypes';

export function openExternalPortalUrl(rawUrl: string): void {
  if (typeof window === 'undefined') return;
  const resolved = normalizeSidePortalOmniInput(rawUrl);
  const targetUrl =
    resolved.kind === 'url'
      ? resolved.url
      : /^https?:\/\//i.test(rawUrl.trim())
        ? rawUrl.trim()
        : null;
  if (!targetUrl) return;
  window.open(targetUrl, '_blank', 'noopener,noreferrer');
}

export function upsertLiveDraftTabInList(
  prev: readonly SidePortalTab[],
  draft: SidePortalLiveDraftPayload,
): { tabs: SidePortalTab[]; tabId: string } {
  const tabId = `draft-${draft.id}`;
  const label = cleanPortalDisplayTitle(draft.title).slice(0, 24) || 'Phil Draft';
  const idx = prev.findIndex((t) => t.id === tabId);
  const tabs =
    idx >= 0
      ? prev.map((t, i) => (i === idx ? { ...t, label } : t))
      : [...prev, { id: tabId, kind: 'live_draft' as const, label, liveDraftId: draft.id }];
  return { tabs, tabId };
}

export interface UseSidePortalOpenEventsArgs {
  liveDraftArtifacts: readonly SidePortalArtifactItem[];
  liveDrafts: Record<string, SidePortalLiveDraftPayload>;
  setOpen: (next: boolean | ((prev: boolean) => boolean)) => void;
  setWide: (next: boolean | ((prev: boolean) => boolean)) => void;
  setActivePortalTabId: (id: string) => void;
  openExternalUrl?: (url: string) => void;
  openLiveDraftTab: (draft: SidePortalLiveDraftPayload) => void;
  upsertLiveDraft: (draft: SidePortalLiveDraftPayload) => SidePortalLiveDraftPayload;
  suppressOpen?: boolean;
}

export function useSidePortalOpenEvents({
  liveDraftArtifacts,
  liveDrafts,
  setOpen,
  setWide,
  setActivePortalTabId,
  openExternalUrl = openExternalPortalUrl,
  openLiveDraftTab,
  upsertLiveDraft,
  suppressOpen = false,
}: UseSidePortalOpenEventsArgs): void {
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key === '.') {
        e.preventDefault();
        if (suppressOpen) return;
        setOpen((prev) => !prev);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [setOpen, suppressOpen]);

  useEffect(() => {
    const onOpenRequest = (event: Event) => {
      const detail = (event as CustomEvent<OpenSidePortalDetail>).detail ?? {};
      if (detail.action === 'close') {
        setOpen(false);
        return;
      }
      if (detail.action === 'toggle') {
        if (!suppressOpen) setOpen((prev) => !prev);
        return;
      }
      if (typeof detail.wide === 'boolean') setWide(detail.wide);
      if (detail.url) {
        openExternalUrl(detail.url);
        return;
      }
      if (detail.liveDraft) {
        if (detail.backgroundOnly === true || suppressOpen) upsertLiveDraft(detail.liveDraft);
        else openLiveDraftTab(detail.liveDraft);
        return;
      }
      // Work/action cards and feature setups open in centered Modals, never in the Side Portal.
      if (detail.tab === 'card_workbench' || detail.cardWorkbench || detail.setupKind) {
        return;
      }
      if (detail.tab === 'live_draft') {
        if (suppressOpen) return;
        const firstId = liveDraftArtifacts[0]?.liveDraftId;
        if (firstId && liveDrafts[firstId]) {
          openLiveDraftTab(liveDrafts[firstId]);
        } else {
          setActivePortalTabId('launcher');
          setOpen(true);
        }
        return;
      }
      if (detail.tab) setActivePortalTabId(detail.tab);
      if (detail.backgroundOnly !== true && !suppressOpen) setOpen(true);
    };
    window.addEventListener(OPEN_SIDE_PORTAL_EVENT, onOpenRequest);
    return () => window.removeEventListener(OPEN_SIDE_PORTAL_EVENT, onOpenRequest);
  }, [
    liveDraftArtifacts,
    liveDrafts,
    openExternalUrl,
    openLiveDraftTab,
    setActivePortalTabId,
    setOpen,
    setWide,
    suppressOpen,
    upsertLiveDraft,
  ]);
}
