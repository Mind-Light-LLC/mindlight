/**
 * Day-one five-object coverage. Pure. No DB.
 *
 * Completeness on day one is identity, programs, money, grants, and knowledge.
 * Extra snapshot entity classes (campaigns, events, donations, team, funders)
 * may be loaded later; they are not required here.
 *
 * States:
 *   loaded  we queried and have confirming rows
 *   empty   we queried, got none, and that is an honest confirmed miss
 *   gap     we did not query, the query failed, or public evidence exists
 *           that the empty array would mis-state (990 programs, unconnected books)
 *
 * Honesty: a money gap is "not connected", never a fabricated $0. A programs
 * gap does not read as "you have no programs" when a 990 listed some.
 */

import { isEntityLoaded, type WorldModelSnapshot } from './snapshot.ts';

export const DAY_ONE_OBJECTS = ['identity', 'programs', 'money', 'grants', 'knowledge'] as const;

export type DayOneObject = (typeof DAY_ONE_OBJECTS)[number];

export type DayOneState = 'loaded' | 'empty' | 'gap';

export type DayOneObjectRecord = {
  state: DayOneState;
  /** User-facing framing. Empty when sibling context already names the object. */
  framing: string;
};

export type DayOneCoverage = Record<DayOneObject, DayOneObjectRecord>;

export type DayOneHints = {
  /** A financial-category connector is connected (QBO, Plaid, ...). */
  booksConnected: boolean;
  /** Mission Ledger snippets (or owned files) are present. */
  knowledgePresent: boolean;
  /** Public 990 / website listed programs (boolean or names). */
  publicListedPrograms: boolean | readonly string[];
};

/** Spend-gap abstain: books are not connected; never invent a figure. */
export const DAY_ONE_MONEY_GAP_TEXT = 'Books are not connected. I will not invent a spend figure.';

/** 990 listed programs that are not confirmed workspace rows. */
export const DAY_ONE_PROGRAMS_990_GAP_TEXT =
  'Public 990 listed programs that are not yet confirmed in the workspace.';

const PROGRAMS_EMPTY_TEXT = 'No programs confirmed in the workspace yet.';
const PROGRAMS_UNLOADED_TEXT = 'Programs have not been loaded.';
const MONEY_LOADED_TEXT = 'Financial transaction data is loaded for this organization.';
const MONEY_EMPTY_TEXT = 'Books are connected. No transactions are on record yet.';
const MONEY_GAP_TEXT = 'Books are not connected.';
const GRANTS_EMPTY_TEXT = 'No open grant applications on record.';
const GRANTS_UNLOADED_TEXT = 'Grant applications have not been loaded.';
const KNOWLEDGE_GAP_TEXT =
  'Knowledge is a gap. Mission, last grant, or a budget have not been added yet.';
const IDENTITY_GAP_TEXT = 'Identity is a gap.';

export function hasPublicListedPrograms(listed: boolean | readonly string[] | undefined): boolean {
  if (listed === true) return true;
  if (!Array.isArray(listed)) return false;
  return listed.some((name) => typeof name === 'string' && name.trim().length > 0);
}

/** True when live 990 fields indicate the filing listed program activity. */
export function public990ListsPrograms(input: {
  taxForm990Url?: string | null;
  compliance990Url?: string | null;
  programExpensePercent?: number | null;
  listedNames?: readonly string[];
}): boolean {
  if (hasPublicListedPrograms(input.listedNames)) return true;
  if ((input.taxForm990Url ?? '').trim().length > 0) return true;
  if ((input.compliance990Url ?? '').trim().length > 0) return true;
  const pct = input.programExpensePercent;
  return typeof pct === 'number' && Number.isFinite(pct) && pct > 0;
}

function identityRecord(snapshot: WorldModelSnapshot): DayOneObjectRecord {
  const loaded = isEntityLoaded(snapshot, 'organization') && snapshot.organization !== null;
  if (loaded) return { state: 'loaded', framing: '' };
  return { state: 'gap', framing: IDENTITY_GAP_TEXT };
}

