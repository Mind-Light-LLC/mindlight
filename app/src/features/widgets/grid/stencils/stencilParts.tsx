/**
 * The pieces every stencil is built from: the face's layout, a row that opens one item,
 * a status chip, the headline number, the lines a face says and the card's one button.
 * A row is a button only where the card can open. While arranging, in the tray and in a
 * pop-up's picture it is drawn still, so the card can be held anywhere and no button sits
 * inside the tray's own button.
 */
import { Children } from 'react';
import type { CSSProperties, ReactNode } from 'react';
import { ChevronRight } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { v8Faces, v8Initials } from '../v8Parts';
import { hasFoot, isSide, isTight } from './stencilLayout';
import type {
  FeedActor,
  FeedSplitSegment,
  StencilAction,
  StencilKind,
  StencilNumber,
  StencilOpen,
  StencilStatus,
  StencilTarget,
  StencilView,
} from './stencilTypes';
import styles from './stencils.module.css';

/** What a summary face says under its totals. */
export const SUMMARY_LINE = 'Totals only.';

export interface StencilShellProps {
  readonly kind: StencilKind;
  readonly view: StencilView;
  /** The headline and its line. A face that is all rows, or all one well, has none. */
  readonly head?: ReactNode;
  readonly body?: ReactNode;
  /** The one button. Drawn only when the card is two or more rows tall. */
  readonly foot?: ReactNode;
  /** Keep the head over the body on a wide card too. */
  readonly stack?: boolean;
}

/**
 * The face's layout: head, body, and the one button at the bottom. On a tight face (stale,
 * one row tall) a face with a head draws the head alone, and its CSS drops the longer lines.
 */
export function StencilShell({ kind, view, head, body, foot, stack }: StencilShellProps) {
  const tight = isTight(view);
  const shown = tight && head ? null : body;
  const side = !stack && isSide(view) && Boolean(head) && Boolean(shown);
  return (
    <div
      className={styles.face}
      data-stencil={kind}
      data-size={view.sizeClass}
      data-visibility={view.visibility}
      data-layout={side ? 'side' : 'stack'}
      data-tight={tight ? 'true' : undefined}
    >
      {head ? <div className={styles.head}>{head}</div> : null}
      {shown ? <div className={styles.body}>{shown}</div> : null}
      {foot && hasFoot(view) ? <div className={styles.foot}>{foot}</div> : null}
    </div>
  );
}

/** A status chip. Its words carry the status; the tone repeats it. */
export function StencilChip({ status }: { readonly status: StencilStatus }) {
  return (
    <span className={styles.chip} data-tone={status.tone}>
      {status.label}
    </span>
  );
}

/** The headline number in today's V8 number style, larger on a large card. */
export function StencilFigure(props: { readonly value: StencilNumber; readonly large?: boolean }) {
  const { value, large } = props;
  return (
    <div className={large ? v8Faces.nx : v8Faces.n} data-zero={value.zero ? 'true' : undefined}>
      <span className={styles.num}>{value.display}</span>
      {value.unit ? <span className={v8Faces.u}>{value.unit}</span> : null}
    </div>
  );
}

/** The headline number with its one status chip. */
export function StencilHeadline(props: {
  readonly value: StencilNumber;
  readonly status?: StencilStatus;
  readonly large?: boolean;
}) {
  return (
    <div className={styles.headline}>
      <StencilFigure value={props.value} large={props.large} />
      {props.status ? <StencilChip status={props.status} /> : null}
    </div>
  );
}

export function StencilLine({ children }: { readonly children: ReactNode }) {
  return <p className={styles.line}>{children}</p>;
}

/** A confirmed zero, said in words. */
export function StencilZero({ children }: { readonly children: ReactNode }) {
  return (
    <p className={styles.zero} data-zero="true">
      {children}
    </p>
  );
}

export function StencilTile({ icon: Icon }: { readonly icon: LucideIcon }) {
  return (
    <span className={styles.tile}>
      <Icon size={16} />
    </span>
  );
}

export function StencilAvatar(props: {
  readonly name: string;
  readonly kind?: 'person' | 'organization';
}) {
  return (
    <span className={styles.avatar} data-kind={props.kind ?? 'person'}>
      {v8Initials(props.name)}
    </span>
  );
}

/** Circular person/volunteer photo (or initials) ringed in the entry's discipline color. */
export function StencilFeedAvatar(props: {
  readonly actor: FeedActor;
  readonly disciplineColor?: string;
}) {
  const { actor, disciplineColor } = props;
  const accentStyle = disciplineColor
    ? ({ '--actor-accent': disciplineColor } as CSSProperties)
    : undefined;
  return (
    <span className={styles.feedActorWrap} style={accentStyle}>
      <span className={styles.feedAvatar}>
        {actor.avatarUrl ? (
          <img src={actor.avatarUrl} alt="" className={styles.stackImg} />
        ) : (
          v8Initials(actor.name)
        )}
      </span>
      {disciplineColor ? <span className={styles.disciplineDot} /> : null}
    </span>
  );
}

/** Maximum overlapping portraits shown in a feed brief stack; remaining actors show as +N. */
const BRIEF_AVATAR_STACK_CAP = 4;

