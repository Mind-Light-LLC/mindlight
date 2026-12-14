import { isValidNavigateTarget } from '../../lam/catalog/targets/navigation';
import { PHIL_UI_ACTION_EVENT } from '../../runtime/philUiActionBus';

/**
 * Where a markdown link in Phil's answer is allowed to go.
 *
 * The old renderer guessed: any url containing "grant" opened Grants, any url
 * containing "map" opened the map, so `/dashboard/roadmap` opened the map and an
 * external grants.gov link was hijacked into an internal tab. Now an internal
 * link must NAME a destination, and that name must be in the closed navigate
 * catalog the LAM executor and the citation pills already check
 * (`isValidNavigateTarget`). A tab the user cannot see is not in the catalog, so
 * its link renders as plain text rather than a door to nowhere.
 *
 * Accepted internal spellings, all resolving to one catalog key:
 *   navigate:grants:library   /dashboard/grants/library   /dashboard?tab=grants
 *
 * External links are http(s) and mailto only. Anything else (javascript:,
 * data:, file:, a relative path that names no destination) renders as text.
 */
export type PhilLinkTarget =
  { kind: 'internal'; target: string } | { kind: 'external'; href: string } | { kind: 'none' };

const MINDLIGHT_HOSTS = new Set(['mindlight.studio', 'www.mindlight.studio']);

function parseMindLightDashboardUrl(href: string): URL | null {
  if (href.startsWith('/') && !href.startsWith('//')) {
    try {
      const url = new URL(href, 'https://mindlight.studio');
      const path = url.pathname.replace(/\/+$/, '');
      return path === '/dashboard' || path.startsWith('/dashboard/') ? url : null;
    } catch {
      return null;
    }
  }
  if (!/^https?:\/\//i.test(href)) return null;
  try {
    const url = new URL(href);
    if (!MINDLIGHT_HOSTS.has(url.hostname.toLowerCase())) return null;
    const path = url.pathname.replace(/\/+$/, '');
    return path === '/dashboard' || path.startsWith('/dashboard/') ? url : null;
  } catch {
    return null;
  }
}

function internalCandidate(href: string): string | null {
  if (href.startsWith('navigate:')) return href.slice('navigate:'.length);
  const url = parseMindLightDashboardUrl(href);
  if (!url) return null;
  const tab = url.searchParams.get('tab');
  if (url.pathname.replace(/\/+$/, '') === '/dashboard' && tab) return tab;
  const parts = url.pathname.split('/').filter(Boolean);
  if (parts[0] === 'dashboard' && parts.length >= 2 && parts.length <= 3) {
    return parts.slice(1).join(':');
  }
  // A raw Mind Light dashboard URL with no valid tab/subpath must not leak out
  // as an external link; returning empty string rejects it via the allowlist.
  return '';
}

const TARGET_LABEL_OVERRIDES: Readonly<Record<string, string>> = {
  grants: 'Grants',
  donors: 'Donors',
  programs: 'Programs',
  finances: 'Finances',
  integrations: 'Integrations',
  settings: 'Settings',
  phil: 'Phil',
  events: 'Events',
  documents: 'Documents',
  map: 'Workspace Map',
};

function humanizeTarget(target: string): string {
  const parts = target
    .split(':')
    .map((part) => part.trim())
    .filter((part) => part.length > 0 && !/^[0-9a-f-]{36}$/i.test(part));
  if (parts.length === 0) return 'Workspace';
  return parts
    .map(
      (part) =>
        TARGET_LABEL_OVERRIDES[part] ??
        part
          .split(/[-_]+/)
          .filter(Boolean)
          .map((word) => word[0].toUpperCase() + word.slice(1))
          .join(' '),
    )
    .join(' ');
}

/**
 * Defense-in-depth: when a raw `https://mindlight.studio/dashboard?...` (or
 * `/dashboard?...`) URL leaks directly into prose as its own link label, swap
 * the ugly query-string text for a clean in-app label. Leaves explicit human
 * labels (`[your pipeline](...)`) and external links untouched.
 */
export function friendlyDashboardLinkLabel(
  href: string,
  target: string | undefined,
  visibleLabel: string,
): string | null {
  if (!parseMindLightDashboardUrl(href.trim())) return null;
  const trimmedLabel = visibleLabel.trim();
  const labelIsRawDashboardUrl =
    parseMindLightDashboardUrl(trimmedLabel) !== null ||
    /^(?:https?:\/\/)?(?:www\.)?mindlight\.studio\/dashboard\b/i.test(trimmedLabel);
  if (!labelIsRawDashboardUrl) return null;
  if (target) return `Open ${humanizeTarget(target)}`;
  return 'Mind Light dashboard';
}

const safeDecode = (value: string): string => {
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
};

export function resolvePhilLink(rawHref: string): PhilLinkTarget {
  const href = rawHref.trim();
  const candidate = internalCandidate(href);
  if (candidate !== null) {
    const target = safeDecode(candidate).trim().toLowerCase();
    return isValidNavigateTarget(target) ? { kind: 'internal', target } : { kind: 'none' };
  }
  if (/^https?:\/\/[^\s]+$/i.test(href) || /^mailto:[^\s]+$/i.test(href)) {
    return { kind: 'external', href };
  }
  return { kind: 'none' };
}

/** Open an internal destination through the existing `phil-ui-action` contract. */
export function dispatchPhilNavigate(target: string, label: string): void {
  window.dispatchEvent(
    new CustomEvent(PHIL_UI_ACTION_EVENT, {
      detail: {
        action: {
          type: 'navigate_mode',
          label: label || 'Open workspace',
          modeKey: target,
          gate: {
            activityKey: 'dashboard_nav',
            availability: 'available',
            reasonCode: 'ok',
            reasonText: '',
            upgradePath: null,
            requestAccessHint: null,
          },
        },
      },
    }),
  );
}
