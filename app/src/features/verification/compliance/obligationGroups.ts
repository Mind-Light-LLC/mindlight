/**
 * Grouping model for the compliance panel.
 *
 * Seventeen flat rows is a correct answer nobody reads. Grouping turns the page
 * into five lines you can scan, each carrying its own tally, with the detail one
 * click away.
 *
 * Which groups OPEN by default is the decision that matters, and it is made
 * here rather than in the component so it can be tested: a group opens when it
 * contains something to act on. A group where everything is satisfied or simply
 * unchecked stays shut, because opening it costs the reader scrolling and tells
 * them nothing they need right now.
 */

import type { ComplianceDomain, Obligation, ObligationStatus } from '@mindlight/compliance';

export type ObligationGroup = {
  domain: ComplianceDomain;
  title: string;
  /** The tally under the group heading, worst first, zeroes dropped. */
  counts: Array<{ status: ObligationStatus; count: number }>;
  obligations: Obligation[];
  /** True when the group holds something unmet or coming due. */
  needsAttention: boolean;
};

/** Reading order. Filing first because a missed return is the one that ends the org. */
const DOMAIN_ORDER: readonly ComplianceDomain[] = [
  'filing',
  'restricted-funds',
  'governance',
  'financial-integrity',
  'verification',
];

const DOMAIN_TITLE: Record<ComplianceDomain, string> = {
  filing: 'Federal filing',
  'restricted-funds': 'Restricted funds and awards',
  governance: 'Governance',
  'financial-integrity': 'Financial integrity',
  verification: 'Verification',
};

const COUNT_ORDER: readonly ObligationStatus[] = ['unmet', 'at_risk', 'unknown', 'met'];

/**
 * Groups obligations by domain, preserving the order `summarize` already put
 * them in inside each group, so the worst row still sits at the top of its
 * section. Empty domains are dropped rather than rendered as empty headings.
 */
export function groupObligations(obligations: Obligation[]): ObligationGroup[] {
  const byDomain = new Map<ComplianceDomain, Obligation[]>();
  for (const o of obligations) {
    const list = byDomain.get(o.domain);
    if (list) list.push(o);
    else byDomain.set(o.domain, [o]);
  }

  const groups: ObligationGroup[] = [];
  for (const domain of DOMAIN_ORDER) {
    const list = byDomain.get(domain);
    if (!list || list.length === 0) continue;

    const tally = new Map<ObligationStatus, number>();
    for (const o of list) tally.set(o.status, (tally.get(o.status) ?? 0) + 1);

    groups.push({
      domain,
      title: DOMAIN_TITLE[domain],
      counts: COUNT_ORDER.filter((s) => (tally.get(s) ?? 0) > 0).map((status) => ({
        status,
        count: tally.get(status) as number,
      })),
      obligations: list,
      needsAttention: list.some((o) => o.status === 'unmet' || o.status === 'at_risk'),
    });
  }
  return groups;
}

/**
 * Which groups start open.
 *
 * Anything needing attention opens. When NOTHING needs attention the first
 * group opens anyway, so the panel never renders as a column of shut doors with
 * no way to tell whether it did any work.
 */
export function defaultOpenDomains(groups: ObligationGroup[]): Set<ComplianceDomain> {
  const open = new Set(groups.filter((g) => g.needsAttention).map((g) => g.domain));
  if (open.size === 0 && groups.length > 0) open.add(groups[0].domain);
  return open;
}
