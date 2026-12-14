export const HARBOR_CIVIC_ARTS_LOGO_DATA_URI =
  "data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none'><circle cx='12' cy='9' r='3' fill='%23f4703a'/><path d='M6 15v-5a6 6 0 0 1 12 0v5' stroke='%230f172a' stroke-width='2' stroke-linecap='round'/><path d='M5 18c2-1.2 4-1.2 6 0s4 1.2 6 0 2-1.2 3 0' stroke='%230d9488' stroke-width='2' stroke-linecap='round'/></svg>";

function nonEmptyLogoUrl(value: unknown): string | null {
  return typeof value === 'string' && value.trim() ? value.trim() : null;
}

/**
 * Resolve an organization's logo URL across workspace chrome, Settings, Billing,
 * and Report Standards so direct storage/hotlinked URLs and the Harbor Civic Arts
 * mark render identically everywhere.
 */
export function resolveOrgLogoUrl(
  nonprofit: unknown,
  fallbackLogoUrl?: string | null,
  orgName?: string | null,
): string | null {
  const np =
    nonprofit && typeof nonprofit === 'object' ? (nonprofit as Record<string, unknown>) : null;
  const direct =
    nonEmptyLogoUrl(fallbackLogoUrl) ??
    nonEmptyLogoUrl(np?.logo_url) ??
    nonEmptyLogoUrl(np?.logoUrl) ??
    nonEmptyLogoUrl(np?.logo);
  if (direct) return direct;
  const name = nonEmptyLogoUrl(orgName) ?? nonEmptyLogoUrl(np?.name) ?? '';
  return np?.id === 'harbor-civic-arts-youth' || name.toLowerCase().startsWith('harbor civic arts')
    ? HARBOR_CIVIC_ARTS_LOGO_DATA_URI
    : null;
}
