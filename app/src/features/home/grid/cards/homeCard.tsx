/**
 * What every card Home owns shares: the group that decides who sees it, the frame state a
 * face model turns into, workspace colour-key mapping (`data-cw`), and shared popup/face
 * parts. A card cell imports these and draws its own face from its own model.
 * The frame draws loading, failure and empty itself, so a face draws only the ready state.
 */
import { AnimatedNumber } from '@features/widgets';
import {
  emptyCardState,
  type CardDefinition,
  type CardEmptyCopy,
  type CardState,
} from '@features/widgets';
import { workspaceAccent } from '@styles/tokens';
import type { FaceFigure, FaceModel } from '../data/HomePageDataProvider';
import styles from './faces.module.css';

export type V8WorkspaceCw = 'finances' | 'grants' | 'donors' | 'programs' | 'home';

/** Maps a dashboard tab id (`financials:spending`, `grants`, etc.) to its v8 `data-cw` key. */
export function cwForWorkspaceTab(tab: string | null | undefined): V8WorkspaceCw {
  const root = (tab ?? '').split(':')[0]?.trim().toLowerCase() ?? '';
  if (root === 'financials' || root === 'finances') return 'finances';
  if (root === 'grants') return 'grants';
  if (root === 'donors' || root === 'campaigns') return 'donors';
  if (root === 'programs' || root === 'impact' || root === 'volunteers' || root === 'events') {
    return 'programs';
  }
  return 'home';
}

/**
 * Home's own cards show each viewer only their own items, so every member tier sees them
 * in full. `programs` is the one group access.md shows in full at every tier, so Home's
 * own cards name it (README.md, open question 3). It is a visibility choice, not a claim
 * that the card is about programs.
 */
export const HOME_CARD_GROUP: CardDefinition['group'] = 'programs';

/** Home's colour on its own cards' numbers. A borrowed card keeps its page's. */
export const HOME_ACCENT = workspaceAccent.home;

/** The frame's state for a face model. `retry` reads every source again. Empty requires a door. */
export function cardStateOf(
  face: FaceModel<object>,
  retry: () => void,
  empty: CardEmptyCopy,
): CardState {
  switch (face.state) {
    case 'loading':
      return { status: 'loading' };
    case 'failed':
      return { status: 'error', retry };
    case 'empty':
      return emptyCardState(empty, face.sentence);
    default:
      return { status: 'ready' };
  }
}

interface FigureProps {
  figure: FaceFigure;
  accent: string;
  /** The number asks for a person, so it is marked for the eye and for a screen reader. */
  needsPerson?: boolean;
}

/**
 * The number on a face and the words after it. The digits roll when the record changes
 * and stand still for a person who asked for less motion; the whole figure is one phrase
 * to a screen reader ("3 things"), since `AnimatedNumber` names the written value.
 */
export function FaceFigureView({ figure, accent, needsPerson = false }: FigureProps) {
  return (
    <p className={styles.figure} data-needs-person={needsPerson || undefined}>
      <span className={styles.number} style={{ color: accent }}>
        <AnimatedNumber value={figure.value} />
      </span>
      <span className={styles.unit}>{figure.unit}</span>
      {needsPerson ? <span className={styles.srOnly}>. Needs you.</span> : null}
    </p>
  );
}

export interface FaceListItem {
  id: string;
  title: string;
  /** Where it sits or what it is, after the title: "Grants", "Running". */
  meta: string | null;
  tone?: 'normal' | 'problem';
}

interface ListProps {
  /** What the list holds, for a screen reader: "Waiting on you". */
  label: string;
  items: readonly FaceListItem[];
  /** Items the face does not name. Said in one line; the pop-up holds them all. */
  hiddenCount: number;
}

/** A short list on a face: a title and one word of where or what, with what is not shown. */
export function FaceList({ label, items, hiddenCount }: ListProps) {
  if (items.length === 0 && hiddenCount === 0) return null;
  return (
    <>
      {items.length > 0 ? (
        <ul className={styles.list} aria-label={label}>
          {items.map((item) => (
            <li key={item.id} className={styles.row} data-tone={item.tone ?? undefined}>
              <span className={styles.rowTitle}>{item.title}</span>
              {item.meta ? <span className={styles.rowMeta}>{item.meta}</span> : null}
            </li>
          ))}
        </ul>
      ) : null}
      {hiddenCount > 0 ? (
        <p className={styles.meta}>
          {hiddenCount === 1 ? 'One more inside.' : `${hiddenCount} more inside.`}
        </p>
      ) : null}
    </>
  );
}

/** The sentences under a face that say what it does not count or show. */
export function FaceNotes({ notes }: { notes: readonly string[] }) {
  if (notes.length === 0) return null;
  return (
    <div className={styles.notes}>
      {notes.map((note) => (
        <p key={note} className={styles.note}>
          {note}
        </p>
      ))}
    </div>
  );
}
