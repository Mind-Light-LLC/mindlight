/**
 * A task run's citations, as links the card can open. Runs store the same typed
 * citations Phil's answers carry (`PhilV3Citation`, written by the headless run).
 *
 * Each kind opens the workspace that holds its rows, the same destinations Phil's
 * citation pills use (`citationNavigation.ts` in the Phil feature). Only workspace
 * roots are named here, so every target is one the rail always offers. A citation
 * with no workspace (the mission ledger, a web page, the person's own words) is shown
 * and not linked, rather than linked to somewhere that does not show it.
 */
import { navTargetForCitation } from '@features/phil';
import type { PhilV3Citation } from '@/types/philV3Envelope';
import type { WidgetCitationLink } from './widgetTypes';

type CitationKind = PhilV3Citation['kind'];

const DESTINATION: Partial<Record<CitationKind, { label: string; tab: string }>> = {
  program: { label: 'Programs', tab: 'programs' },
  outcome: { label: 'Outcomes', tab: 'programs' },
  donation: { label: 'Donations', tab: 'donors' },
  financial: { label: 'Finances', tab: 'financials' },
  transaction: { label: 'Transactions', tab: 'financials' },
  grant_allocation: { label: 'Funds', tab: 'financials:funds' },
  grant: { label: 'Grants', tab: 'grants' },
  opportunity: { label: 'Grant opportunities', tab: 'grants' },
  foundation: { label: 'Funders', tab: 'grants' },
  past_answer: { label: 'Answer library', tab: 'grants:library' },
  team: { label: 'Team', tab: 'team:directory' },
  event: { label: 'Events', tab: 'events' },
  nonprofit: { label: 'Giving Map', tab: 'discovery-map' },
};

const UNLINKED_LABEL: Partial<Record<CitationKind, string>> = {
  ledger: 'Your mission',
  web: 'A web page',
  user: 'Your own words',
};

function isCitation(value: unknown): value is PhilV3Citation {
  return (
    typeof value === 'object' &&
    value !== null &&
    typeof (value as { kind?: unknown }).kind === 'string'
  );
}

/**
 * One link per destination, in first-cited order: four program citations read as one
 * "Programs" link, the way Phil's own pills group by kind.
 */
export function citationLinks(raw: unknown): WidgetCitationLink[] {
  if (!Array.isArray(raw)) return [];
  const links: WidgetCitationLink[] = [];
  const seen = new Set<string>();
  for (const value of raw) {
    if (!isCitation(value)) continue;
    const destination = DESTINATION[value.kind];
    const label = destination?.label ?? UNLINKED_LABEL[value.kind] ?? 'A source';
    if (seen.has(label)) continue;
    seen.add(label);
    const resolvedTarget = destination ? (navTargetForCitation(value) ?? destination.tab) : null;
    links.push({ key: label, label, navTarget: resolvedTarget });
  }
  return links;
}
