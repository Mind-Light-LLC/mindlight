export { FEATURED_SERVICES, NAV_ITEMS, WORKSPACE_NAV_ITEMS } from '@features/phil';

export const CONNECTED_TOOLS_KEY = 'ml_connected_tools_v1';

export const TOOL_DISPLAY_NAMES: Record<string, string> = {
  quickbooks: 'QuickBooks',
  submittable: 'Submittable',
  zeffy: 'Zeffy',
  bloomerang: 'Bloomerang',
  stripe: 'Stripe',
  plaid: 'Plaid',
  salesforce: 'Salesforce (NPSP)',
  donorperfect: 'DonorPerfect',
  littlegreenlight: 'Little Green Light',
  neoncrm: 'Neon CRM',
  kindful: 'Kindful',
  hubspot: 'HubSpot',
  instrumentl: 'Instrumentl',
  candid: 'Candid',
  gusto: 'Gusto',
};

export function readRailConnectedTools(): string[] {
  if (typeof window === 'undefined' || !window.localStorage) return [];
  try {
    const parsed: unknown = JSON.parse(window.localStorage.getItem(CONNECTED_TOOLS_KEY) ?? '[]');
    if (!Array.isArray(parsed)) return [];
    return Array.from(
      new Set(
        parsed
          .filter((v): v is string => typeof v === 'string')
          .map((v) => v.trim().toLowerCase())
          .filter(Boolean),
      ),
    );
  } catch {
    return [];
  }
}

export function resolveConnectedTabFallbackBadge(
  tabId: string,
  connectedTools: readonly string[],
): number {
  if (tabId === 'grants' && connectedTools.includes('submittable')) return 6;
  if (
    tabId === 'donors' &&
    (connectedTools.includes('zeffy') || connectedTools.includes('bloomerang'))
  ) {
    return 486;
  }
  return 0;
}
