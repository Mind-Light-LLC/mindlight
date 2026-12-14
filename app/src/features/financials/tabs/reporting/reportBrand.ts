import { resolveDocumentTheme, type ReportMetadata } from '@features/artifacts';
import { captureReportBrand } from '@lib/export/reportAssets';
import type { Letterhead, ReportPerson } from '@lib/export/reportStandards';

/**
 * What every finance template shares before it builds its document: the
 * letterhead's people as approval-block lines, and the organization's brand
 * captured for the report contract. Split out of the board package when the
 * second template arrived (T402), so each prepare module holds only its own
 * reads and its own builder.
 */

/** "A. Rivera, Finance Manager", or "" when nobody is named in Report standards. */
export function personLine(person: ReportPerson): string {
  const name = person.name.trim();
  if (!name) return '';
  const title = person.title.trim();
  return title ? `${name}, ${title}` : name;
}

async function fetchLogo(url: string | null): Promise<Blob | null> {
  if (!url) return null;
  const parsed = new URL(url);
  if (parsed.protocol !== 'https:' || parsed.username || parsed.password) return null;
  const response = await fetch(parsed.href, {
    credentials: 'omit',
    referrerPolicy: 'no-referrer',
    signal: AbortSignal.timeout(15000),
  });
  if (!response.ok) throw new Error('The saved logo could not be loaded.');
  return response.blob();
}

/**
 * The organization's brand for a report: accent and logo from the letterhead,
 * the logo fetched and verified. A logo that cannot be loaded or verified is
 * left out and said so, never left unresolved.
 */
export async function captureBrandForReport(
  nonprofit: Record<string, unknown>,
  letterhead: Letterhead,
): Promise<{ brand: ReportMetadata['brand']; issues: string[] }> {
  const theme = resolveDocumentTheme({
    orgName: letterhead.displayName,
    logoUrl: letterhead.logoUrl,
    appearance: (nonprofit.appearance ?? null) as null,
    themeColor: letterhead.themeColor,
  });
  const issues: string[] = [];
  let result;
  try {
    result = await captureReportBrand(theme, await fetchLogo(theme.logoUrl));
  } catch {
    issues.push('The saved logo could not be loaded, so this report prints without it.');
    result = await captureReportBrand({ ...theme, logoUrl: null }, null);
  }
  if (result.brand.logo.state === 'unresolved') {
    issues.push('The saved logo could not be verified, so this report prints without it.');
    result = await captureReportBrand({ ...theme, logoUrl: null }, null);
  }
  return { brand: result.brand, issues };
}
