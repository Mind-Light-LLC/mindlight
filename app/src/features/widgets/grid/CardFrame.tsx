/**
 * The frame every card sits in (spec.md, "The card"): an icon tile and the title, which
 * is the handle a card is moved by, then the card's own face. In Arrange mode the whole
 * card is the handle. A card carries the colour of the page it belongs to, wherever it
 * is placed. The five states a card can be in besides ready are drawn here, so no card
 * invents its own and none shows a number it does not have.
 */
import { useId } from 'react';
import type { CSSProperties, MouseEvent, PointerEvent, ReactNode, SyntheticEvent } from 'react';
import type { DraggableAttributes, DraggableSyntheticListeners } from '@dnd-kit/core';
import { ArrowUpRight, Eye, Minus, Pin } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { WorkspaceEmptyState } from '@components/ui/stencils/WorkspaceEmptyState';
import { SurfaceState } from '@components/ui/SurfaceState';
import type { CardEmptyAction } from './emptyDoor';
import { V8Source } from './v8ListParts';
import { StaleNotice } from './stencils/StaleNotice';
import { tint, workspaceAccent } from '@styles/tokens';
import { actionButtonStyle, metaStyle } from '../widgetCardStyles';
import type { ShownCard } from './cardVisibility';
import { TEAM_CHAT_PAGE_ACCENT } from './gridTypes';
import type { CardDefinition, CardPage, CardSize, CardSizeClass } from './gridTypes';
import v8Chrome from './v8Chrome.module.css';
import styles from './cardGrid.module.css';

export type { CardEmptyAction };

/** Data a card still shows that did not refresh on time. */
export interface CardStale {
  /** When the data last refreshed, as it reads after "Last updated": "3 days ago". */
  updated: string;
  refresh?: () => void;
}

/**
 * What a card has to show. `ready` draws the card's own face; with `stale` it draws it
 * under a notice of its age, so every reader that draws a ready face keeps drawing it.
 * `empty` is a confirmed zero and always carries a heading, one sentence, and
 * one door. A failed read is `error`. A source that was never wired is
 * `not-connected`, which must not reuse the empty sentence.
 */
export type CardState =
  | { status: 'loading' }
  | { status: 'error'; retry: () => void }
  | { status: 'not-connected'; source: string; action?: CardEmptyAction | null }
  | {
      status: 'empty';
      title: string;
      message: string;
      action: CardEmptyAction;
      secondaryAction?: CardEmptyAction;
      footnote?: string;
    }
  | { status: 'ready'; stale?: CardStale };

/** How the grid wires a frame: the handle a card is moved by, and the corner it is resized by. */
export interface CardControls {
  /**
   * Arrange mode keeps the corner on show and makes the whole card the handle (spec.md,
   * "The grid"). A card does not open while arranging, so its Open button is not drawn
   * then either, and what is inside its face rests until Done.
   */
  arranging: boolean;
  /** `moving` while the keyboard holds the card, `resizing` while its corner is dragged. */
  busy: 'moving' | 'resizing' | null;
  /** The title's wiring as a handle. Null on the copy that follows the pointer. */
  handle: {
    ref: (node: HTMLElement | null) => void;
    attributes: DraggableAttributes;
    listeners: DraggableSyntheticListeners;
  } | null;
  /**
   * Steps the card to its next preset size. A press on the corner calls it in Arrange
   * mode: the keyboard's way to resize, and the way without a drag. Null on a fixed card.
   */
  onNextSize: (() => void) | null;
  /** Begins a drag on the corner. Null on a fixed card, which has no corner. */
  onCornerDown: ((event: PointerEvent<HTMLElement>) => void) | null;
  /**
   * Takes the card off the page and back to the gallery. Drawn in Arrange mode only.
   * Left out or null, the frame has no remove control.
   */
  onRemove?: (() => void) | null;
}

/**
 * What the grid hands a card to draw itself with. `visibility` is how much of the card
 * this person sees: a summary face is drawn from summary data, never by hiding parts
 * of the full face (access.md).
 */
