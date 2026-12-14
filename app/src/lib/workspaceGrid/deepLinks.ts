/**
 * Shared deep-link parsing and tab-to-card resolution primitives for workspace card grids.
 * Preserves Phil's navigation vocabulary (`<workspace>:<subTab>`) while removing duplicated
 * colon-splitting, trimming, prototype-safe lookup, and alias resolution across workspaces.
 */

/**
 * Canonical object target for a workspace card deep link (`{ card }`).
 * Workspaces with extra pop-up state extend this interface with their own fields.
 * @public
 */
export interface CardDeepLinkTarget<K extends string = string> {
  card: K;
}

/**
 * Options for parsing a dashboard tab id such as `events:ticketing` or `ticketing`.
 * @public
 */
export interface ParseColonTabIdOptions {
  /** Expected leading segment before the first colon (for example `events` or `home`). */
  workspace?: string;
  /** Whether a bare single-segment id (`ticketing`) is accepted. Defaults to `true`. */
  allowBare?: boolean;
  /** Optional ceiling on colon-separated segments (for example `2` on Home). */
  maxSegments?: number;
  /** Lowercase segments after trimming (for example Finance routes). Defaults to `false`. */
  caseInsensitive?: boolean;
}

/**
 * Parsed colon-delimited dashboard tab address.
 * @public
 */
export interface ParsedColonTabId {
  /** Resolved sub-tab segment (`segments[0]` when bare, `segments[1]` when prefixed). */
  tab: string;
  /** Remaining normalized segments after `tab` (for example `['vendors']`). */
  rest: readonly string[];
  /** All normalized segments of the input string. */
  segments: readonly string[];
  /** True when the input started with `<workspace>:`. */
  prefixed: boolean;
}

/**
 * Declarative configuration for `createTabToCardResolver`.
 * @public
 */
export interface TabToCardResolverOptions<Card, Result = Card> extends ParseColonTabIdOptions {
  /** Direct lookup from normalized sub-tab id to a card value (or `null` when a tab opens the page). */
  tabs?: ReadonlyMap<string, Card | null> | Readonly<Record<string, Card | null>>;
  /** Optional retired/alias sub-tab map consulted only when `tabs` does not hold `parsed.tab`. */
  aliases?: ReadonlyMap<string, string> | Readonly<Record<string, string>>;
  /** Optional transform from matched `(card, parsed)` to the resolver's return shape. */
  mapMatch?: (card: Card, parsed: ParsedColonTabId) => Result | null;
  /** Optional workspace-specific hook run before table lookup; return `undefined` to fall through. */
  resolveCustom?: (parsed: ParsedColonTabId, rawTabId: string) => Result | null | undefined;
}

function isMapSource<V>(
  source: ReadonlyMap<string, V> | Readonly<Record<string, V>>,
): source is ReadonlyMap<string, V> {
  return (
    typeof (source as ReadonlyMap<string, V>).has === 'function' &&
    typeof (source as ReadonlyMap<string, V>).get === 'function'
  );
}

function lookupEntry<V>(
  source: ReadonlyMap<string, V> | Readonly<Record<string, V>> | undefined,
  key: string,
): { found: true; value: V } | { found: false } {
  if (!source) return { found: false };
  if (isMapSource(source)) {
    return source.has(key) ? { found: true, value: source.get(key) as V } : { found: false };
  }
  return Object.prototype.hasOwnProperty.call(source, key)
    ? { found: true, value: source[key] }
    : { found: false };
}

/**
 * Parses a bare (`timeline`) or workspace-prefixed (`campaigns:timeline`) tab id.
 * Returns `null` for non-strings, empty sub-tabs, foreign workspace prefixes, bare ids when
 * `allowBare` is false, bare workspace names, or addresses deeper than `maxSegments`.
 * @public
 */
export function parseColonTabId(
  tabId: string | null | undefined,
  options: ParseColonTabIdOptions = {},
): ParsedColonTabId | null {
  if (typeof tabId !== 'string') return null;
  const { workspace, allowBare = true, maxSegments, caseInsensitive = false } = options;
  const normalize = (part: string): string => {
    const trimmed = part.trim();
    return caseInsensitive ? trimmed.toLowerCase() : trimmed;
  };
  const segments = tabId.split(':').map(normalize);
  if (maxSegments !== undefined && segments.length > maxSegments) return null;

  const expectedWorkspace = workspace !== undefined ? normalize(workspace) : undefined;
  if (segments.length === 1) {
    if (!allowBare) return null;
    const tab = segments[0];
    if (!tab || (expectedWorkspace !== undefined && tab === expectedWorkspace)) return null;
    return { tab, rest: [], segments, prefixed: false };
  }

  if (expectedWorkspace === undefined || segments[0] !== expectedWorkspace) return null;
  const tab = segments[1] ?? '';
  if (!tab) return null;
  return { tab, rest: segments.slice(2), segments, prefixed: true };
}

/**
 * Creates a pure tab-id-to-card resolver with optional retired-tab alias fallback,
 * result mapping, and custom segment hooks.
 * @public
 */
export function createTabToCardResolver<Card, Result = Card>(
  options: TabToCardResolverOptions<Card, Result>,
): (tabId: string | null | undefined) => Result | null {
  const { tabs, aliases, mapMatch, resolveCustom, ...parseOptions } = options;
  return (tabId: string | null | undefined): Result | null => {
    const parsed = parseColonTabId(tabId, parseOptions);
    if (!parsed || typeof tabId !== 'string') return null;

    if (resolveCustom) {
      const custom = resolveCustom(parsed, tabId);
      if (custom !== undefined) return custom;
    }

    let hit = lookupEntry(tabs, parsed.tab);
    if (!hit.found && aliases) {
      const aliasHit = lookupEntry(aliases, parsed.tab);
      if (aliasHit.found && typeof aliasHit.value === 'string') {
        hit = lookupEntry(tabs, aliasHit.value);
      }
    }
    if (!hit.found || hit.value === null) return null;
    return mapMatch ? mapMatch(hit.value, parsed) : (hit.value as unknown as Result);
  };
}
