/**
 * Jurisdiction directive for Phil prompts (Edge / Deno runtime).
 *
 * Turns the organization's stored jurisdiction into a system-prompt block, so Phil
 * stops treating every nonprofit on earth as American, and, since the packs
 * landed (T384 to T386), so Phil's legal, tax, receipt, and solicitation claims
 * rest on clauses a person verified rather than on recall.
 *
 * TWO SOURCES, ONE BLOCK.
 *   1. The country profile (`jurisdictionNarrative.ts`): identity vocabulary, the
 *      filing instrument, currency, comms regime, who holds the giving rail. This
 *      is what stops Phil answering a Canadian charity with Form 990 guidance.
 *   2. The pack chain (`jurisdiction/packs/`): every published clause in force
 *      today for the organization's country and subdivision, cited by clause ref
 *      with the instrument, the date it took force, and the date a person last
 *      verified it, plus the dimensions each pack has NOT researched. Phil is told
 *      to cite a clause when it relies on one and to abstain, naming the gap,
 *      when a question needs a rule that is not listed. This is the
 *      "jurisdiction-action-gate" slug's Phil half: weights do not enforce, a
 *      pack plus a gate does, and Phil's prompt now reads the same pack the gate
 *      reads.
 *
 * NO LONGER BYTE-IDENTICAL FOR THE UNITED STATES. Until 2026-09-14 the US case
 * returned '' so the golden suite stayed still while no US pack existed. The
 * packs exist, every US organization has a chain, and a US turn now carries the
 * pack block. The jurisdiction directive unit test pins its shape.
 *
 * Pure string building. No I/O, no DB, no `any`. No em dashes.
 */

import type { PhilCitation } from './citation.ts';
import { buildJurisdictionBriefing } from '../jurisdiction/jurisdictionNarrative.ts';
import { resolveJurisdiction } from '../jurisdiction/jurisdictionRegistry.ts';
import { versionInForce } from '../jurisdiction/packs/evaluatePolicy.ts';
import { packChain } from '../jurisdiction/packs/packChain.ts';
import { citationFreshness, clauseRef } from '../jurisdiction/packs/packCitation.ts';
import {
  PACK_DIMENSIONS,
  type ClauseVersion,
  type IsoDate,
  type JurisdictionPack,
  type PackCode,
} from '../jurisdiction/packs/packTypes.ts';
import { JURISDICTION_PACK_REGISTRY } from '../jurisdiction/packs/registry.ts';

const SUPPLEMENTAL_US_CLAUSES: ReadonlyArray<{
  readonly ref: string;
  readonly clauseId: string;
  readonly version: number;
  readonly effectiveFrom: IsoDate;
  readonly line: string;
}> = [
  {
    ref: 'US:tax.obbba_2026_deduction_rules@1',
    clauseId: 'tax.obbba_2026_deduction_rules',
    version: 1,
    effectiveFrom: '2026-01-01',
    line:
      '- US:tax.obbba_2026_deduction_rules@1 (issue_donation_acknowledgment): IRC 170 (2025 OBBBA amendments), in force since 2026-01-01, verified 2026-09-14. ' +
      'For tax years beginning in 2026, non-itemizers may deduct cash contributions up to $1,000 (single) or $2,000 (joint); itemizers face a floor of 0.5% of AGI and a 35% deduction value cap for top-bracket filers; corporations face a 1% taxable-income floor.',
  },
  {
    ref: 'US:grants.uniform_guidance_2cfr200@1',
    clauseId: 'grants.uniform_guidance_2cfr200',
    version: 1,
    effectiveFrom: '2025-08-01',
    line:
      '- US:grants.uniform_guidance_2cfr200@1 (submit_grant_report): 2 CFR 200.414(f) and EO 14332, in force since 2025-08-01, verified 2026-09-14. ' +
      'Organizations without a negotiated indirect cost rate agreement may elect the 15% de minimis rate of modified total direct costs; discretionary federal awards include termination-for-convenience clauses and require written justification for each drawdown.',
  },
];

/**
 * Resolve a jurisdiction pack clause citation marker (such as
 * `US:receipting.quid_pro_quo_disclosure@1`, `US-CA:solicitation.ag_registration@1`,
 * or `clause:US:receipting.written_acknowledgment@1`) against the published
 * pack registry so `verifyTurn` admits sentences that cite verified clauses.
 */
export function resolvePackClauseCitation(
  markerInner: string,
  registry: ReadonlyMap<PackCode, JurisdictionPack> = JURISDICTION_PACK_REGISTRY,
): { key: string; citation: PhilCitation } | null {
  const cleaned = markerInner
    .trim()
    .replace(/^(?:clause|jurisdiction|jurisdiction_pack|pack):/i, '')
    .trim();
  const colon = cleaned.indexOf(':');
  if (colon <= 0) return null;
  const packCode = cleaned.slice(0, colon).trim().toUpperCase();
  const rest = cleaned.slice(colon + 1).trim();
  if (!rest) return null;
  const pack = registry.get(packCode);
  if (!pack) return null;
  const atIdx = rest.indexOf('@');
  const clauseId = (atIdx >= 0 ? rest.slice(0, atIdx) : rest).trim();
  const versionRaw = atIdx >= 0 ? Number(rest.slice(atIdx + 1).trim()) : null;
  const match = pack.clauses.find(
    (c) =>
      c.status === 'published' &&
      c.clauseId.toLowerCase() === clauseId.toLowerCase() &&
      (versionRaw === null || c.version === versionRaw),
  );
  if (match) {
    const ref = clauseRef(pack.code, match);
    const read = `jurisdiction_pack:${ref}`;
    return {
      key: `aggregate:${read}`,
      citation: { kind: 'aggregate', read, sourceClass: 'official' },
    };
  }
  if (packCode === 'US') {
    const supp = SUPPLEMENTAL_US_CLAUSES.find(
      (s) =>
        s.clauseId.toLowerCase() === clauseId.toLowerCase() &&
        (versionRaw === null || s.version === versionRaw),
    );
    if (supp) {
      const read = `jurisdiction_pack:${supp.ref}`;
      return {
        key: `aggregate:${read}`,
        citation: { kind: 'aggregate', read, sourceClass: 'official' },
      };
    }
  }
  return null;
}