export interface CardSlot extends Pick<ShownCard, 'card' | 'visibility'> {
  /** The size the card is saved at, which the corner says aloud. */
  savedSize: CardSize;
  /** The size it is drawn at on this grid, and the face that size calls for. */
  size: CardSize;
  sizeClass: CardSizeClass;
  /** The copy that follows the pointer while the card is dragged. It should not animate in. */
  lifted: boolean;
  controls: CardControls;
}

export interface CardFrameProps {
  slot: CardSlot;
  icon: LucideIcon;
  state: CardState;
  /**
   * Set when this person can see the card but not act on it: who can, in the reader's
   * words ("Finance", "Dana Whitfield"). The card then says it is view-only and names them.
   */
  viewOnly?: string;
  /**
   * Opens the card's pop-up. Set, the card gets an Open button after its title, which
   * Enter presses, and a click anywhere on the card that is not a control opens it too.
   * Both are left out in Arrange mode, where the title keeps the Open button's room.
   */
  onOpen?: () => void;
  /** The card's face, drawn when the state is ready. */
  children?: ReactNode;
}

/** Each page's colour. A card keeps its own page's colour on any page it is placed on. */
const PAGE_ACCENT: Record<CardPage, string> = {
  home: workspaceAccent.home,
  finances: workspaceAccent.financials,
  grants: workspaceAccent.grants,
  donors: workspaceAccent.donors,
  programs: workspaceAccent.programs,
  events: workspaceAccent.events,
  campaigns: workspaceAccent.campaigns,
  team: workspaceAccent.team,
  'team-chat': TEAM_CHAT_PAGE_ACCENT,
  // Cases share Campaigns' blue and Auditing shares Grants' purple, the agreed room colours.
  cases: workspaceAccent.campaigns,
  verification: workspaceAccent.verification,
  auditing: workspaceAccent.grants,
};

export function pageAccent(page: CardPage): string {
  return PAGE_ACCENT[page];
}

/**
 * The value of the Open button's `data-opens` and the handle's `data-handle`, so the page
 * can give focus back to the card after a pop-up closes or a card is added or removed.
 */
export function openButtonId(card: Pick<CardDefinition, 'page' | 'key'>): string {
  return `${card.page}.${card.key}`;
}

const CONTROL = 'button, a, input, select, textarea, [role="button"]';
/** A press on one of these is for the control, never the start of a move. */
const NO_GRAB = 'button, a, input, select, textarea';

type Listeners = NonNullable<DraggableSyntheticListeners>;

/**
 * Splits the handle's listeners for Arrange mode, where the whole card is the handle.
 * The pointer and touch ones go on the card, each wrapped so a press on a control stays
 * the control's. The keyboard one stays on the title, where focus sits.
 */
function splitForGrab(listeners: Listeners): { card: Listeners; title: Listeners } {
  const card: Listeners = {};
  const title: Listeners = {};
  for (const [name, begin] of Object.entries(listeners)) {
    if (name === 'onKeyDown') title[name] = begin;
    else
      card[name] = (event: SyntheticEvent) => {
        if (!(event.target as Element).closest(NO_GRAB)) begin(event);
      };
  }
  return { card, title };
}