function programsRecord(snapshot: WorldModelSnapshot, listed: boolean): DayOneObjectRecord {
  const queried = isEntityLoaded(snapshot, 'programs');
  const count = snapshot.programs.length;
  if (queried && count > 0) return { state: 'loaded', framing: '' };
  if (listed) return { state: 'gap', framing: DAY_ONE_PROGRAMS_990_GAP_TEXT };
  if (queried && count === 0) return { state: 'empty', framing: PROGRAMS_EMPTY_TEXT };
  return { state: 'gap', framing: PROGRAMS_UNLOADED_TEXT };
}

function moneyRecord(snapshot: WorldModelSnapshot, booksConnected: boolean): DayOneObjectRecord {
  const queried = isEntityLoaded(snapshot, 'financial_transactions');
  const count = snapshot.financialTransactions.length;
  if (queried && count > 0) return { state: 'loaded', framing: MONEY_LOADED_TEXT };
  if (queried && count === 0 && booksConnected) {
    return { state: 'empty', framing: MONEY_EMPTY_TEXT };
  }
  return { state: 'gap', framing: MONEY_GAP_TEXT };
}

function grantsRecord(snapshot: WorldModelSnapshot): DayOneObjectRecord {
  const queried = isEntityLoaded(snapshot, 'grant_applications');
  const count = snapshot.grantApplications.length;
  if (queried && count > 0) return { state: 'loaded', framing: '' };
  if (queried && count === 0) return { state: 'empty', framing: GRANTS_EMPTY_TEXT };
  return { state: 'gap', framing: GRANTS_UNLOADED_TEXT };
}

function knowledgeRecord(knowledgePresent: boolean): DayOneObjectRecord {
  if (knowledgePresent) return { state: 'loaded', framing: '' };
  return { state: 'gap', framing: KNOWLEDGE_GAP_TEXT };
}

/** Assess loaded / empty / gap for the five day-one objects. Pure. */
export function assessDayOneCoverage(args: {
  snapshot: WorldModelSnapshot;
  hints: DayOneHints;
}): DayOneCoverage {
  const listed = hasPublicListedPrograms(args.hints.publicListedPrograms);
  return {
    identity: identityRecord(args.snapshot),
    programs: programsRecord(args.snapshot, listed),
    money: moneyRecord(args.snapshot, args.hints.booksConnected),
    grants: grantsRecord(args.snapshot),
    knowledge: knowledgeRecord(args.hints.knowledgePresent),
  };
}

/** Phil abstains on spend when books are a gap (not connected). */
export function shouldAbstainOnSpend(coverage: DayOneCoverage): boolean {
  return coverage.money.state === 'gap';
}

/**
 * Day-one complete when the five objects are inhabited. Grants may be honest
 * empty (none open). Extra entity classes are ignored.
 */
export function isDayOneComplete(coverage: DayOneCoverage): boolean {
  const grantsOk = coverage.grants.state === 'loaded' || coverage.grants.state === 'empty';
  return (
    coverage.identity.state === 'loaded' &&
    coverage.programs.state === 'loaded' &&
    coverage.money.state === 'loaded' &&
    grantsOk &&
    coverage.knowledge.state === 'loaded'
  );
}

/** Non-empty framing lines for assist rollup / Org Record. Never a $0 figure. */
export function dayOneFramingLines(coverage: DayOneCoverage): string[] {
  const lines: string[] = [];
  for (const object of DAY_ONE_OBJECTS) {
    const framing = coverage[object].framing.trim();
    if (framing.length > 0) lines.push(framing);
  }
  return lines;
}

/** True when copy would claim the org has no programs (forbidden on a 990 gap). */
export function programsFramingLooksEmpty(text: string): boolean {
  const lower = text.toLowerCase();
  if (lower.includes('you have no programs')) return true;
  if (/active programs:\s*0\b/.test(lower)) return true;
  return false;
}

/** True when copy invents a zero dollar spend figure. */
export function moneyFramingLooksZero(text: string): boolean {
  return /\$0\b/.test(text) || /\$0\.00\b/.test(text);
}