/** Concise Phil summary sentence, overlapping actor portrait stack, and discipline split bar. */
export function StencilFeedBrief(props: {
  readonly brief?: string;
  readonly split?: readonly FeedSplitSegment[];
  readonly actors?: readonly { readonly actor: FeedActor; readonly color?: string }[];
}) {
  const { brief, split, actors } = props;
  if (!brief && (!split || split.length === 0)) return null;
  const hiddenActors =
    actors && actors.length > BRIEF_AVATAR_STACK_CAP ? actors.length - BRIEF_AVATAR_STACK_CAP : 0;
  return (
    <div className={styles.feedBriefBlock} data-testid="feed-brief-block">
      {brief ? (
        <div className={styles.feedBriefTop}>
          <div className={styles.feedBriefRow}>
            <span className={styles.philOrbDot} aria-hidden="true" />
            <p className={styles.feedBriefText}>{brief}</p>
          </div>
          {actors && actors.length > 0 ? (
            <span className={styles.avatarStack} aria-hidden="true">
              {actors.slice(0, BRIEF_AVATAR_STACK_CAP).map((item, idx) => (
                <span
                  key={`${item.actor.name}-${idx}`}
                  className={styles.stackItem}
                  style={
                    item.color ? ({ '--actor-accent': item.color } as CSSProperties) : undefined
                  }
                >
                  {item.actor.avatarUrl ? (
                    <img src={item.actor.avatarUrl} alt="" className={styles.stackImg} />
                  ) : (
                    v8Initials(item.actor.name)
                  )}
                </span>
              ))}
              {hiddenActors > 0 ? (
                <span className={styles.stackItem}>{`+${hiddenActors}`}</span>
              ) : null}
            </span>
          ) : null}
        </div>
      ) : null}
      {split && split.length > 0 ? (
        <div
          className={styles.splitBar}
          data-testid="feed-discipline-split"
          role="img"
          aria-label={`Activity by discipline: ${split.map((s) => `${s.count} ${s.label}`).join(', ')}`}
        >
          {split.map((seg) => (
            <span
              key={seg.key}
              className={styles.splitSegment}
              style={
                {
                  flexGrow: Math.max(1, seg.count),
                  '--seg-color': seg.color,
                } as CSSProperties
              }
            />
          ))}
        </div>
      ) : null}
    </div>
  );
}

export function StencilTime({ at, children }: { readonly at: string; readonly children: string }) {
  return (
    <time className={styles.time} dateTime={at}>
      {children}
    </time>
  );
}

export interface StencilRowProps {
  readonly title: string;
  readonly detail?: string;
  /** The row's leading mark: a tile, an avatar or a state icon. Hidden from readers. */
  readonly lead: ReactNode;
  /** A chip or a time after the title. */
  readonly trail?: ReactNode;
  /** Words a screen reader hears before the title, for a state the lead only shows. */
  readonly spoken?: string;
  readonly target: StencilTarget;
  readonly open?: StencilOpen;
}

/** One item. It opens the card's pop-up at that item; it never approves or writes. */
export function StencilRow(props: StencilRowProps) {
  const { title, detail, lead, trail, spoken, target, open } = props;
  const inner = (
    <>
      <span className={styles.lead} aria-hidden="true">
        {lead}
      </span>
      <span className={styles.text}>
        <span className={styles.title}>
          {spoken ? <span className="sr-only">{`${spoken}: `}</span> : null}
          {title}
        </span>
        {detail ? <span className={styles.detail}>{detail}</span> : null}
      </span>
      {trail ? <span className={styles.trail}>{trail}</span> : null}
    </>
  );
  return (
    <li className={styles.item}>
      {open ? (
        <button type="button" className={styles.row} onClick={() => open(target)}>
          {inner}
          <ChevronRight size={16} className={styles.chev} aria-hidden="true" />
        </button>
      ) : (
        <div className={styles.row}>{inner}</div>
      )}
    </li>
  );
}

/** The rows of a list stencil. */
export function StencilList({
  label,
  children,
}: {
  readonly label: string;
  readonly children: ReactNode;
}) {
  // No row fits (a phone's 1x1 card): the headline speaks, with no empty list under it.
  if (Children.count(children) === 0) return null;
  return (
    <ul className={styles.list} aria-label={label}>
      {children}
    </ul>
  );
}

/** The card's one button, outlined. It opens the pop-up, at its target when it has one. */
export function StencilButton(props: {
  readonly action?: StencilAction;
  readonly open?: StencilOpen;
}) {
  const { action, open } = props;
  if (!action) return null;
  return open ? (
    <button
      type="button"
      className={styles.button}
      data-weight="outline"
      onClick={() => open(action.target)}
    >
      {action.label}
    </button>
  ) : (
    <span className={styles.button} data-weight="outline" aria-hidden="true">
      {action.label}
    </span>
  );
}

/** The one solid button, for a card whose job is to start something. */
export function StencilStart(props: {
  readonly label: string;
  readonly run: () => void;
  readonly live: boolean;
}) {
  const cls = `${styles.button} ${styles.solid}`;
  return props.live ? (
    <button type="button" className={cls} data-weight="solid" onClick={props.run}>
      {props.label}
    </button>
  ) : (
    <span className={cls} data-weight="solid" aria-hidden="true">
      {props.label}
    </span>
  );
}
