/**
 * The in-place expanded surface (expanded_stencil_migration_plan.md, 1.A). On the page it
 * opens over a dimmed veil on the grid, under the header and brief, with the left rail
 * and Phil's bar still in view; inside a legacy pop-up it draws embedded. It calls the
 * stencil's model hook, draws the header, lens bar and one of seven bodies, and routes
 * every chip, row and button through the hook's typed callbacks.
 */
import { useEffect, useRef, useSyncExternalStore } from 'react';
import type { LucideIcon } from 'lucide-react';
import { Eye, Sparkles, X } from 'lucide-react';
import type { CardPage } from '../../gridTypes';
import v8Chrome from '../../v8Chrome.module.css';
import {
  ExpandedActionButton,
  ExpandedChipRow,
  ExpandedReadOnlyContext,
  type ExpandedAct,
} from './expandedParts';
import { ExpandedGraphExplorer } from './ExpandedGraphExplorer';
import { CalendarMatrixBody, KanbanBoardBody } from './expandedBoards';
import { CreatorStudioBody, MediaGalleryBody } from './expandedGalleries';
import { ActionQueueBody, DossierSplitBody } from './expandedLists';
import type {
  ExpandedCardStencil,
  ExpandedModelBase,
  ExpandedStencilContext,
  ExpandedStencilShape,
  ExpandedStencilView,
} from './expandedTypes';
import styles from './expandedSurface.module.css';

export type ExpandedMotionMode = 'auto' | 'settled';

export interface ExpandedStencilSurfaceProps {
  readonly stencil: ExpandedCardStencil;
  readonly context: ExpandedStencilContext;
  readonly title: string;
  readonly icon: LucideIcon;
  readonly page: CardPage;
  /** `overlay` opens over the grid behind a veil; `embedded` draws inside a pop-up. */
  readonly placement?: 'overlay' | 'embedded';
  /** `settled` snaps every chart to its final frame (snapshots, reduced motion). */
  readonly motion?: ExpandedMotionMode;
  /** Optional page-level Ask Phil handler; renders an Ask Phil header button when set. */
  readonly onAskPhil?: () => void;
}

const SHAPE_CLASS: Record<ExpandedStencilShape, string | undefined> = {
  compact: styles.shapeCompact,
  ledger: styles.shapeLedger,
  wide: styles.shapeWide,
};

const REDUCE_QUERY = '(prefers-reduced-motion: reduce)';

function subscribeReduce(change: () => void): () => void {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return () => {};
  const query = window.matchMedia(REDUCE_QUERY);
  query.addEventListener?.('change', change);
  return () => query.removeEventListener?.('change', change);
}

function readReduce(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return false;
  return window.matchMedia(REDUCE_QUERY).matches;
}

/** Whether this person asked the system for less motion. */
export function usePrefersReducedMotion(): boolean {
  return useSyncExternalStore(subscribeReduce, readReduce, () => false);
}

function ExpandedBody({
  view,
  act,
  lensKey,
}: {
  view: ExpandedStencilView;
  act: ExpandedAct;
  lensKey: string;
}) {
  const select = view.model.handlers?.onSelectItem;
  const chip = view.model.handlers?.onSelectChip;
  switch (view.kind) {
    case 'graph-explorer':
      return <ExpandedGraphExplorer key={lensKey} model={view.model} />;
    case 'creator-studio':
      return <CreatorStudioBody model={view.model} act={act} onSelectChip={chip} />;
    case 'calendar-matrix':
      return <CalendarMatrixBody model={view.model} onSelectItem={select} />;
    case 'kanban-board':
      return <KanbanBoardBody model={view.model} onSelectItem={select} />;
    case 'media-gallery':
      return <MediaGalleryBody model={view.model} act={act} />;
    case 'dossier-split':
      return <DossierSplitBody model={view.model} act={act} onSelectItem={select} />;
    case 'action-queue':
      return <ActionQueueBody model={view.model} act={act} />;
    default:
      return null;
  }
}

function isEmpty(view: ExpandedStencilView): boolean {
  switch (view.kind) {
    case 'graph-explorer':
      return view.model.graph === null && view.model.metrics.length === 0;
    case 'creator-studio':
      return view.model.fields.length === 0;
    case 'calendar-matrix':
      return view.model.columns.every((c) => c.events.length === 0);
    case 'kanban-board':
      return view.model.lanes.every((l) => l.cards.length === 0);
    case 'media-gallery':
      return view.model.items.length === 0;
    case 'dossier-split':
      return view.model.items.length === 0;
    case 'action-queue':
      return view.model.rows.length === 0;
    default:
      return true;
  }
}

