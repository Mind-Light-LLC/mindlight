/**
 * v8 bottom Arrange tray and Build with Phil dialog (ported from mockup/src/grid/tray.tsx).
 * Slides up while Arrange is active on a titled v8 card page: offers "Build with Phil"
 * first, then each card not currently on the page rendered with its 1x1 face preview.
 * Cards go both ways: a tile is dragged onto the page (or clicked, which adds it after the
 * others), and a card dragged from the page and dropped on the tray leaves the page. The
 * tray is drawn inside the grid's drag context (`CardGrid`'s `gallery`), centres itself
 * on the page it belongs to, and holds the foot of the workspace while it is up, so the
 * Phil bar steps down from under it.
 */
import { useEffect, useId, useState } from 'react';
import type { CSSProperties, RefObject } from 'react';
import type {
  useDndContext as UseDndContextFn,
  useDraggable as UseDraggableFn,
  useDroppable as UseDroppableFn,
} from '@dnd-kit/core';
import { Plus, RotateCcw, Sparkles, X } from 'lucide-react';
import type { Modal as ModalComponent } from '@components/ui/Modal';
import type { WidgetViewMark } from '@lib/widgetDescriptorV1';
import type { CardSlot } from './CardFrame';
import type { CardModule } from './cardModule';
import type { CardViewer } from './cardVisibility';
import type { CardDefinition, CardPage, CardSize } from './gridTypes';
import { CardFace } from './stencils/StencilFace';

const PREVIEW_CONTROLS = {
  arranging: false,
  busy: null,
  handle: null,
  onNextSize: null,
  onCornerDown: null,
} as const;

const ONE_BY_ONE: CardSize = { colSpan: 1, rowSpan: 1 };
const TRAY_DROP = 'tray:drop';
const GALLERY_PFX = 'gallery:';
const dragId = (key: string) => `${GALLERY_PFX}${key}`;
const dragKeyOf = (id: string | number): string | null => {
  const s = String(id);
  return s.startsWith(GALLERY_PFX) ? s.slice(GALLERY_PFX.length) : null;
};
const noopPlacement = (_anchor: RefObject<HTMLElement>): CSSProperties | undefined => undefined;

export interface V8TrayDndHooks {
  readonly useDndContext: typeof UseDndContextFn;
  readonly useDraggable: typeof UseDraggableFn;
  readonly useDroppable: typeof UseDroppableFn;
}

const FALLBACK_DND: V8TrayDndHooks = {
  useDndContext: (() => ({ active: null })) as unknown as typeof UseDndContextFn,
  useDraggable: (() => ({
    setNodeRef: () => {},
    listeners: undefined,
    isDragging: false,
  })) as unknown as typeof UseDraggableFn,
  useDroppable: (() => ({
    setNodeRef: () => {},
    isOver: false,
  })) as unknown as typeof UseDroppableFn,
};

export interface V8TrayCardEntry {
  key: string;
  module: CardModule;
}

export interface V8CardTrayProps {
  page: CardPage;
  viewer: CardViewer;
  cards: readonly V8TrayCardEntry[];
  /** The card page the tray belongs to. The tray centres itself on it, not on the window. */
  anchor: RefObject<HTMLElement>;
  onAdd: (key: string) => void;
  onReset: () => void;
  onDone: () => void;
  onBuildWithPhil?: (prompt: string) => void;
  chrome?: Readonly<Record<string, string>>;
  popupStyles?: Readonly<Record<string, string>>;
  claimFoot?: () => () => void;
  usePlacement?: (anchor: RefObject<HTMLElement>) => CSSProperties | undefined;
  isSummaryCard?: (card: CardDefinition, viewer: CardViewer) => boolean;
  dnd?: V8TrayDndHooks;
  ModalComp?: typeof ModalComponent;
}

const HOW_TO =
  'Drag a card onto the page, or click it. Drag one back here to take it off. Pull a corner to resize. A pin means one size.';
const DROP_HERE = 'Drop it here to take it off this page.';

type BuildStyleChoice = '' | 'task' | WidgetViewMark;

interface BuildStyleOption {
  readonly key: BuildStyleChoice;
  readonly label: string;
  readonly promptSuffix: string;
}

