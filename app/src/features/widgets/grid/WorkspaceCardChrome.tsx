/**
 * Chrome and cell helpers extracted from WorkspaceCardPage so the orchestrator stays compact:
 * renders individual card cells (reflecting mutable card lens overrides), computes focus
 * recovery and gallery offerings, and renders either the v8 page header or legacy toolbar.
 */
import { useEffect, useMemo, useRef, useState } from 'react';
import type { CSSProperties, MutableRefObject, ReactNode, RefObject } from 'react';
import { LayoutGrid, Plus, RefreshCw } from 'lucide-react';
import { CardFrame, openButtonId } from './CardFrame';
import type { CardSlot } from './CardFrame';
import type { GalleryCard } from './CardGallery';
import { cardAccessViewOnly } from './cardAccessPolicy';
import type { CardPopupFilter } from './cardCapture';
import { galleryKeys } from './cardLayout';
import { useCardLensConfig } from './cardLensStore';
import type { CardModule } from './cardModule';
import { clampCardSize, sizeClass } from './cardSizes';
import { cardVisibility } from './cardVisibility';
import type { CardViewer } from './cardVisibility';
import type { CardCatalog, CardLayout } from './gridTypes';
import { CardFace } from './stencils/StencilFace';
import type { V8TrayCardEntry } from './V8CardTray';
import v8Chrome from './v8Chrome.module.css';
import styles from './cardGrid.module.css';

const STILL = { arranging: false, busy: null, handle: null, onNextSize: null, onCornerDown: null };
const ARRANGING_NOTE = 'Drag a card to move it. Pull its corner to resize it.';

export const ADD_BUTTON = 'ADD_BUTTON';

export interface CardCellProps {
  readonly module: CardModule;
  readonly slot: CardSlot;
  readonly viewer: CardViewer;
  readonly orgKey?: string | null;
  /** Opens the card's pop-up; a stencil row passes the item it stands for. */
  readonly onOpen: (filter?: CardPopupFilter) => void;
}

/** Renders one card frame and its face for a computed layout slot, reflecting lens overrides. */
export function CardCell({ module, slot, viewer, orgKey, onOpen }: CardCellProps) {
  const state = module.useCardState();
  const { override } = useCardLensConfig(module.card.page, module.card.key, orgKey);
  const effectiveTitle = override?.title?.trim();
  const effectiveSentence = override?.sentence?.trim();
  const effectiveSlot = useMemo(
    () =>
      effectiveTitle && effectiveTitle !== slot.card.title
        ? { ...slot, card: { ...slot.card, title: effectiveTitle } }
        : slot,
    [effectiveTitle, slot],
  );
  const viewOnly =
    module.viewOnly?.(viewer) ?? cardAccessViewOnly(module.card, viewer) ?? undefined;
  return (
    <CardFrame
      slot={effectiveSlot}
      icon={module.icon}
      state={state}
      viewOnly={viewOnly}
      onOpen={slot.lifted ? undefined : () => onOpen()}
    >
      {effectiveSentence ? (
        <p className={styles.note} data-testid="card-lens-sentence">
          {effectiveSentence}
        </p>
      ) : null}
      <CardFace
        module={module}
        slot={effectiveSlot}
        open={onOpen}
        stale={state.status === 'ready' && Boolean(state.stale)}
      />
    </CardFrame>
  );
}

/** Builds the lifted full-preview CardSlot shown inside a wide card popup. */
export function pictureSlot(module: CardModule, viewer: CardViewer): CardSlot {
  const { card } = module;
  const size = clampCardSize(card.maxSize, card);
  const visibility = cardVisibility(card, viewer) === 'summary' ? 'summary' : 'full';
  return {
    card,
    visibility,
    savedSize: size,
    size,
    sizeClass: sizeClass(size),
    lifted: true,
    controls: STILL,
  };
}

