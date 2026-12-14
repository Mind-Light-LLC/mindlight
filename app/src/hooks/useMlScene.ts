import { useSyncExternalStore } from 'react';

/**
 * Workspace scene: night/evening mode is disabled for now, so the workspace
 * always resolves to the light (`morning`) scene while preserving the API
 * surface for future restoration.
 */
export type MlScene = 'morning' | 'evening';

/**
 * Supported scene mode identifiers. Runtime resolution currently pins to
 * `'morning'`.
 */
export type MlSceneMode = 'auto' | 'morning' | 'evening';

/** Map a local hour (0-23) to the workspace scene. Evening runs 17:00 to 04:59. */
export function sceneForHour(hour: number): MlScene {
  return hour >= 5 && hour < 17 ? 'morning' : 'evening';
}

const STORAGE_KEY = 'ml-scene-mode';
const LOCKED_SCENE: MlScene = 'morning';

let currentMode: MlSceneMode = LOCKED_SCENE;
const listeners = new Set<() => void>();

function emit() {
  listeners.forEach((fn) => fn());
}

/** Set (and persist) the scene mode; night mode is disabled so writes lock to morning. */
export function setMlSceneMode(_mode: MlSceneMode): void {
  void _mode;
  currentMode = LOCKED_SCENE;
  try {
    window.localStorage.setItem(STORAGE_KEY, LOCKED_SCENE);
  } catch {
    /* ignore */
  }
  emit();
}

function subscribeMode(cb: () => void): () => void {
  listeners.add(cb);
  return () => listeners.delete(cb);
}

function getModeSnapshot(): MlSceneMode {
  return currentMode;
}

/** The current scene mode plus a setter. Always resolves to light (`morning`) mode. */
export function useMlSceneMode(): [MlSceneMode, (mode: MlSceneMode) => void] {
  const mode = useSyncExternalStore(subscribeMode, getModeSnapshot, () => LOCKED_SCENE);
  return [mode, setMlSceneMode];
}

/**
 * Resolved workspace scene. Locked to light (`morning`) mode while night mode
 * is disabled.
 */
export function useMlScene(): MlScene {
  useSyncExternalStore(subscribeMode, getModeSnapshot, () => LOCKED_SCENE);
  return LOCKED_SCENE;
}