const STYLE_OPTIONS: readonly BuildStyleOption[] = [
  { key: '', label: 'Let Phil decide', promptSuffix: '' },
  { key: 'task', label: 'Task button', promptSuffix: 'as an automated task button' },
  { key: 'bars', label: 'Bars', promptSuffix: 'as a bar chart' },
  { key: 'area', label: 'Area', promptSuffix: 'as an area chart' },
  { key: 'rings', label: 'Donut', promptSuffix: 'as a donut chart' },
  { key: 'sankey', label: 'Sankey', promptSuffix: 'as a sankey flow chart' },
  { key: 'funnel', label: 'Funnel', promptSuffix: 'as a funnel chart' },
  { key: 'gantt', label: 'Gantt', promptSuffix: 'as a gantt chart' },
  { key: 'battery', label: 'Runway', promptSuffix: 'as a battery gauge' },
  { key: 'meters', label: 'Meters', promptSuffix: 'as progress meters' },
  { key: 'table', label: 'Table', promptSuffix: 'as a table' },
];

function TrayTile({
  entry,
  viewer,
  onAdd,
  chrome,
  isSummaryCard,
  useDraggable,
}: {
  entry: V8TrayCardEntry;
  viewer: CardViewer;
  onAdd: (key: string) => void;
  chrome: Readonly<Record<string, string>>;
  isSummaryCard?: (card: CardDefinition, viewer: CardViewer) => boolean;
  useDraggable: V8TrayDndHooks['useDraggable'];
}) {
  const { key, module } = entry;
  const { card, icon: Icon } = module;
  const state = module.useCardState();
  const { setNodeRef, listeners, isDragging } = useDraggable({ id: dragId(key) });
  // The pointer drags the tile; the keyboard adds the card, so the tile stays a plain
  // button and dnd kit's own key handling is left off it.
  const { onKeyDown: _keys, ...pointer } = listeners ?? {};
  const slot: CardSlot = {
    card,
    visibility: isSummaryCard?.(card, viewer) ? 'summary' : 'full',
    savedSize: ONE_BY_ONE,
    size: ONE_BY_ONE,
    sizeClass: '1x1',
    lifted: true,
    controls: PREVIEW_CONTROLS,
  };
  return (
    <button
      ref={setNodeRef}
      type="button"
      className={chrome.v8TrayTile}
      aria-label={`Add ${card.title}`}
      data-cw={card.page}
      data-dragging={isDragging || undefined}
      data-testid={`grid-tray-${key}`}
      onClick={() => onAdd(key)}
      {...pointer}
    >
      <div className={chrome.v8TrayTileHead}>
        <span className={chrome.v8TrayTileIcon} aria-hidden="true">
          <Icon size={14} />
        </span>
        <span className={chrome.v8TrayTileTitle}>{card.title}</span>
        <Plus size={14} className={chrome.v8TrayTilePlus} aria-hidden="true" />
      </div>
      <div className={chrome.v8TrayTileBody}>
        {state.status === 'ready' ? (
          <CardFace module={module} slot={slot} />
        ) : (
          <p className={chrome.v8TraySub}>
            {module.popup.sentence ?? `Add ${card.title} to this page.`}
          </p>
        )}
      </div>
    </button>
  );
}