/** Chooses the card handle (or Add button) to focus after a card is added or removed. */
export function focusAfter(before: readonly string[], after: readonly string[]): string | null {
  const added = after.find((key) => !before.includes(key));
  if (added) return added;
  const gone = before.findIndex((key) => !after.includes(key));
  if (gone === -1) return null;
  return after[Math.min(gone, after.length - 1)] ?? ADD_BUTTON;
}

/** Computes tray and legacy gallery offerings while Arrange mode is open. */
export function buildGalleryOfferings(args: {
  readonly hasCustomGallery: boolean;
  readonly isV8Chrome: boolean;
  readonly arranging: boolean;
  readonly galleryOpen: boolean;
  readonly layout: CardLayout;
  readonly catalog: CardCatalog;
  readonly modules: ReadonlyMap<string, CardModule>;
  readonly viewer: CardViewer;
}): { readonly offeredEntries: V8TrayCardEntry[]; readonly offered: GalleryCard[] } {
  const offeredEntries: V8TrayCardEntry[] =
    !args.hasCustomGallery && args.arranging
      ? galleryKeys(args.layout, args.catalog).flatMap((key) => {
          const mod = args.modules.get(key);
          return mod && cardVisibility(mod.card, args.viewer) !== 'hidden'
            ? [{ key, module: mod }]
            : [];
        })
      : [];
  const offered: GalleryCard[] =
    !args.hasCustomGallery && !args.isV8Chrome && args.arranging && args.galleryOpen
      ? offeredEntries.map(({ key, module: mod }) => ({
          key,
          card: mod.card,
          icon: mod.icon,
        }))
      : [];
  return { offeredEntries, offered };
}

/** Restores keyboard focus to the card button after closing a workbench or editing layout. */
export function useWorkspaceFocusRestore(args: {
  readonly open: CardModule | null;
  readonly layout: CardLayout;
  readonly modules: ReadonlyMap<string, CardModule>;
  readonly rootRef: RefObject<HTMLDivElement>;
  readonly addButtonRef: RefObject<HTMLButtonElement>;
  readonly focusNextRef: MutableRefObject<string | null>;
}): void {
  const { open, layout, modules, rootRef, addButtonRef, focusNextRef } = args;
  const lastOpen = useRef<CardModule | null>(null);

  useEffect(() => {
    const closed = lastOpen.current;
    lastOpen.current = open;
    if (open || !closed) return;
    const root = rootRef.current;
    const button = root?.querySelector<HTMLElement>(`[data-opens="${openButtonId(closed.card)}"]`);
    if (button && !root?.contains(document.activeElement)) button.focus();
  }, [open, rootRef]);

  useEffect(() => {
    const key = focusNextRef.current;
    if (!key) return;
    focusNextRef.current = null;
    const mod = key === ADD_BUTTON ? undefined : modules.get(key);
    const handle = mod
      ? rootRef.current?.querySelector<HTMLElement>(`[data-handle="${openButtonId(mod.card)}"]`)
      : addButtonRef.current;
    handle?.focus();
  }, [layout, modules, rootRef, addButtonRef, focusNextRef]);
}

export interface WorkspacePageHeaderProps {
  readonly isV8Chrome: boolean;
  readonly embeddedPreview?: boolean;
  readonly title?: string;
  readonly subtitle?: string;
  readonly topLeftAction?: ReactNode;
  readonly freshnessLabel?: string;
  readonly headerTools?: ReactNode;
  readonly brief?: ReactNode;
  readonly notice: string | null;
  readonly status: 'loading' | 'ready';
  readonly arranging: boolean;
  readonly uncontrolledArranging: boolean;
  readonly hasCustomGallery: boolean;
  readonly doorStyle: CSSProperties;
  readonly addButtonRef: RefObject<HTMLButtonElement>;
  readonly onSetArranging: (next: boolean) => void;
  readonly onOpenGallery: () => void;
}

