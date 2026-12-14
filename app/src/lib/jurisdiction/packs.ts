/**
 * The jurisdiction packs, read from the browser.
 *
 * The server evaluates policy (`supabase/functions/_shared/jurisdiction/packs/`);
 * this module only PRINTS what governs an organization. It reads the generated
 * pack rows, derives the same chain the evaluator derives (country, then the
 * subdivision the org's `state` names), and answers the questions the
 * compliance tab asks: which rules are in force today, which are overdue for a
 * human review, what each pack has not researched, and what changed and why.
 *
 * Time is first-class here as it is on the server. A rule is not "the rule"; it
 * is a version of one, in force for a window, verified on a date, due for review
 * on another. Every answer takes `today` so a test can ask about any day.
 *
 * Nothing here decides whether an action may run. A rule listed as in force is
 * a citation, not a permission; the gate that permits lives server-side.
 */

import { JURISDICTION_PACKS } from './jurisdictionPacks.generated';
import { orgLocalDate } from '@lib/orgLocalDate';

export type ClientPackDimension =
  | 'identity'
  | 'entityTypes'
  | 'filing'
  | 'receipting'
  | 'solicitation'
  | 'comms'
  | 'fundraisingRestrictions'
  | 'money'
  | 'taxonomy'
  | 'connectors'
  | 'residency';

export type ClientPackCoverage = 'covered' | 'unresearched' | 'not_applicable';

/** One published clause version as a display row. Shape emitted by the generator. */
export interface ClientPackRule {
  /** `US-FL:receipting.registration_statement@1`: pack, clause id, version. */
  readonly ref: string;
  readonly version: number;
  readonly verb: string;
  readonly citation: string;
  readonly requirement: string;
  /** What the action must carry for this rule to pass, as sentences. */
  readonly needs: readonly string[];
  readonly url: string | null;
  readonly effectiveFrom: string;
  readonly effectiveTo: string | null;
  readonly verifiedAt: string;
  readonly verifiedBy: string;
  readonly reviewBy: string;
  readonly supersedes: number | null;
  readonly changeReason: string | null;
  readonly changeKind: string | null;
}

export interface ClientPack {
  readonly code: string;
  readonly parent: string | null;
  readonly name: string;
  readonly version: string;
  readonly subdivisionPattern: string | null;
  readonly dimensions: Readonly<Record<ClientPackDimension, ClientPackCoverage>>;
  /** Organization facts the rules read: an org_assertions field_key and its label. */
  readonly facts: readonly { readonly key: string; readonly label: string }[];
  readonly rules: readonly ClientPackRule[];
}

/** The governed verbs, in words. An unknown verb prints as itself, never as nothing. */
const VERB_LABELS: Readonly<Record<string, string>> = {
  issue_donation_acknowledgment: 'issuing a donation acknowledgment',
  send_solicitation: 'sending a solicitation',
  publish_public_field: 'publishing to the public profile',
  run_raffle: 'running a raffle',
  file_annual_return: 'filing the annual return',
  record_gift_aid_declaration: 'recording a Gift Aid declaration',
};

const DIMENSION_LABELS: Readonly<Record<ClientPackDimension, string>> = {
  identity: 'identity',
  entityTypes: 'entity types',
  filing: 'filing',
  receipting: 'receipting',
  solicitation: 'solicitation',
  comms: 'communications rules',
  fundraisingRestrictions: 'fundraising restrictions such as raffles',
  money: 'money and currency',
  taxonomy: 'cause taxonomy',
  connectors: 'books and bank connectors',
  residency: 'data residency',
};

export function verbLabel(verb: string): string {
  return VERB_LABELS[verb] ?? verb;
}

export interface ClientChainInput {
  /** The org's `jurisdiction_code`, an ISO 3166-1 alpha-2 country. */
  readonly jurisdictionCode: string | null | undefined;
  /** The org's `state`. Case and padding are tolerated. */
  readonly state: string | null | undefined;
}

/** Where a rule version sits relative to a day. */
export type RuleTiming = 'in_force' | 'upcoming' | 'expired';

/** Whether our knowledge of a rule is current. Never "verified": a person re-checks it. */
export type RuleFreshness = 'current' | 'review_overdue';

/** One rule as the card shows it: the row plus the two clocks read against today. */
export interface RuleView {
  readonly rule: ClientPackRule;
  readonly packName: string;
  readonly timing: RuleTiming;
  readonly freshness: RuleFreshness;
}

/** One organization fact a pack's rules read, with its label and the pack that asks. */
export interface FactAsk {
  readonly key: string;
  readonly label: string;
  readonly pack: string;
}

const BY_CODE: ReadonlyMap<string, ClientPack> = new Map(
  JURISDICTION_PACKS.map((pack) => [pack.code, pack]),
);

