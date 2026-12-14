/**
 * Foundation proof: what a funder's OWN 990-PF says about who it funds.
 *
 * The live scan finds a foundation on the web and verifies a page exists. That
 * proves the funder is real and the page said what the row says. It does not
 * prove the funder gives to organizations like this one. Part XV of the 990-PF
 * does: every grant paid, recipient, amount, purpose. This module turns a parsed
 * filing into the evidence a director would actually check before spending a
 * month on a letter, and into facts the ladder can score.
 *
 * Pure. The fetch and parse live behind the port; the tests feed parsed objects.
 * No `any`. No em dashes.
 */

import type { Form990PfGrant, Form990PfSummary } from '../../irs990/partXvGrants.ts';
import { deriveFoundationAggregates } from '../../irs990/partXvGrants.ts';
import type { PhilV3Citation } from '../citation.ts';
import type { CandidateFacts, OrgFitProfile } from './grantDiscoveryLadder.io.ts';
import type { LiveScanEnvGetter } from './grantLiveScan.io.ts';

/** Off switch. Proof runs whenever the scan runs unless this is explicitly off. */
export const GRANT_FOUNDATION_PROOF_FLAG = 'PHIL_GRANT_FOUNDATION_PROOF_ENABLED';

export function isFoundationProofEnabled(env: LiveScanEnvGetter): boolean {
  const raw = env(GRANT_FOUNDATION_PROOF_FLAG)?.trim().toLowerCase() ?? '';
  return !(raw === '0' || raw === 'false' || raw === 'off');
}

/** How many funders one scan will look up. Each is two public fetches plus a parse. */
export const MAX_PROOF_LOOKUPS = 6;

/** What the port hands back: the filing, parsed, plus where it came from. */
export interface FoundationProofSource {
  ein: string;
  /** The legal name on the filing. */
  name: string;
  /** The public URL the XML was fetched from; it is the citation. */
  xmlUrl: string;
  summary: Form990PfSummary;
  grants: Form990PfGrant[];
}

export interface ProofGrant {
  recipientName: string;
  amount: number;
  state: string | null;
  purpose: string | null;
}

export interface FoundationProof {
  ein: string;
  name: string;
  fiscalYear: number | null;
  grantCount: number;
  totalGiving: number;
  medianGrant: number | null;
  minGrant: number | null;
  maxGrant: number | null;
  /** Grants paid to recipients in a state the org operates in. */
  sameStateCount: number;
  /** The state abbreviations the same-state grants landed in. */
  sameStates: string[];
  /** Grants whose stated purpose overlaps the org's program areas. */
  purposeHits: ProofGrant[];
  /** Up to three grants worth naming: same state first, then purpose hits, then largest. */
  examples: ProofGrant[];
  citation: PhilV3Citation;
}

const STATE_NAMES: Record<string, string> = {
  AL: 'alabama',
  AK: 'alaska',
  AZ: 'arizona',
  AR: 'arkansas',
  CA: 'california',
  CO: 'colorado',
  CT: 'connecticut',
  DE: 'delaware',
  DC: 'district of columbia',
  FL: 'florida',
  GA: 'georgia',
  HI: 'hawaii',
  ID: 'idaho',
  IL: 'illinois',
  IN: 'indiana',
  IA: 'iowa',
  KS: 'kansas',
  KY: 'kentucky',
  LA: 'louisiana',
  ME: 'maine',
  MD: 'maryland',
  MA: 'massachusetts',
  MI: 'michigan',
  MN: 'minnesota',
  MS: 'mississippi',
  MO: 'missouri',
  MT: 'montana',
  NE: 'nebraska',
  NV: 'nevada',
  NH: 'new hampshire',
  NJ: 'new jersey',
  NM: 'new mexico',
  NY: 'new york',
  NC: 'north carolina',
  ND: 'north dakota',
  OH: 'ohio',
  OK: 'oklahoma',
  OR: 'oregon',
  PA: 'pennsylvania',
  RI: 'rhode island',
  SC: 'south carolina',
  SD: 'south dakota',
  TN: 'tennessee',
  TX: 'texas',
  UT: 'utah',
  VT: 'vermont',
  VA: 'virginia',
  WA: 'washington',
  WV: 'west virginia',
  WI: 'wisconsin',
  WY: 'wyoming',
  PR: 'puerto rico',
};

/**
 * The states an org's geography phrases name, as abbreviations. "los angeles
 * county, california" yields CA; a phrase naming no state yields nothing, and
 * an empty result means unknown, never "everywhere".
 */
export function statesFromGeographies(geographies: readonly string[]): string[] {
  const out = new Set<string>();
  for (const phrase of geographies) {
    const p = phrase.toLowerCase();
    for (const [abbr, full] of Object.entries(STATE_NAMES)) {
      if (p.includes(full)) out.add(abbr);
      else if (new RegExp(`(^|[\\s,])${abbr.toLowerCase()}($|[\\s,])`).test(p)) out.add(abbr);
    }
  }
  return [...out];
}

