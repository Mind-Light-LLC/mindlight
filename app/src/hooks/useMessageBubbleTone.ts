import { useSyncExternalStore } from 'react';

/**
 * How a person's own messages look in Phil's chat: a per-device choice under
 * Settings > Appearance, beside the scene.
 *
 * Founder direction, 2026-11-12: "i dont like the black in the text window it
 * should be changeable in settings under appearance". Phil 3.5 (DR-002/A4) had
 * made the bubble solid ink with cream text and nothing else; DR-002/A5 makes
 * it a choice and returns the default to the warm tint Phil's own page already
 * paints. The colours live in philComposer.module.css, keyed on the bubble's
 * `data-tone`, so this module only decides WHICH tone, never what it looks like.
 *
 * Same shape as `useMlScene`: one module store, persisted in localStorage, so
 * the picker and every open thread change together without a reload.
 */
export type MessageBubbleTone = 'warm' | 'paper' | 'solid';

export const MESSAGE_BUBBLE_TONES: readonly MessageBubbleTone[] = ['warm', 'paper', 'solid'];

export const DEFAULT_MESSAGE_BUBBLE_TONE: MessageBubbleTone = 'warm';

const STORAGE_KEY = 'ml-message-bubble-tone';

export function isMessageBubbleTone(value: unknown): value is MessageBubbleTone {
  return value === 'warm' || value === 'paper' || value === 'solid';
}

/** The tone this device saved, or the default when none (or a bad one) is stored. */
export function readStoredMessageBubbleTone(): MessageBubbleTone {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (isMessageBubbleTone(raw)) return raw;
  } catch {
    // Storage can be blocked (private mode, a locked-down browser). The default
    // still renders; the choice just does not survive a reload.
  }
  return DEFAULT_MESSAGE_BUBBLE_TONE;
}

let currentTone: MessageBubbleTone =
  typeof window === 'undefined' ? DEFAULT_MESSAGE_BUBBLE_TONE : readStoredMessageBubbleTone();
const listeners = new Set<() => void>();

/** Set (and persist) the tone; every `useMessageBubbleTone` consumer repaints. */
export function setMessageBubbleTone(tone: MessageBubbleTone): void {
  currentTone = tone;
  try {
    window.localStorage.setItem(STORAGE_KEY, tone);
  } catch {
    // Keep the in-memory choice for this session when storage refuses it.
  }
  listeners.forEach((listener) => listener());
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

function getSnapshot(): MessageBubbleTone {
  return currentTone;
}

function getServerSnapshot(): MessageBubbleTone {
  return DEFAULT_MESSAGE_BUBBLE_TONE;
}

/** The current tone plus a setter, for the bubble and its picker. */
export function useMessageBubbleTone(): [MessageBubbleTone, (tone: MessageBubbleTone) => void] {
  const tone = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
  return [tone, setMessageBubbleTone];
}
