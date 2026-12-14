/**
 * Safe PostHog Session Replay unmasking and curated `data-ml-action` click
 * telemetry helpers.
 *
 * Invariants:
 *   1. Inputs, textareas, selects, contenteditable regions, data tables/grids,
 *      and `[data-ph-mask]` subtrees are NEVER unmasked, even inside a
 *      `[data-ph-safe]` container.
 *   2. Action slugs must match `SAFE_ML_ACTION_RE` (short static identifier,
 *      no whitespace, no `@`, no UUIDs) so donor names, emails, or free text
 *      can never leak through `data-ml-action` or `ml_action`.
 *
 * No `any`, no em dashes.
 */

const SAFE_ML_ACTION_RE = /^[a-z0-9][a-z0-9_.:/-]{0,79}$/i;
const UUID_SUBSTRING_RE = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/i;

const ALWAYS_MASK_SELECTOR = [
  '[data-ph-mask]',
  'input',
  'textarea',
  'select',
  '[contenteditable="true"]',
  'table',
  '[role="table"]',
  '[role="grid"]',
].join(', ');

/**
 * Static workspace rail chrome selectors that carry only i18n/product labels
 * (excluding `[data-testid^="grid-nav-custom:"]` and org name/logo blocks).
 */
const STATIC_RAIL_SAFE_SELECTOR = [
  '[data-testid^="grid-nav-"]:not([data-testid^="grid-nav-custom:"])',
  '[data-testid="grid-new-ws"]',
  '[data-testid="scene-rail-more"]',
  '[data-testid="scene-rail-phil"]',
  '[data-testid="scene-rail-memory"]',
  '[data-testid="scene-rail-settings"]',
].join(', ');

const PUBLIC_MARKETING_EXACT_ROUTES = new Set([
  '/',
  '/pricing',
  '/work',
  '/about',
  '/contact',
  '/developers',
  '/docs',
  '/status',
  '/security',
  '/privacy-policy',
  '/terms-of-service',
  '/cookie-policy',
  '/accessibility',
  '/design-partner',
  '/waitlist',
]);

const PUBLIC_MARKETING_PREFIXES = ['/solutions/', '/trust/', '/legal/', '/features/'] as const;

export function isValidMlAction(value: unknown): value is string {
  return (
    typeof value === 'string' && SAFE_ML_ACTION_RE.test(value) && !UUID_SUBSTRING_RE.test(value)
  );
}

/**
 * True only on pure public marketing and legal/trust routes where zero donor
 * PII, giving forms, directory rows, or authenticated workspace records render.
 */
export function isReplaySafePublicMarketingRoute(pathname: string): boolean {
  const clean = pathname.length > 1 ? pathname.replace(/\/+$/, '') : pathname;
  if (PUBLIC_MARKETING_EXACT_ROUTES.has(clean)) return true;
  return PUBLIC_MARKETING_PREFIXES.some((prefix) => clean.startsWith(prefix));
}

/**
 * Decides whether PostHog Session Replay may record `element`'s text verbatim.
 * Everything else is replaced with same-length asterisks.
 */
export function shouldUnmaskReplayElement(element?: Element | null): boolean {
  if (!element || typeof element.closest !== 'function') return false;
  if (element.closest(ALWAYS_MASK_SELECTOR)) return false;
  if (element.closest('[data-ph-safe]')) return true;
  return Boolean(element.closest(STATIC_RAIL_SAFE_SELECTOR));
}

const STRIPPED_AUTOCAPTURE_KEYS = [
  '$el_text',
  '$elements',
  '$elements_chain',
  '$element_selectors',
] as const;

/**
 * Strips raw DOM text and element chains from PostHog payloads while allowing
 * validated `ml_action` / `data-ml-action` slugs through.
 */
export function sanitizePosthogProperties(
  properties: Record<string, unknown>,
): Record<string, unknown> {
  const cleaned: Record<string, unknown> = { ...properties };
  for (const key of STRIPPED_AUTOCAPTURE_KEYS) {
    if (key in cleaned) delete cleaned[key];
  }
  const rawDataAttr = cleaned['data-ml-action'];
  if (rawDataAttr !== undefined) {
    if (isValidMlAction(rawDataAttr) && cleaned.ml_action === undefined) {
      cleaned.ml_action = rawDataAttr;
    }
    delete cleaned['data-ml-action'];
  }
  if ('ml_action' in cleaned && !isValidMlAction(cleaned.ml_action)) {
    delete cleaned.ml_action;
  }
  if ('surface' in cleaned && !isValidMlAction(cleaned.surface)) {
    delete cleaned.surface;
  }
  return cleaned;
}

const RAIL_TESTID_ACTIONS: Readonly<Record<string, string>> = {
  'grid-new-ws': 'rail.new_workspace',
  'scene-rail-more': 'rail.more_toggle',
  'scene-rail-phil': 'rail.phil',
  'scene-rail-memory': 'rail.memory',
  'scene-rail-settings': 'rail.settings',
  'scene-rail-collapse': 'rail.collapse_toggle',
};

export interface DelegatedClickAction {
  readonly action: string;
  readonly surface?: string;
}

/**
 * Resolves a safe curated action slug from a DOM click target, checking
 * `[data-ml-action]` first and built-in workspace rail `data-testid` anchors second.
 */
export function resolveDelegatedClickAction(
  target: EventTarget | null,
): DelegatedClickAction | null {
  if (!target || typeof (target as Element).closest !== 'function') return null;
  const el = target as Element;

  const explicit = el.closest('[data-ml-action]');
  if (explicit) {
    const rawAction = explicit.getAttribute('data-ml-action');
    if (isValidMlAction(rawAction)) {
      const surfaceNode = explicit.closest('[data-ml-surface]');
      const rawSurface = surfaceNode?.getAttribute('data-ml-surface');
      return isValidMlAction(rawSurface)
        ? { action: rawAction, surface: rawSurface }
        : { action: rawAction };
    }
  }

  const railNode = el.closest('[data-testid]');
  const testId = railNode?.getAttribute('data-testid') ?? '';
  if (testId in RAIL_TESTID_ACTIONS) {
    return { action: RAIL_TESTID_ACTIONS[testId], surface: 'workspace_rail' };
  }
  if (testId.startsWith('grid-nav-')) {
    if (testId.startsWith('grid-nav-custom:')) {
      return { action: 'rail.tab.custom', surface: 'workspace_rail' };
    }
    const slug = testId.slice('grid-nav-'.length);
    const candidate = `rail.tab.${slug}`;
    if (isValidMlAction(candidate)) {
      return { action: candidate, surface: 'workspace_rail' };
    }
  }
  return null;
}

/** Normalizes workspace tab IDs so custom UUIDs collapse to a stable bucket. */
export function sanitizeWorkspaceTabForTelemetry(tabId: string): string {
  const trimmed = tabId.trim();
  if (!trimmed) return 'unknown';
  if (trimmed.startsWith('programs:workspace:') || trimmed.startsWith('custom:')) {
    return 'programs:custom_workspace';
  }
  const base = trimmed.split(':')[0] ?? 'unknown';
  return isValidMlAction(trimmed) ? trimmed : isValidMlAction(base) ? base : 'other';
}