function words(text: string | null | undefined): Set<string> {
  return new Set(
    (text ?? '')
      .toLowerCase()
      .replace(/[^a-z0-9\s]/g, ' ')
      .split(/\s+/)
      .filter((w) => w.length > 3),
  );
}

/** A grant purpose overlaps a program area when they share a substantive word. */
export function purposeOverlaps(
  purpose: string | null | undefined,
  programAreas: readonly string[],
): boolean {
  if (!purpose) return false;
  const p = words(purpose);
  for (const area of programAreas) {
    for (const w of words(area)) if (p.has(w)) return true;
  }
  return false;
}

function toProofGrant(g: Form990PfGrant): ProofGrant {
  return {
    recipientName: g.recipientName,
    amount: g.amount,
    state: g.recipientState ? g.recipientState.toUpperCase() : null,
    purpose: g.purpose ?? null,
  };
}

/** Build the proof for one funder against one org. */
export function buildFoundationProof(
  source: FoundationProofSource,
  org: OrgFitProfile,
): FoundationProof {
  const agg = deriveFoundationAggregates(source.grants);
  const orgStates = new Set(statesFromGeographies(org.geographies));
  const grants = source.grants.map(toProofGrant);
  const sameState = grants.filter((g) => g.state !== null && orgStates.has(g.state));
  const purposeHits = grants.filter((g) => purposeOverlaps(g.purpose, org.programAreas));
  const byAmount = [...grants].sort((a, b) => b.amount - a.amount);
  const examples: ProofGrant[] = [];
  const seen = new Set<string>();
  for (const g of [...sameState, ...purposeHits, ...byAmount]) {
    const key = `${g.recipientName}|${g.amount}`;
    if (seen.has(key)) continue;
    seen.add(key);
    examples.push(g);
    if (examples.length >= 3) break;
  }
  return {
    ein: source.ein,
    name: source.name,
    fiscalYear: source.summary.taxYear,
    grantCount: agg.grantCount,
    totalGiving: agg.totalGiving,
    medianGrant: agg.medianGrantAmount,
    minGrant: agg.minGrantAmount,
    maxGrant: agg.maxGrantAmount,
    sameStateCount: sameState.length,
    sameStates: [...new Set(sameState.map((g) => g.state as string))],
    purposeHits: purposeHits.slice(0, 5),
    examples,
    citation: {
      kind: 'web',
      sourceId: `990pf:${source.ein}:${source.summary.taxYear ?? 'latest'}`,
      url: source.xmlUrl,
      title: `${source.name} Form 990-PF${source.summary.taxYear ? ` (${source.summary.taxYear})` : ''}`,
    },
  };
}

/**
 * Fold the proof into the facts the ladder scores. The filing beats the page
 * for award size (real amounts paid, not a stated range) and fills geography
 * and focus only where the page said nothing.
 */
export function proofToFacts(base: CandidateFacts, proof: FoundationProof): CandidateFacts {
  const agg = { min: proof.minGrant, max: proof.maxGrant };
  const geographies =
    base.geographies.length > 0
      ? base.geographies
      : proof.sameStates.map((s) => STATE_NAMES[s] ?? s);
  return {
    ...base,
    amountMin: agg.min ?? base.amountMin,
    amountMax: agg.max ?? base.amountMax,
    geographies,
  };
}

function money(n: number): string {
  return `$${Math.round(n).toLocaleString('en-US')}`;
}

/** One line for the pick block: what the filing shows, with an example. */
export function renderProofLine(proof: FoundationProof): string {
  const year = proof.fiscalYear ? `${proof.fiscalYear} ` : '';
  const head =
    `Its ${year}990-PF lists ${proof.grantCount} grant${proof.grantCount === 1 ? '' : 's'}` +
    (proof.medianGrant !== null ? `, median ${money(proof.medianGrant)}` : '') +
    '.';
  const state =
    proof.sameStateCount > 0
      ? ` ${proof.sameStateCount} went to ${proof.sameStates.map((s) => STATE_NAMES[s] ?? s).join(' and ')} organizations.`
      : '';
  const ex = proof.examples[0];
  const example = ex
    ? ` For example ${ex.recipientName} (${money(ex.amount)}${ex.purpose ? `, ${ex.purpose.slice(0, 60)}` : ''}).`
    : '';
  return `${head}${state}${example}`;
}

/** The signal sentence scoreCandidate adds when the filing backs the fit. */
export function proofSignal(proof: FoundationProof): string | null {
  if (proof.sameStateCount > 0 && proof.purposeHits.length > 0) {
    return `has paid ${proof.sameStateCount} grants in your state, several for work like yours, per its own 990-PF`;
  }
  if (proof.sameStateCount > 0) {
    return `has paid ${proof.sameStateCount} grants to organizations in your state, per its own 990-PF`;
  }
  if (proof.purposeHits.length > 0) {
    return `has funded work like yours before, per its own 990-PF`;
  }
  return null;
}
