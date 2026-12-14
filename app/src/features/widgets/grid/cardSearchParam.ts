/**
 * The `card` search parameter: which card's pop-up a page has open, so a shared link
 * lands on the same pop-up (spec.md, "The page"). A page maps its old tab ids onto this
 * value, so the old addresses keep working and this is the only new word in the URL. Pure.
 */
import { CARD_KEY_PATTERN } from './gridTypes';

export const CARD_PARAM = 'card';

/** The open card named in a search string. Null when none is, or the name is not a card key. */
export function readCardParam(search: string): string | null {
  const value = new URLSearchParams(search).get(CARD_PARAM)?.trim() ?? '';
  return CARD_KEY_PATTERN.test(value) ? value : null;
}

/** The search string with the open card set, or taken out when `key` is null. The rest stays. */
export function writeCardParam(search: string, key: string | null): string {
  const params = new URLSearchParams(search);
  if (key && CARD_KEY_PATTERN.test(key)) params.set(CARD_PARAM, key);
  else params.delete(CARD_PARAM);
  const next = params.toString();
  return next ? `?${next}` : '';
}