/** Renders the v8 page header/brief or the legacy page arrange toolbar and status notice. */
export function WorkspacePageHeader(p: WorkspacePageHeaderProps) {
  const [refreshing, setRefreshing] = useState(false);

  useEffect(() => {
    if (typeof window === 'undefined') return undefined;
    const onState = (event: Event) => {
      const next = (event as CustomEvent<{ refreshing?: boolean }>).detail?.refreshing;
      if (typeof next === 'boolean') setRefreshing(next);
    };
    window.addEventListener('ml-workspace-tab-refresh-state', onState);
    return () => window.removeEventListener('ml-workspace-tab-refresh-state', onState);
  }, []);

  const handleRefresh = () => {
    if (typeof window === 'undefined') return;
    window.dispatchEvent(new CustomEvent('ml-request-tab-refresh'));
  };

  return (
    <>
      {p.isV8Chrome ? (
        <header className={v8Chrome.v8Top}>
          <div className={v8Chrome.v8TitleBar}>
            {p.embeddedPreview ? (
              <div role="heading" aria-level={2} className={v8Chrome.v8TitleHeading}>
                {p.title}
              </div>
            ) : (
              <h1>{p.title}</h1>
            )}
            {p.subtitle ? <p>{p.subtitle}</p> : null}
          </div>
          {p.topLeftAction ? (
            <div data-testid="workspace-top-left-action">{p.topLeftAction}</div>
          ) : null}
          <div className={v8Chrome.v8Tools}>
            {p.freshnessLabel ? (
              <span className={v8Chrome.v8Fresh}>
                <i aria-hidden="true" />
                {refreshing ? 'Refreshing...' : p.freshnessLabel}
              </span>
            ) : null}
            {p.headerTools}
            {p.uncontrolledArranging && p.status === 'ready' ? (
              <button
                ref={p.addButtonRef}
                type="button"
                className={p.arranging ? `${v8Chrome.v8Btn} ${v8Chrome.v8BtnArr}` : v8Chrome.v8Btn}
                aria-pressed={p.arranging}
                data-testid="grid-arrange"
                onClick={() => p.onSetArranging(!p.arranging)}
              >
                <LayoutGrid size={15} aria-hidden="true" />
                <span>{p.arranging ? 'Done' : 'Arrange'}</span>
              </button>
            ) : null}
            <button
              type="button"
              className={v8Chrome.v8Btn}
              aria-label="Refresh tab"
              title="Refresh tab"
              data-testid="tab-refresh-btn"
              disabled={refreshing}
              onClick={handleRefresh}
            >
              <RefreshCw
                size={15}
                aria-hidden="true"
                className={refreshing ? 'animate-spin' : undefined}
              />
            </button>
          </div>
        </header>
      ) : null}
      {p.isV8Chrome && p.brief ? (
        <p className={v8Chrome.v8Brief}>
          <span>{p.brief}</span>
        </p>
      ) : null}
      {p.notice ? (
        <p role="status" className={styles.note}>
          {p.notice}
        </p>
      ) : null}
      {!p.isV8Chrome && p.status === 'ready' ? (
        <div className={styles.bar}>
          {p.arranging ? <p className={styles.note}>{ARRANGING_NOTE}</p> : null}
          {p.arranging && !p.hasCustomGallery ? (
            <button
              ref={p.addButtonRef}
              type="button"
              style={p.doorStyle}
              onClick={p.onOpenGallery}
            >
              <Plus size={14} aria-hidden="true" /> Add a card
            </button>
          ) : null}
          {p.uncontrolledArranging ? (
            <button
              type="button"
              style={p.doorStyle}
              aria-pressed={p.arranging}
              onClick={() => p.onSetArranging(!p.arranging)}
            >
              <LayoutGrid size={14} aria-hidden="true" /> {p.arranging ? 'Done' : 'Arrange'}
            </button>
          ) : null}
        </div>
      ) : null}
    </>
  );
}
