/**
 * The generic card page every working page is built on (spec.md, "The page"). Given its
 * registry, a layout store and the viewer, it draws the grid with the cards this person
 * is shown, each face in its frame with the module's state, saves every move through the
 * store, and opens a card's workbench on a click or Enter. When `title` is passed, the page
 * renders the v8 unified header (colored left bar, Fraunces h1, subtitle, pulsing freshness
 * pill, headerTools, Arrange/Done pill), lit-orb brief, empty ghost card, and sliding
 * bottom Arrange tray with Build with Phil.
 */
import { lazy, Suspense, useEffect, useMemo, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { useDndContext, useDraggable, useDroppable } from '@dnd-kit/core';
import { Modal } from '@components/ui/Modal';
import { SurfaceState } from '@components/ui/SurfaceState';
import { actionButtonStyle } from '../widgetCardStyles';
import { pageAccent } from './CardFrame';
import { CardGallery } from './CardGallery';
import { CardGrid } from './CardGrid';
import { WorkspaceCardOverlay } from './WorkspaceCardOverlay';
import {
  CROSS_WORKSPACE_HOP_EVENT,
  consumePendingWorkspaceArrival,
  type CrossWorkspaceCardLink,
  type WorkspaceTabNavigator,
} from './crossWorkspaceHop';
import { addCard, defaultLayout, galleryKeys, placementKey } from './cardLayout';
import type { LayoutSeed } from './cardLayout';
import type { CardPopupFilter } from './cardCapture';
import type { CardLayoutStore } from './cardLayoutStore';
import type { CardModule, CardRegistry } from './cardModule';
import { canOpenCard, cardVisibility, shownCards } from './cardVisibility';
import type { CardViewer } from './cardVisibility';
import { claimWorkspaceFoot, useFootPlacement } from './gridHooks';
import type { CardLayout } from './gridTypes';
import { useCardLayout } from './useCardLayout';
import { usePhilCardCommands } from './usePhilCardCommands';
import { renderPendingGhost } from './PendingWidgetGhost';
import { usePendingWidgetDrafts, withPendingGhosts } from './usePendingWidgetDrafts';
import {
  CardCell,
  WorkspacePageHeader,
  buildGalleryOfferings,
  focusAfter,
  useWorkspaceFocusRestore,
} from './WorkspaceCardChrome';
import {
  isDynamicCustomCardKey,
  loadCustomViewRuntime,
  stripDraftItems,
  useWorkspaceCustomViews,
  type CustomViewPersistTarget,
} from './customViewLoader';
import v8Chrome from './v8Chrome.module.css';
import styles from './cardGrid.module.css';

const isSummaryCard = (card: CardModule['card'], viewer: CardViewer) =>
  cardVisibility(card, viewer) === 'summary';
const TRAY_DND = { useDndContext, useDraggable, useDroppable } as const;

// eslint-disable-next-line no-restricted-syntax -- V8CardTray loads lazily with customViewRuntime only when Arrange opens
const LazyV8CardTray = lazy(() =>
  loadCustomViewRuntime().then((m) => ({ default: m.V8CardTray! })),
);

export interface WorkspaceCardPageProps {
  registry: CardRegistry;
  /** The page's default layout from code: keys, or keys with a size for this page. */
  defaults: readonly LayoutSeed[];
  store: CardLayoutStore;
  /** The organization. The layout is shared by everyone in it. */
  orgKey: string | null | undefined;
  viewer: CardViewer;
  /** What the grid is called aloud, for example "Finances cards". */
  label: string;
  /** The card whose pop-up is open, by the key it is saved under on this page. */
  openCard: string | null;
  onOpenCardChange: (key: string | null) => void;
  /** Set when Phil can be asked from a pop-up. */
  onAskPhil?: (module: CardModule) => void;
  /**
   * Arrange mode. Left out, the page's own Arrange and Done controls hold it. Set, the
   * page that passes it holds it and draws its own control; the bar still offers the
   * gallery while arranging.
   */
  arranging?: boolean;
  /** Told each time the page's own control starts or ends Arrange mode. */
  onArrangingChange?: (arranging: boolean) => void;
  /** Draws the cards not on the page, by key, in place of the page's own gallery sheet. */
  gallery?: (keys: string[]) => ReactNode;
  /** v8 page title. When set, renders the v8 unified header, lit-orb brief, and bottom tray. */
  title?: string;
  /** One-sentence subtitle beneath the v8 page title. */
  subtitle?: string;
  /** Primary page-level action placed in the top-left header corner beside the title bar. */
  topLeftAction?: ReactNode;
  /** Pulsing freshness status pill in the v8 header tools row. */
  freshnessLabel?: string;
  /** Extra controls placed between the freshness pill and Arrange in the v8 header. */
  headerTools?: ReactNode;
  /** One-line Fraunces brief rendered beside the lit 3D orb above the card grid. */
  brief?: ReactNode;
  /** Optional handler invoked when a user submits a Build with Phil prompt from the tray. */
  onBuildWithPhil?: (prompt: string) => void;
  /** Optional dynamic connected-workspace links derived from live page data providers. */
  resolveConnectedLinks?: (module: CardModule) => readonly CrossWorkspaceCardLink[];
  /** Optional explicit override for the canonical card workbench gate. */
  canonicalWorkbench?: boolean;
  /** Optional cross-workspace tab navigator override for standalone preview surfaces. */
  onNavigateWorkspaceTab?: WorkspaceTabNavigator;
  /** Render the page title as a level-2 heading so embedded previews do not duplicate page h1. */
  embeddedPreview?: boolean;
  /** Pass `useWorkspace().expandedStencilV8Enabled` (D-2026-10-06a); else the org key decides. */
  expandedStencil?: boolean;
}

export function WorkspaceCardPage(props: WorkspaceCardPageProps) {
  const { registry, defaults: seeds, store, orgKey, viewer, label } = props;
  const { openCard, onOpenCardChange, onAskPhil, onArrangingChange, gallery } = props;
  const { title, subtitle, topLeftAction, freshnessLabel, headerTools, brief, onBuildWithPhil } =
    props;
  const { page } = registry;
  const isV8Chrome = Boolean(title);
  const rootRef = useRef<HTMLDivElement>(null);
  const addButtonRef = useRef<HTMLButtonElement>(null);
  const [said, setSaid] = useState('');
  const [dynamicOpenKey, setDynamicOpenKey] = useState<string | null>(null);
  const persistRef = useRef<CustomViewPersistTarget | null>(null);
  const custom = useWorkspaceCustomViews({
    enabled: isV8Chrome && !onBuildWithPhil,
    orgKey: orgKey ?? '',
    page,
    viewer,
    persistRef,
    onAnnounce: setSaid,
  });

  const { catalog, modules } = useMemo(
    () => custom.mergeRegistry(registry),
    // eslint-disable-next-line react-hooks/exhaustive-deps -- custom.entries tracks merged registry state
    [registry, custom.entries],
  );
  const defaults = useMemo(() => defaultLayout(seeds, registry.catalog), [seeds, registry.catalog]);
  const scope = useMemo(() => ({ orgKey, page }), [orgKey, page]);
  const {
    status,
    layout: savedLayout,
    notice: layoutNotice,
    change,
  } = useCardLayout({ store, scope, defaults, catalog });
  persistRef.current = { savedLayout, catalog, change };
  const layout = useMemo(
    () => custom.mergeLayout(savedLayout),
    // eslint-disable-next-line react-hooks/exhaustive-deps -- custom.entries tracks merged layout state
    [savedLayout, custom.entries],
  );
  const notice = custom.notice ?? layoutNotice;
  // Phil's undecided widget drafts, as dashed cards where they will land (dark: phil.widget_create).
  const pendingDrafts = usePendingWidgetDrafts({ page, orgKey });
  const grid = useMemo(
    () => withPendingGhosts(catalog, layout, pendingDrafts),
    [catalog, layout, pendingDrafts],
  );
  const [arrangingHere, setArrangingHere] = useState(false);
  const arranging = props.arranging ?? arrangingHere;
  const [galleryOpen, setGalleryOpen] = useState(false);
  const [cameFrom, setCameFrom] = useState<string | null>(null);
  const [openFilter, setOpenFilter] = useState<CardPopupFilter | undefined>(undefined);
  const focusNext = useRef<string | null>(null);

  const activeOpenKey =
    openCard ?? (dynamicOpenKey && modules.has(dynamicOpenKey) ? dynamicOpenKey : null);
  const canOpen = (key: string | null): CardModule | null => {
    const module = key ? modules.get(key) : undefined;
    return module && canOpenCard(module.card, viewer) ? module : null;
  };
  const rawOpen = canOpen(activeOpenKey);
  const open = isV8Chrome && status === 'loading' ? null : rawOpen;
  const from = cameFrom && cameFrom !== activeOpenKey ? canOpen(cameFrom) : null;

  const openFrom = (key: string, via: string | null, filter?: CardPopupFilter) => {
    setOpenFilter(filter);
    setCameFrom(via);
    setDynamicOpenKey(isDynamicCustomCardKey(key) ? key : null);
    onOpenCardChange(key);
  };
  const close = () => {
    setOpenFilter(undefined);
    setCameFrom(null);
    setDynamicOpenKey(null);
    onOpenCardChange(null);
  };
  const setArranging = (next: boolean) => {
    setArrangingHere(next);
    if (!next) setGalleryOpen(false);
    onArrangingChange?.(next);
  };
  const shownKeys = (of: CardLayout) =>
    shownCards(of, catalog, viewer).map((entry) => entry.item.key);
  const changeLayout = (next: CardLayout) => {
    focusNext.current = focusAfter(shownKeys(layout), shownKeys(next));
    change(stripDraftItems(next));
  };
  const add = (key: string) => {
    setGalleryOpen(false);
    changeLayout(addCard(layout, key, catalog));
    setSaid(`${catalog.get(key)?.title ?? 'The card'} is on the page, after the others.`);
  };
  const { offeredEntries, offered } = buildGalleryOfferings({
    hasCustomGallery: Boolean(gallery),
    isV8Chrome,
    arranging,
    galleryOpen,
    layout,
    catalog,
    modules,
    viewer,
  });
  const effectiveBuildWithPhil =
    onBuildWithPhil ??
    (custom.buildEnabled
      ? (draftPrompt: string) => {
          setArranging(false);
          custom.startDraft(draftPrompt);
        }
      : undefined);

  usePhilCardCommands({
    page,
    orgKey,
    arranging,
    canDraft: Boolean(effectiveBuildWithPhil),
    onExitArranging: () => setArranging(false),
    onStartDraft: (promptText) => effectiveBuildWithPhil?.(promptText),
    onOpenCard: (cardKey) => {
      if (canOpen(cardKey)) openFrom(cardKey, null);
    },
    resolveCardTitle: (cardKey) => catalog.get(cardKey)?.title ?? cardKey,
    onAnnounce: setSaid,
  });

  useEffect(() => {
    const applyPendingArrival = () => {
      const arrival = consumePendingWorkspaceArrival(page);
      if (arrival && modules.has(arrival.cardKey)) {
        openFrom(arrival.cardKey, null, arrival.filter);
      }
    };
    applyPendingArrival();
    if (typeof window === 'undefined') return undefined;
    window.addEventListener(CROSS_WORKSPACE_HOP_EVENT, applyPendingArrival);
    return () => window.removeEventListener(CROSS_WORKSPACE_HOP_EVENT, applyPendingArrival);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- consume pending cross-workspace card hop on mount and hop events
  }, [modules, page]);

  const tray = arranging ? (
    <Suspense fallback={null}>
      <LazyV8CardTray
        page={page}
        viewer={viewer}
        cards={offeredEntries}
        anchor={rootRef}
        onAdd={add}
        onReset={() => changeLayout(defaults)}
        onDone={() => setArranging(false)}
        onBuildWithPhil={effectiveBuildWithPhil}
        chrome={v8Chrome}
        popupStyles={styles}
        claimFoot={claimWorkspaceFoot}
        usePlacement={useFootPlacement}
        isSummaryCard={isSummaryCard}
        dnd={TRAY_DND}
        ModalComp={Modal}
      />
    </Suspense>
  ) : null;
  const sheet = (
    <CardGallery
      open={arranging && galleryOpen}
      onClose={() => setGalleryOpen(false)}
      page={page}
      cards={offered}
      onAdd={add}
    />
  );

  useWorkspaceFocusRestore({
    open,
    layout,
    modules,
    rootRef,
    addButtonRef,
    focusNextRef: focusNext,
  });

  const accent = pageAccent(page);
  const door = actionButtonStyle(accent, false);
  const pageClass = isV8Chrome
    ? `${styles.page} ${v8Chrome.scope} ${v8Chrome.v8Page}`
    : styles.page;

  return (
    <div
      ref={rootRef}
      className={pageClass}
      data-page={page}
      data-arranging={arranging || undefined}
      data-v8-arranging={isV8Chrome && arranging ? 'true' : undefined}
    >
      <WorkspacePageHeader
        isV8Chrome={isV8Chrome}
        embeddedPreview={props.embeddedPreview}
        title={title}
        subtitle={subtitle}
        topLeftAction={topLeftAction}
        freshnessLabel={freshnessLabel}
        headerTools={headerTools}
        brief={brief}
        notice={notice}
        status={status}
        arranging={arranging}
        uncontrolledArranging={props.arranging === undefined}
        hasCustomGallery={Boolean(gallery)}
        doorStyle={door}
        addButtonRef={addButtonRef}
        onSetArranging={setArranging}
        onOpenGallery={() => setGalleryOpen(true)}
      />
      <WorkspaceCardOverlay
        module={open}
        from={from}
        initialFilter={openFilter}
        viewer={viewer}
        orgKey={orgKey}
        onClose={close}
        onBack={() => (from && cameFrom ? openFrom(cameFrom, null) : close())}
        onOpen={(key) => (canOpen(key) ? openFrom(key, activeOpenKey) : undefined)}
        onAskPhil={onAskPhil}
        resolveConnectedLinks={props.resolveConnectedLinks}
        canonicalWorkbench={props.canonicalWorkbench}
        onNavigateWorkspaceTab={props.onNavigateWorkspaceTab}
        expandedStencil={props.expandedStencil}
      />
      {!isV8Chrome && status === 'loading' ? (
        <SurfaceState state="loading" shape="rows" lines={3} label={`Loading ${label}`} />
      ) : (
        <CardGrid
          label={label}
          layout={grid.layout}
          catalog={grid.catalog}
          viewer={viewer}
          onLayoutChange={changeLayout}
          arranging={arranging}
          gallery={gallery ? null : isV8Chrome ? tray : sheet}
          empty={
            isV8Chrome ? (
              <div className={v8Chrome.v8Ghost} data-testid="grid-empty">
                <b>Nothing here yet</b>
                <span>Pick cards from the tray below, or ask Phil to build one.</span>
              </div>
            ) : null
          }
          renderCard={(slot) => {
            const ghost = renderPendingGhost(pendingDrafts, slot);
            if (ghost) return ghost;
            const key = placementKey(slot.card, page);
            const module = modules.get(key);
            return module ? (
              <CardCell
                module={module}
                slot={slot}
                viewer={viewer}
                orgKey={orgKey}
                onOpen={(filter) => openFrom(key, null, filter)}
              />
            ) : null;
          }}
        />
      )}
      {gallery && status === 'ready' ? gallery(galleryKeys(layout, catalog)) : null}
      <p className="sr-only" aria-live="polite">
        {said}
      </p>
    </div>
  );
}
