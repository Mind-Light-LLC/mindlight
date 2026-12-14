/**
 * One borrowed card's source, loaded once for the whole session and shared by every place
 * the card is drawn: its cell on the grid, the picture in its pop-up, and the pop-up body.
 * Nothing loads until something starts it, so a card the viewer is not shown never loads
 * its page. A failed load is kept as failed, never as an empty one, until it is started
 * again. No React here: the card reads it through `useSyncExternalStore`.
 */

/** Where the load stands. The same object until it changes, as `useSyncExternalStore` needs. */
export type SourceSnapshot<T> =
  | { status: 'idle' }
  | { status: 'loading' }
  | { status: 'ready'; value: T }
  | { status: 'failed'; error: unknown };

export interface SourceLoader<T> {
  read: () => SourceSnapshot<T>;
  /** Calls `onChange` after every change. Returns the way to stop. */
  subscribe: (onChange: () => void) => () => void;
  /** Starts the load. One in flight or done is left alone; a failed one starts again. */
  start: () => void;
}

const IDLE: SourceSnapshot<never> = { status: 'idle' };
const LOADING: SourceSnapshot<never> = { status: 'loading' };

export function sourceLoader<T>(load: () => Promise<T>): SourceLoader<T> {
  let snapshot: SourceSnapshot<T> = IDLE;
  const listeners = new Set<() => void>();
  const settle = (next: SourceSnapshot<T>) => {
    snapshot = next;
    for (const listener of [...listeners]) listener();
  };
  return {
    read: () => snapshot,
    subscribe(onChange) {
      listeners.add(onChange);
      return () => {
        listeners.delete(onChange);
      };
    },
    start() {
      if (snapshot.status === 'loading' || snapshot.status === 'ready') return;
      settle(LOADING);
      // Starts now. A load that throws before it returns a promise fails like one that rejects.
      new Promise<T>((resolve) => resolve(load())).then(
        (value) => settle({ status: 'ready', value }),
        (error: unknown) => settle({ status: 'failed', error }),
      );
    },
  };
}
