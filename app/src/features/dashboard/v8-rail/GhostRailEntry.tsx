import { useEffect, useRef, useState } from 'react';
import { useOrgFeatureFlag } from '@features/feature-flags';
import type { RailCustomWorkspace } from '../railToolkitLayout';
import v8Styles from './v8Rail.module.css';

/**
 * Thread 8: while Phil's workspace preview card is open in chat, the rail shows
 * a dashed ghost entry with the proposed name and accent where the page will go.
 * The card (T25) owns the lifecycle and fires `mindlight:workspace-preview`
 * with `{ open: true, cardId, name, colorId }`, then `{ open: false, cardId }`
 * when the preview is created, set aside, closed or unmounted. The ghost lives
 * only in memory, has a fixed size, no hover and no controls.
 *
 * After Create, the card's "Open" fires `mindlight:open-workspace-page`
 * (`{ pageId, title, tab }`); the rail opens that custom page the same way a
 * click on its rail entry does. Both listeners exist only with
 * `phil.workspace_preview` on, so with the flag off the rail is unchanged.
 */
type IdentityModule = typeof import('@lib/workspaceVisualIdentity');

export const WORKSPACE_PREVIEW_EVENT = 'mindlight:workspace-preview';
export const OPEN_WORKSPACE_PAGE_EVENT = 'mindlight:open-workspace-page';
export const WORKSPACE_PREVIEW_FLAG = 'phil.workspace_preview';
/** How long an open request waits for the rail's refresh to list the new page. */
export const OPEN_PAGE_WAIT_MS = 15_000;

export interface RailPreviewGhost {
  cardId: string;
  name: string;
  colorId: string | null;
}

export interface OpenWorkspacePageRequest {
  pageId: string;
  title: string;
  tab: string;
}

/** `ghost` is null when the preview with `cardId` closed. */
interface PreviewSignal {
  cardId: string;
  ghost: RailPreviewGhost | null;
}

const isRecord = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);
const str = (v: unknown): string => (typeof v === 'string' ? v.trim() : '');

export function parsePreviewSignal(detail: unknown): PreviewSignal | null {
  if (!isRecord(detail)) return null;
  const cardId = str(detail.cardId);
  if (!cardId) return null;
  if (detail.open !== true) return { cardId, ghost: null };
  const name = str(detail.name);
  if (!name) return null;
  return { cardId, ghost: { cardId, name, colorId: str(detail.colorId) || null } };
}

export function parseOpenPageRequest(detail: unknown): OpenWorkspacePageRequest | null {
  if (!isRecord(detail)) return null;
  const pageId = str(detail.pageId);
  if (!pageId) return null;
  return { pageId, title: str(detail.title), tab: str(detail.tab) || 'programs' };
}

export interface RailWorkspacePreviewOptions {
  orgId: string | null;
  customList: readonly RailCustomWorkspace[];
  /** What a click on a custom rail entry does. */
  onOpenCustom: (pillId: string, label: string, isCustom: boolean) => void;
  setActiveTab: (tab: string) => void;
}

/** The open ghost, or null. Listens only while `phil.workspace_preview` is on. */
export function useRailWorkspacePreview({
  orgId,
  customList,
  onOpenCustom,
  setActiveTab,
}: RailWorkspacePreviewOptions): RailPreviewGhost | null {
  const enabled = useOrgFeatureFlag(WORKSPACE_PREVIEW_FLAG, orgId);
  const [ghost, setGhost] = useState<RailPreviewGhost | null>(null);
  const [pending, setPending] = useState<OpenWorkspacePageRequest | null>(null);
  const latest = useRef({ customList, onOpenCustom, setActiveTab });
  latest.current = { customList, onOpenCustom, setActiveTab };

  useEffect(() => {
    if (!enabled || typeof window === 'undefined') return undefined;
    const onPreview = (e: Event) => {
      const signal = parsePreviewSignal((e as CustomEvent<unknown>).detail);
      if (!signal) return;
      const { cardId, ghost: next } = signal;
      setGhost((g) => next ?? (g && g.cardId === cardId ? null : g));
    };
    const onOpenPage = (e: Event) => {
      const req = parseOpenPageRequest((e as CustomEvent<unknown>).detail);
      if (!req) return;
      setGhost(null);
      const cw = latest.current.customList.find((item) => item.pageId === req.pageId);
      if (cw) {
        setPending(null);
        latest.current.onOpenCustom(cw.id, cw.label, true);
        return;
      }
      // The rail has not listed the new page yet: show its tab now, open it once it lands.
      latest.current.setActiveTab(req.tab);
      setPending(req);
    };
    window.addEventListener(WORKSPACE_PREVIEW_EVENT, onPreview);
    window.addEventListener(OPEN_WORKSPACE_PAGE_EVENT, onOpenPage);
    return () => {
      window.removeEventListener(WORKSPACE_PREVIEW_EVENT, onPreview);
      window.removeEventListener(OPEN_WORKSPACE_PAGE_EVENT, onOpenPage);
      setGhost(null);
      setPending(null);
    };
  }, [enabled]);

  useEffect(() => {
    if (!pending) return undefined;
    const cw = customList.find((item) => item.pageId === pending.pageId);
    if (cw) {
      setPending(null);
      latest.current.onOpenCustom(cw.id, cw.label, true);
      return undefined;
    }
    const timer = setTimeout(() => setPending(null), OPEN_PAGE_WAIT_MS);
    return () => clearTimeout(timer);
  }, [pending, customList]);

  return enabled ? ghost : null;
}

export interface GhostRailEntryProps {
  ghost: RailPreviewGhost | null;
  evening: boolean;
  collapsed: boolean;
  identityMod: IdentityModule | null;
}

/** The dashed placeholder. Not a button: nothing to click, hover or drag. */
export function GhostRailEntry({ ghost, evening, collapsed, identityMod }: GhostRailEntryProps) {
  if (!ghost) return null;
  const vars = identityMod ? identityMod.customWorkspaceRailVars(ghost.colorId, evening) : {};
  const label = `${ghost.name}, draft workspace, not created yet`;
  return (
    <div
      className={v8Styles.riGhost}
      style={vars}
      role="note"
      aria-label={label}
      title={collapsed ? label : undefined}
      data-color-id={ghost.colorId ?? undefined}
      data-testid="v8-rail-ghost-entry"
    >
      <span className={v8Styles.rit} aria-hidden="true">
        {ghost.name.charAt(0).toUpperCase()}
      </span>
      <span className={v8Styles.riLabel} aria-hidden="true">
        {ghost.name}
      </span>
      <span className={v8Styles.riGhostTag} aria-hidden="true">
        Draft
      </span>
    </div>
  );
}