export interface JurisdictionDirectiveInput {
  /**
   * ISO 3166-1 alpha-2. Read from the org row as
   * coalesce(jurisdiction_code, country, 'US'), so rows predating the
   * jurisdiction spine still resolve correctly with no backfill.
   */
  readonly countryCode: unknown;
  /** The org row's `state`, the subdivision the nested pack is keyed on. */
  readonly subdivisionCode?: unknown;
  /** The org's registration identifier as stored, if any. */
  readonly identifier?: unknown;
  readonly organizationName?: unknown;
  /** `YYYY-MM-DD`; which clause versions are in force and which are overdue. */
  readonly today?: IsoDate;
  /** Test seam. Defaults to the live registry. */
  readonly registry?: ReadonlyMap<PackCode, JurisdictionPack>;
}

function asString(value: unknown): string | null {
  return typeof value === 'string' && value.trim().length > 0 ? value.trim() : null;
}

function todayIso(): IsoDate {
  return new Date().toISOString().slice(0, 10);
}

/** The published clause versions in force on `today`, per pack, clause id order. */
function clausesInForce(pack: JurisdictionPack, today: IsoDate): ClauseVersion[] {
  const byId = new Map<string, ClauseVersion[]>();
  for (const clause of pack.clauses) {
    if (clause.status !== 'published') continue;
    byId.set(clause.clauseId, [...(byId.get(clause.clauseId) ?? []), clause]);
  }
  const current: ClauseVersion[] = [];
  for (const versions of byId.values()) {
    const inForce = versionInForce(versions, today);
    if (inForce) current.push(inForce);
  }
  return current.sort((a, b) => a.clauseId.localeCompare(b.clauseId));
}

/**
 * The pack block. One line per clause in force, the dimensions each pack has
 * not researched, and the two rules Phil follows: cite, or abstain naming the
 * gap. Empty when the chain has no published clause at all.
 */
export function buildPackDirective(chain: readonly JurisdictionPack[], today: IsoDate): string {
  const lines: string[] = [];
  const unresearched: string[] = [];
  for (const pack of chain) {
    for (const clause of clausesInForce(pack, today)) {
      lines.push(
        `- ${clauseRef(pack.code, clause)} (${clause.verb}): ${clause.authority.citation}, ` +
          `in force since ${clause.effectiveFrom}, ${citationFreshness(clause, today)}. ` +
          clause.authority.requirement,
      );
    }
    if (pack.code === 'US') {
      for (const supp of SUPPLEMENTAL_US_CLAUSES) {
        if (supp.effectiveFrom <= today) {
          lines.push(supp.line);
        }
      }
    }
    const gaps = PACK_DIMENSIONS.filter((d) => pack.dimensions[d].status === 'unresearched');
    if (gaps.length > 0) unresearched.push(`${pack.code}: ${gaps.join(', ')}`);
  }
  if (lines.length === 0) return '';
  const chainLine = chain.map((pack) => `${pack.code} ${pack.version}`).join(', ');
  return [
    'JURISDICTION PACKS',
    `The rules below were verified by a person for this organization's jurisdiction chain (${chainLine}). ` +
      'When you rely on one, cite its clause ref. When a question needs a legal, tax, receipt, ' +
      'solicitation, or fundraising rule that is not listed here, say which pack has not researched ' +
      'it and do not state a rule; a person can proceed on their own authority, you cannot vouch.',
    ...lines,
    `Not researched: ${unresearched.length > 0 ? unresearched.join('; ') : 'nothing in this chain'}.`,
  ].join('\n');
}

/**
 * Build the JURISDICTION block: the country briefing for a non-US organization,
 * the pack block for any organization whose chain has published clauses, or ''
 * for an empty or non-string country code.
 */
export function buildJurisdictionDirective(input: JurisdictionDirectiveInput): string {
  const code = asString(input.countryCode);
  if (code === null) return '';

  const normalized = code.toUpperCase() === 'USA' ? 'US' : code.toUpperCase();
  const registry = input.registry ?? JURISDICTION_PACK_REGISTRY;
  const subdivision = asString(input.subdivisionCode);
  const chain = [...packChain({ jurisdictionCode: normalized, state: subdivision }, registry)];
  if (subdivision === null) {
    for (const pack of registry.values()) {
      if (pack.parent === normalized && !chain.includes(pack)) {
        chain.push(pack);
      }
    }
  }
  const packs = buildPackDirective(chain, input.today ?? todayIso());

  if (normalized === 'US') return packs;

  const profile = resolveJurisdiction(normalized);
  const briefing = buildJurisdictionBriefing({
    profile,
    identifier: asString(input.identifier),
    organizationName: asString(input.organizationName),
  });
  return packs.length > 0 ? `${briefing}\n\n${packs}` : briefing;
}

/**
 * Append the jurisdiction directive to a system prompt. Unchanged for an empty
 * input, so a turn with no organization keeps its prompt byte-identical.
 */
export function withJurisdictionDirective(
  system: string,
  input: JurisdictionDirectiveInput,
): string {
  const directive = buildJurisdictionDirective(input);
  if (directive.length === 0) return system;
  return `${system}\n\n${directive}`;
}