function normalise(value: string | null | undefined): string {
  return (value ?? '').trim().toUpperCase();
}

/** Today as YYYY-MM-DD in the org timezone, or the browser timezone when the org has none. */
export function todayIso(now: Date = new Date()): string {
  return orgLocalDate(now);
}

/**
 * The packs that govern this org, parent first: `[US, US-FL]`. Mirrors
 * `packChain` on the server: a state that does not fit the country's
 * subdivision pattern stops the chain at the country; an unknown country is an
 * empty chain, which the card reads as "no pack yet", never as "no rules".
 */
export function clientPackChain(
  input: ClientChainInput,
  registry: ReadonlyMap<string, ClientPack> = BY_CODE,
): ClientPack[] {
  const country = normalise(input.jurisdictionCode);
  if (!/^[A-Z]{2}$/.test(country)) return [];
  const base = registry.get(country);
  if (!base) return [];
  const chain = [base];
  const state = normalise(input.state);
  const pattern = base.subdivisionPattern;
  if (pattern !== null && state.length > 0 && new RegExp(pattern).test(state)) {
    const overlay = registry.get(`${country}-${state}`);
    if (overlay && overlay.parent === base.code) chain.push(overlay);
  }
  return chain;
}

/** The most specific code in a chain, the one the server stamps on a decision. */
export function mostSpecificClientCode(chain: readonly ClientPack[]): string | null {
  return chain.length === 0 ? null : chain[chain.length - 1].code;
}

export function ruleTiming(rule: ClientPackRule, today: string): RuleTiming {
  if (rule.effectiveFrom > today) return 'upcoming';
  if (rule.effectiveTo !== null && rule.effectiveTo <= today) return 'expired';
  return 'in_force';
}

/** Same reading as `citationFreshness` on the server: past `reviewBy` is overdue. */
export function ruleFreshness(rule: ClientPackRule, today: string): RuleFreshness {
  return rule.reviewBy < today ? 'review_overdue' : 'current';
}

function view(pack: ClientPack, rule: ClientPackRule, today: string): RuleView {
  return {
    rule,
    packName: pack.name,
    timing: ruleTiming(rule, today),
    freshness: ruleFreshness(rule, today),
  };
}

/** Every published rule in the chain, read against today, parent pack first. */
export function chainRules(chain: readonly ClientPack[], today: string): RuleView[] {
  return chain.flatMap((pack) => pack.rules.map((rule) => view(pack, rule, today)));
}

/** The rules a person is bound by today. Upcoming and expired versions are left out. */
export function rulesInForce(chain: readonly ClientPack[], today: string): RuleView[] {
  return chainRules(chain, today).filter((entry) => entry.timing === 'in_force');
}

/** Rules whose next human review is past due. They still bind; our reading of them is stale. */
export function rulesReviewOverdue(chain: readonly ClientPack[], today: string): RuleView[] {
  return rulesInForce(chain, today).filter((entry) => entry.freshness === 'review_overdue');
}

/** What one pack has not researched, as sentences, in dimension order. */
export function packGaps(pack: ClientPack): string[] {
  return (Object.keys(DIMENSION_LABELS) as ClientPackDimension[])
    .filter((dimension) => pack.dimensions[dimension] === 'unresearched')
    .map(
      (dimension) =>
        `${pack.name} (${pack.code}) has not researched ${DIMENSION_LABELS[dimension]}.`,
    );
}

/** What the chain has not researched, as sentences. Empty means every dimension is settled. */
export function chainGaps(chain: readonly ClientPack[]): string[] {
  return chain.flatMap(packGaps);
}

/**
 * What changed and why: every rule version that replaced an earlier one, newest
 * first. A `correction` means we were wrong and the world did not change; the
 * other kinds name a change in the world. An empty list means no rule in the
 * chain has ever been superseded, which is what a young pack looks like.
 */
export function ruleChanges(chain: readonly ClientPack[], today: string): RuleView[] {
  return chainRules(chain, today)
    .filter((entry) => entry.rule.supersedes !== null)
    .sort((a, b) => b.rule.effectiveFrom.localeCompare(a.rule.effectiveFrom));
}

/** The organization facts the chain's rules read, deduplicated by key. */
export function chainFactAsks(chain: readonly ClientPack[]): FactAsk[] {
  const seen = new Map<string, FactAsk>();
  for (const pack of chain) {
    for (const fact of pack.facts) {
      if (!seen.has(fact.key)) seen.set(fact.key, { ...fact, pack: pack.code });
    }
  }
  return [...seen.values()];
}

/** The names in the chain as one phrase: `United States (federal) and Florida`. */
export function chainLabel(chain: readonly ClientPack[]): string {
  const names = chain.map((pack) => pack.name);
  if (names.length <= 1) return names[0] ?? '';
  return `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`;
}