export function V8CardTray(props: V8CardTrayProps) {
  const {
    page,
    viewer,
    cards,
    anchor,
    onAdd,
    onReset,
    onDone,
    onBuildWithPhil,
    claimFoot,
    usePlacement = noopPlacement,
    isSummaryCard,
    ModalComp: Modal,
  } = props;
  const chrome = props.chrome ?? {};
  const popupStyles = props.popupStyles ?? {};
  const { useDndContext, useDraggable, useDroppable } = props.dnd ?? FALLBACK_DND;
  const [buildOpen, setBuildOpen] = useState(false);
  const [prompt, setPrompt] = useState('');
  const [styleChoice, setStyleChoice] = useState<BuildStyleChoice>('');
  const fieldId = useId();
  const helpId = useId();
  const place = usePlacement(anchor);
  const { setNodeRef, isOver } = useDroppable({ id: TRAY_DROP });
  const { active } = useDndContext();
  // A card from the page is in the air, so the tray is where it can leave the page.
  const leaving = active !== null && dragKeyOf(active.id) === null;
  const drop = leaving ? (isOver ? 'over' : 'ready') : undefined;

  // The tray has the foot of the workspace while it is up, so the Phil bar steps down.
  useEffect(() => claimFoot?.(), [claimFoot]);

  const closeBuild = () => {
    setBuildOpen(false);
    setStyleChoice('');
  };

  const submitBuild = () => {
    const trimmed = prompt.trim();
    if (!trimmed || !onBuildWithPhil) return;
    const selected = STYLE_OPTIONS.find((opt) => opt.key === styleChoice);
    const alreadyMentioned =
      styleChoice === 'task'
        ? /\btask\s+button\b|\bautomated\s+task\b/i.test(trimmed)
        : Boolean(styleChoice) && trimmed.toLowerCase().includes(styleChoice);
    const finalPrompt =
      selected && selected.promptSuffix && !alreadyMentioned
        ? `${trimmed} ${selected.promptSuffix}`
        : trimmed;
    setBuildOpen(false);
    setPrompt('');
    setStyleChoice('');
    onBuildWithPhil(finalPrompt);
  };

  const dialogTitle = (
    <span className={popupStyles.popupTitle}>
      <span>Build with Phil</span>
    </span>
  );
  const closeBtn = (
    <button
      type="button"
      className={popupStyles.popupControl}
      aria-label="Close"
      onClick={closeBuild}
    >
      <X size={18} aria-hidden="true" />
    </button>
  );
  const dialogFields = (
    <form
      className={chrome.v8BuildForm}
      onSubmit={(event) => {
        event.preventDefault();
        submitBuild();
      }}
    >
      <label htmlFor={fieldId}>What should this card do?</label>
      <p id={helpId} className={chrome.v8BuildHelp}>
        Describe the metric or records to show, or pick a card style below.
      </p>
      <textarea
        id={fieldId}
        aria-describedby={helpId}
        className={chrome.v8BuildInput}
        placeholder="For example, track what is on the pantry shelf"
        value={prompt}
        onChange={(event) => setPrompt(event.target.value)}
      />
      <fieldset className={chrome.v8StyleFieldset}>
        <legend>Card style</legend>
        <div className={chrome.v8StylePills}>
          {STYLE_OPTIONS.map((opt) => (
            <button
              key={opt.key || 'auto'}
              type="button"
              className={chrome.v8StylePill}
              aria-pressed={styleChoice === opt.key}
              data-testid={`grid-style-${opt.key || 'auto'}`}
              onClick={() => setStyleChoice(opt.key)}
            >
              {opt.label}
            </button>
          ))}
        </div>
      </fieldset>
      <div className={chrome.v8BuildFoot}>
        <span>Phil drafts it from your records. You choose where it goes.</span>
        <button
          type="submit"
          className={`${chrome.v8Btn} ${chrome.v8BtnSm} ${chrome.v8BtnPri}`}
          data-testid="grid-build-draft"
          disabled={!prompt.trim()}
        >
          <Sparkles size={14} aria-hidden="true" />
          Draft card
        </button>
      </div>
    </form>
  );

  return (
    <>
      <aside
        ref={setNodeRef}
        className={`${chrome.scope} ${chrome.v8Tray}`}
        style={place}
        data-page={page}
        data-drop={drop}
        aria-label="Card gallery"
        data-testid="grid-tray"
      >
        <div className={chrome.v8TrayHead}>
          <b>Add a card</b>
          <span>{leaving ? DROP_HERE : HOW_TO}</span>
          <button type="button" className={`${chrome.v8Btn} ${chrome.v8BtnSm}`} onClick={onReset}>
            <RotateCcw size={14} aria-hidden="true" />
            Reset
          </button>
          <button
            type="button"
            className={`${chrome.v8Btn} ${chrome.v8BtnSm} ${chrome.v8BtnPri}`}
            data-testid="grid-done"
            onClick={onDone}
          >
            Done
          </button>
        </div>
        <div className={chrome.v8TrayTiles}>
          {onBuildWithPhil ? (
            <button
              type="button"
              className={`${chrome.v8TrayTile} ${chrome.v8BuildTile}`}
              data-cw="home"
              aria-label="Build with Phil"
              data-testid="grid-build"
              onClick={() => setBuildOpen(true)}
            >
              <div className={chrome.v8TrayTileHead}>
                <span className={chrome.v8TrayTileTitle}>Build with Phil</span>
                <Sparkles size={14} className={chrome.v8TrayTilePlus} aria-hidden="true" />
              </div>
              <p>Describe a card. Phil drafts it from your records.</p>
              <span className={chrome.v8BuildGo}>
                <Plus size={13} aria-hidden="true" />
                New card
              </span>
            </button>
          ) : null}
          {cards.map((entry) => (
            <TrayTile
              key={entry.key}
              entry={entry}
              viewer={viewer}
              onAdd={onAdd}
              chrome={chrome}
              isSummaryCard={isSummaryCard}
              useDraggable={useDraggable}
            />
          ))}
        </div>
      </aside>
      {onBuildWithPhil && Modal ? (
        <Modal isOpen={buildOpen} onClose={closeBuild} size="md">
          <div
            className={`${popupStyles.popup} ${chrome.scope} ${chrome.v8BuildDialog}`}
            data-scene-native="true"
            data-page="home"
            data-cw="home"
          >
            <Modal.Header title={dialogTitle}>{closeBtn}</Modal.Header>
            {dialogFields}
          </div>
        </Modal>
      ) : null}
    </>
  );
}
