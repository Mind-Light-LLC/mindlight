import type { StorePacksState } from './packModel';

const EMPTY_READY_STATE: StorePacksState = {
  status: 'ready',
  packs: [],
  truncated: false,
};

/**
 * Returns the shared-by-nonprofits pack list for the Store pane.
 * Production ships empty until the Workspace Store read API lands;
 * synthetic fixture packs are never imported into production.
 */
export function useSharedPacks(): StorePacksState {
  return EMPTY_READY_STATE;
}
