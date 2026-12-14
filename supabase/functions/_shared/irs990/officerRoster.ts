/**
 * Merge the authoritative IRS Form 990 Part VII officer roster with the
 * best-effort website discovery roster for the onboarding "Which one is you?"
 * picker.
 *
 * Authoritative officers (a public IRS filing) are preferred and listed first;
 * website-only people fill in behind them. De-duplication is by normalized name
 * so a person named in both sources appears once, tagged as the higher-trust
 * 990 source. Only name + title cross this seam (no compensation), so the
 * pre-auth picker never exposes more than the public officer list.
 *
 * Pure and dependency-free. No `any`. No em dashes.
 */

import type { DiscoveredPerson } from '../onboardingDiscovery.ts';

/** Normalize a name for cross-source de-duplication. */
function normalizeName(name: string): string {
  return name.toLowerCase().replace(/\s+/g, ' ').trim();
}

function clean(value: string, max: number): string {
  return value.replace(/\s+/g, ' ').trim().slice(0, max);
}

/**
 * Merge authoritative officers (name/title) ahead of website-discovered people,
 * de-duplicating by normalized name and capping the result. Authoritative
 * entries are tagged `source: 'irs_990'`; website entries `source: 'website'`.
 */
export function mergeOfficerRoster(
  officers: ReadonlyArray<{ name: string; title: string }>,
  websitePeople: ReadonlyArray<{ name: string; title: string }>,
  cap = 12,
): DiscoveredPerson[] {
  const merged: DiscoveredPerson[] = [];
  const seen = new Set<string>();

  const push = (name: string, title: string, source: 'irs_990' | 'website') => {
    const cleanName = clean(name, 80);
    if (!cleanName) return;
    const key = normalizeName(cleanName);
    if (seen.has(key)) return;
    seen.add(key);
    merged.push({ name: cleanName, title: clean(title, 100), source });
  };

  for (const o of officers) push(o.name, o.title, 'irs_990');
  for (const p of websitePeople) push(p.name, p.title, 'website');

  return merged.slice(0, cap);
}