function BodyOrState({ view, act }: { view: ExpandedStencilView; act: ExpandedAct }) {
  const model: ExpandedModelBase = view.model;
  if (model.loading) {
    return (
      <div aria-busy="true" aria-label="Loading">
        <div className={styles.loadingBar} />
        <div className={styles.loadingBar} />
      </div>
    );
  }
  if (model.error) {
    return (
      <p className={`${styles.stateLine} ${styles.stateError}`} role="alert">
        {model.error}
      </p>
    );
  }
  if (isEmpty(view)) return <p className={styles.stateLine}>{model.zeroLine}</p>;
  return <ExpandedBody view={view} act={act} lensKey={model.lens?.activeId ?? 'all'} />;
}

export function ExpandedStencilSurface(props: ExpandedStencilSurfaceProps) {
  const { stencil, context, title, icon: Icon, page, placement = 'overlay' } = props;
  // The kind and its hook come from one module, so the model always matches the kind.
  const view = { kind: stencil.kind, model: stencil.useModel(context) } as ExpandedStencilView;
  const model: ExpandedModelBase = view.model;
  const reduced = usePrefersReducedMotion();
  const settled = props.motion === 'settled' || reduced;
  const cardRef = useRef<HTMLElement>(null);
  const { collapse, readOnlyActor } = context;
  const readOnly = Boolean(readOnlyActor);

  useEffect(() => {
    cardRef.current?.focus({ preventScroll: true });
  }, []);
  useEffect(() => {
    if (typeof window === 'undefined') return undefined;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') collapse();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [collapse]);

  const act: ExpandedAct = async (event) => {
    await model.handlers?.onAction?.(event);
  };
  const chip = model.handlers?.onSelectChip;
  const card = (
    <section
      ref={cardRef}
      tabIndex={-1}
      className={styles.card}
      aria-label={`${title}, expanded`}
      data-testid="expanded-stencil-card"
    >
      <header className={styles.topBar}>
        <div className={styles.titleCluster}>
          <span className={styles.iconTile} aria-hidden="true">
            <Icon size={16} />
          </span>
          <h2 className={styles.title}>{title}</h2>
          {model.headline ? (
            <span className={styles.headline} data-stencil-bubble="">
              <span className={styles.headlineValue}>{model.headline}</span>
              {model.headlineDelta ? (
                <span className={styles.headlineDelta}>{model.headlineDelta}</span>
              ) : null}
            </span>
          ) : null}
          {model.statusPill ? (
            <span className={styles.statusPill} data-stencil-bubble="">
              {model.statusPill}
            </span>
          ) : null}
        </div>
        <div className={styles.headerControls}>
          {props.onAskPhil && placement !== 'embedded' ? (
            <button
              type="button"
              className={`${v8Chrome.v8Btn} ${v8Chrome.v8BtnSm}`}
              onClick={props.onAskPhil}
            >
              <Sparkles size={14} aria-hidden="true" />
              <span>Ask Phil about this</span>
            </button>
          ) : null}
          {(readOnly ? [] : (model.headerActions ?? [])).map((action) => (
            <ExpandedActionButton key={action.id} action={action} onAction={act} />
          ))}
          <button
            type="button"
            className={styles.closeBtn}
            aria-label={`Collapse ${title}`}
            onClick={collapse}
          >
            <X size={15} aria-hidden="true" />
          </button>
        </div>
      </header>
      {readOnly && placement !== 'embedded' ? (
        <div className={styles.readOnlyNote} role="status" data-testid="expanded-readonly-note">
          <Eye size={14} aria-hidden="true" />
          <span>Audit read-only view. {readOnlyActor} can act on this card.</span>
        </div>
      ) : null}
      {model.lens || model.views ? (
        <div className={styles.lensBar}>
          {model.lens ? (
            <ExpandedChipRow groupId="lens" group={model.lens} label="Lens" onSelect={chip} />
          ) : (
            <span />
          )}
          {model.views ? (
            <ExpandedChipRow groupId="view" group={model.views} label="View" onSelect={chip} />
          ) : null}
        </div>
      ) : null}
      <ExpandedReadOnlyContext.Provider value={readOnly}>
        <BodyOrState view={view} act={act} />
      </ExpandedReadOnlyContext.Provider>
    </section>
  );

  const scopeProps = {
    'data-page': page,
    'data-cw': page,
    'data-motion': settled ? 'settled' : 'auto',
    'data-expanded-kind': stencil.kind,
  } as const;
  if (placement === 'embedded') {
    return (
      <div className={`${v8Chrome.scope} ${styles.embedded}`} {...scopeProps}>
        {card}
      </div>
    );
  }
  return (
    <div className={styles.layer} data-testid="expanded-stencil-layer">
      <div className={styles.gridDimVeil} aria-hidden="true" onClick={collapse} />
      <div
        className={`${v8Chrome.scope} ${styles.shape} ${SHAPE_CLASS[stencil.shape ?? 'ledger']}`}
        {...scopeProps}
      >
        {card}
      </div>
    </div>
  );
}