export function CardFrame(props: CardFrameProps) {
  const { slot, icon: Icon, state, viewOnly, children } = props;
  const { card, controls, savedSize } = slot;
  const onOpen = controls.arranging ? undefined : props.onOpen;
  const titleId = useId();
  const accent = PAGE_ACCENT[card.page];
  const door = actionButtonStyle(accent, false);
  const size = `${savedSize.colSpan} by ${savedSize.rowSpan}`;
  const listeners = controls.handle?.listeners;
  const grab = controls.arranging && !slot.lifted && listeners ? splitForGrab(listeners) : null;
  const frameVars = { '--card-tint': tint(accent, 0.16), '--card-cols': slot.size.colSpan };
  // A click on the card itself opens it. Focus goes to the Open button first, so the
  // pop-up gives focus back to the card when it closes.
  const clickCard = (event: MouseEvent<HTMLElement>) => {
    if (!onOpen || slot.lifted || (event.target as Element).closest(CONTROL)) return;
    event.currentTarget.querySelector<HTMLElement>('[data-opens]')?.focus();
    onOpen();
  };
  return (
    <article
      className={styles.card}
      aria-labelledby={titleId}
      data-page={card.page}
      data-size={slot.sizeClass}
      data-state={state.status === 'ready' && state.stale ? 'stale' : state.status}
      data-busy={controls.busy ?? undefined}
      data-arranging={controls.arranging || undefined}
      data-opens={onOpen ? '' : undefined}
      onClick={onOpen ? clickCard : undefined}
      style={frameVars as CSSProperties}
      {...grab?.card}
    >
      <div
        className={`${styles.cardInner} ${v8Chrome.scope}`}
        data-page={card.page}
        data-cw={card.page}
      >
        <header className={styles.header}>
          <h2 id={titleId} className={styles.title}>
            <span
              ref={controls.handle?.ref}
              className={styles.handle}
              data-handle={controls.handle ? openButtonId(card) : undefined}
              {...controls.handle?.attributes}
              {...(grab ? grab.title : listeners)}
            >
              <span className={styles.tile} aria-hidden="true">
                <Icon size={15} />
              </span>
              <span className={styles.name}>{card.title}</span>
            </span>
          </h2>
          {card.fixed && controls.arranging ? (
            <span className={styles.pin} aria-hidden="true" title="Fixed size">
              <Pin size={14} />
            </span>
          ) : null}
          {onOpen ? (
            <button
              type="button"
              className={styles.openButton}
              onClick={onOpen}
              aria-label={`Open ${card.title}`}
              data-opens={openButtonId(card)}
            >
              <ArrowUpRight size={15} aria-hidden="true" />
            </button>
          ) : null}
          {controls.arranging && controls.onRemove ? (
            <button
              type="button"
              className={styles.removeButton}
              onClick={controls.onRemove}
              aria-label={`Remove ${card.title} from this page`}
            >
              <Minus size={14} aria-hidden="true" />
            </button>
          ) : null}
        </header>
        <div className={styles.body}>
          {state.status === 'loading' ? (
            <SurfaceState state="loading" lines={2} label={`Loading ${card.title}`} />
          ) : state.status === 'error' ? (
            <div role="alert" className={styles.notice}>
              <p>{card.title} could not load. Nothing was changed.</p>
              <button type="button" style={door} onClick={state.retry}>
                Try again
              </button>
            </div>
          ) : state.status === 'not-connected' ? (
            <WorkspaceEmptyState
              size="card"
              state="not-connected"
              title="Not connected"
              description={slot.size.rowSpan === 1 && slot.size.colSpan === 1 ? '' : undefined}
              unconnectedSource={state.source}
              icon={Icon}
              accent={accent}
              connect={null}
              style={{ flex: 1, minHeight: 0, overflow: 'hidden', paddingRight: '1.15rem' }}
            />
          ) : state.status === 'empty' ? (
            <>
              <WorkspaceEmptyState
                size="card"
                title={state.title}
                description={state.message}
                icon={Icon}
                accent={accent}
                style={{ flex: 1, minHeight: 0 }}
              />
              {state.footnote ? <V8Source>{state.footnote}</V8Source> : null}
            </>
          ) : (
            <>
              {state.stale ? <StaleNotice stale={state.stale} title={card.title} /> : null}
              {children}
            </>
          )}
        </div>
        {viewOnly ? (
          <p className={styles.viewOnly} style={metaStyle}>
            <Eye size={13} aria-hidden="true" />
            View only. {viewOnly} can act on this.
          </p>
        ) : null}
      </div>
      {controls.onCornerDown ? (
        <button
          type="button"
          className={styles.corner}
          aria-label={`Change the size of ${card.title}, now ${size}`}
          title="Drag to resize"
          // Arrange mode is where the keyboard resizes: the corner takes focus there and
          // a press steps the card to its next size. Outside it the corner is the
          // mouse's alone, dragged, so a stray click never resizes a page the whole
          // organization shares, and it is no tab stop on the way through the cards.
          tabIndex={controls.arranging ? 0 : -1}
          onPointerDown={controls.onCornerDown}
          onClick={controls.arranging ? (controls.onNextSize ?? undefined) : undefined}
        />
      ) : null}
    </article>
  );
}
