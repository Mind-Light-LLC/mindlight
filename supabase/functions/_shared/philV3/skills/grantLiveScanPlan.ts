/**
 * The live lookup's QUERY PLAN. Pure. No catalog (founder decision 2026-10-05): the
 * org profile becomes at most four lanes (federal via Grants.gov, state and local,
 * community foundations, private foundations); an unscoped lane is left out.
 * No `any`. No em dashes.
 */

import type { LedgerSnapshot, OrgRecordSnapshot } from './grantSearch.port.ts';
import type { ScanGrounding } from './grantScanGrounding.io.ts';
import { buildGrantsGovRequest, type GrantsGovSearchRequest } from './grantsGovSearch.ts';

/** Rows asked of Grants.gov, and the keyword cap (more words narrows it to nothing). */
export const GRANTS_GOV_ROWS = 25;
export const MAX_KEYWORDS = 3;

export type WebLaneId = 'state_local' | 'community' | 'private';
export type LookupLane =
  | { id: WebLaneId; kind: 'web'; userText: string }
  | { id: 'federal'; kind: 'grants_gov'; request: GrantsGovSearchRequest };

/** What the plan knows about the org. Every field may be unknown. */
export interface LookupProfile {
  missionText: string;
  programs: string[];
  population: string | null;
  city: string | null;
  /** Two-letter postal code, when the record names a US state. */
  state: string | null;
  nteeCode: string | null;
  /** Never loaded today; null scores neutral in the ranker. */
  annualBudget: number | null;
}

export interface LookupPlan {
  lanes: LookupLane[];
  keywords: string[];
}

const STATE_NAMES: ReadonlyMap<string, string> = new Map(
  (
    'AL:Alabama|AK:Alaska|AZ:Arizona|AR:Arkansas|CA:California|CO:Colorado|CT:Connecticut|' +
    'DE:Delaware|DC:District of Columbia|FL:Florida|GA:Georgia|HI:Hawaii|ID:Idaho|' +
    'IL:Illinois|IN:Indiana|IA:Iowa|KS:Kansas|KY:Kentucky|LA:Louisiana|ME:Maine|' +
    'MD:Maryland|MA:Massachusetts|MI:Michigan|MN:Minnesota|MS:Mississippi|MO:Missouri|' +
    'MT:Montana|NE:Nebraska|NV:Nevada|NH:New Hampshire|NJ:New Jersey|NM:New Mexico|' +
    'NY:New York|NC:North Carolina|ND:North Dakota|OH:Ohio|OK:Oklahoma|OR:Oregon|' +
    'PA:Pennsylvania|RI:Rhode Island|SC:South Carolina|SD:South Dakota|TN:Tennessee|' +
    'TX:Texas|UT:Utah|VT:Vermont|VA:Virginia|WA:Washington|WV:West Virginia|' +
    'WI:Wisconsin|WY:Wyoming'
  )
    .split('|')
    .map((pair) => pair.split(':') as [string, string]),
);

export function stateName(code: string): string {
  return STATE_NAMES.get(code) ?? code;
}

/** A postal code from "CA", "California", or "Pasadena, California"; longest name first. */
export function resolveState(raw: string | null | undefined): string | null {
  const value = (raw ?? '').trim();
  if (!value) return null;
  if (STATE_NAMES.has(value.toUpperCase())) return value.toUpperCase();
  const byLength = [...STATE_NAMES].sort((a, b) => b[1].length - a[1].length);
  const hit = byLength.find(([, name]) => new RegExp(`\\b${name}\\b`, 'i').test(value));
  return hit ? hit[0] : null;
}

const STOPWORDS = new Set(
  (
    'also and are based community each families family from have help into its more mission ' +
    'nonprofit organization other our people program programs provide provides serve serves ' +
    'serving services support supports that the their these this through with work your'
  ).split(' '),
);

/** Up to MAX_KEYWORDS distinctive words, programs weighted over mission. Deterministic. */
export function extractKeywords(profile: LookupProfile): string[] {
  const counts = new Map<string, number>();
  const add = (source: string, weight: number) => {
    for (const word of source.toLowerCase().match(/[a-z][a-z-]{3,}/g) ?? []) {
      if (!STOPWORDS.has(word)) counts.set(word, (counts.get(word) ?? 0) + weight);
    }
  };
  for (const program of profile.programs) add(program, 2);
  add(profile.population ?? '', 2);
  add(profile.missionText, 1);
  return [...counts.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, MAX_KEYWORDS)
    .map(([word]) => word);
}

/** The profile from what the skill already loaded. Unknowns stay null. */
export function buildLookupProfile(
  ledger: LedgerSnapshot,
  orgRecord: OrgRecordSnapshot | null,
): LookupProfile {
  const mission = ledger.mission;
  return {
    missionText:
      mission?.missionStatement?.trim() ||
      orgRecord?.missionStatement?.trim() ||
      orgRecord?.description?.trim() ||
      '',
    programs: ledger.pillars.flatMap((pillar) => pillar.description?.trim() || []),
    population: mission?.primaryPopulation?.trim() || null,
    city: orgRecord?.city?.trim() || null,
    state: resolveState(orgRecord?.state) ?? resolveState(mission?.geographicScope),
    nteeCode: orgRecord?.nteeCode?.trim() || null,
    annualBudget: null,
  };
}

/** Build the lane plan. Pure and deterministic for a given input. */
export function buildLookupPlan(
  grounding: ScanGrounding,
  profile: LookupProfile,
  todayIso: string,
): LookupPlan {
  const keywords = extractKeywords(profile);
  const lanes: LookupLane[] = [];
  const web = (id: WebLaneId, ask: string) =>
    lanes.push({
      id,
      kind: 'web',
      userText: [
        ...grounding.queryLines,
        ask,
        `Today is ${todayIso}. Only include opportunities whose application page you actually ` +
          'found in the search results, with the deadline as stated on that page (use ' +
          '"Rolling" or "Unknown" when no date is stated; never invent a date).',
      ].join('\n'),
    });

  if (keywords.length > 0) {
    const request = buildGrantsGovRequest({
      keyword: keywords.join(' '),
      nteeCode: profile.nteeCode,
      rows: GRANTS_GOV_ROWS,
    });
    lanes.push({ id: 'federal', kind: 'grants_gov', request });
  }
  const state = profile.state ? stateName(profile.state) : null;
  if (state) {
    const local = profile.city ? ` and local governments in and around ${profile.city}` : '';
    web(
      'state_local',
      `Lane: state and local government. Find currently OPEN grant programs run by ${state} ` +
        `state agencies${local} that a nonprofit like this can apply to.`,
    );
  }
  const place = state && profile.city ? `${profile.city}, ${state}` : (state ?? profile.city);
  if (place) {
    web(
      'community',
      `Lane: community foundations. Find open competitive grant cycles from community ` +
        `foundations serving ${place}.`,
    );
  }
  web(
    'private',
    `Lane: private and corporate foundations. Find ${todayIso.slice(0, 4)} open requests for ` +
      'proposals or open application cycles from private and corporate foundations funding ' +
      `${keywords.length > 0 ? keywords.join(', ') : 'this mission'}.`,
  );
  return { lanes, keywords };
}
