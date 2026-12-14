/**
 * What a live grant scan is grounded IN (Edge / Deno runtime). Pure; no I/O.
 *
 * The scan needs two things from the org before it can search: lines describing the
 * work, and a citation naming where that description came from. Until now both came
 * only from the Mission Ledger, and `grant_live_scan` abstained outright when the
 * ledger was empty.
 *
 * MEASURED ON PROD 2026-08-19, which is why this module exists: **2 of 629
 * organizations have a `nonprofit_mission` row**, and the same 2 have pillars. So the
 * live discovery lane abstained for 627 of 629 workspaces. The abstain copy asked the
 * user to go set up a mission profile first, which is a real setup step but a terrible
 * answer to "find grants for us" when the workspace already holds a description of the
 * organization. On the same read: `description` is populated on 629 of 629,
 * `website_url` on 619, `city` + `state` on 613, `ntee_code` on 321.
 *
 * So the ledger stays the PREFERRED grounding (it is richer, human-reviewed, and
 * carries a `ledger` citation), and the org record is the fallback rather than the
 * lane going dark. When neither carries usable text the skill still abstains: this
 * widens what can be grounded, never what can be asserted.
 *
 * Both query builders (the broad sweep in `grantLiveScan.ts` and the funder
 * enumeration in `grantFunderEnumeration.io.ts`) consume `queryLines` from here, so
 * the two prompts cannot drift on what the org is.
 *
 * No `any`. No em dashes.
 */

import type { PhilV3Citation } from '../citation.ts';
import type { LedgerSnapshot, OrgRecordSnapshot } from './grantSearch.port.ts';

/** How many program pillars are worth putting in a search prompt. */
const MAX_PILLAR_LINES = 3;

/** Bound on any single grounding line, so one long description cannot dominate. */
const GROUNDING_LINE_MAX = 600;

/**
 * The org, as the scan describes it to a search model, plus the citation that proves
 * where the description came from.
 */
export interface ScanGrounding {
  /** Which record grounded this scan. Surfaced in telemetry and in the tests. */
  readonly source: 'ledger' | 'org_record';
  /** User-visible phrase for the org, e.g. "your mission serving youth in Pasadena". */
  readonly label: string;
  /** Grounding lines prepended to the search prompt. Never empty. */
  readonly queryLines: readonly string[];
  /** The driver citation. Null only when the source row carries no citable id. */
  readonly citation: PhilV3Citation | null;
}

/** Trim and bound a candidate line; '' when there is nothing usable. */
function line(value: string | null | undefined): string {
  const trimmed = typeof value === 'string' ? value.trim() : '';
  return trimmed.length > GROUNDING_LINE_MAX ? trimmed.slice(0, GROUNDING_LINE_MAX) : trimmed;
}

/**
 * Ground the scan in the Mission Ledger. Null when the ledger has neither a mission
 * row nor a pillar carrying text, which is the caller's cue to try the fallback.
 *
 * This is the behavior that shipped 2026-08-13, moved here verbatim so the preferred
 * path is unchanged by the fallback arriving beside it.
 */
export function groundingFromLedger(ledger: LedgerSnapshot): ScanGrounding | null {
  const lines: string[] = [];
  const mission = ledger.mission;
  const statement = line(mission?.missionStatement);
  const population = line(mission?.primaryPopulation);
  const scope = line(mission?.geographicScope);
  if (statement) lines.push(`Mission: ${statement}`);
  if (population) lines.push(`Primary population served: ${population}`);
  if (scope) lines.push(`Geographic scope: ${scope}`);
  const pillars = ledger.pillars
    .map((pillar) => line(pillar.description))
    .filter((description) => description.length > 0)
    .slice(0, MAX_PILLAR_LINES);
  if (pillars.length > 0) lines.push(`Program pillars: ${pillars.join('; ')}`);
  if (lines.length === 0) return null;

  const label =
    population && scope
      ? `your mission serving ${population} in ${scope}`
      : population
        ? `your mission serving ${population}`
        : scope
          ? `your work in ${scope}`
          : 'your organization';

  const firstPillar = ledger.pillars[0];
  const citation: PhilV3Citation | null = mission
    ? { kind: 'ledger', table: 'nonprofit_mission', rowId: mission.rowId }
    : firstPillar
      ? { kind: 'ledger', table: 'nonprofit_pillars', rowId: firstPillar.rowId }
      : null;

  return { source: 'ledger', label, queryLines: lines, citation };
}

/**
 * Ground the scan in the org's own `nonprofits` row. Null when the record carries no
 * usable descriptive text, which keeps abstain-over-fabricate intact: a name and a
 * city alone would produce a search for nothing in particular, and a confident answer
 * built on that is worse than saying the workspace does not describe the work yet.
 *
 * Field preference matches what prod actually holds rather than what reads best:
 * `mission_statement` first when present (320/629), else `description` (629/629).
 * `tagline` is deliberately NOT a grounding source (2/629, and a slogan is not a
 * description of programs), though it is still fine for the corpus lane's `FitDriver`.
 *
 * Website and location are attached when present because they are the difference
 * between a generic sweep and a useful one: the geography decides which regional
 * funders are reachable at all, and the website lets the search model read the real
 * programs instead of inferring them from a category code.
 */
export function groundingFromOrgRecord(org: OrgRecordSnapshot): ScanGrounding | null {
  const statement = line(org.missionStatement);
  const description = line(org.description);
  const primary = statement || description;
  if (!primary) return null;

  const lines: string[] = [`Organization: ${org.name}`];
  lines.push(statement ? `Mission: ${statement}` : `What it does: ${description}`);
  // Only when it is a SECOND source of text, never the same sentence twice.
  if (statement && description && description !== statement) {
    lines.push(`What it does: ${description}`);
  }

  const city = line(org.city);
  const state = line(org.state);
  const place = city && state ? `${city}, ${state}` : city || state;
  if (place) lines.push(`Location: ${place}`);
  const website = line(org.websiteUrl);
  if (website) lines.push(`Website: ${website}`);
  const ntee = line(org.nteeCode);
  if (ntee) lines.push(`NTEE code: ${ntee}`);

  return {
    source: 'org_record',
    label: place ? `your work in ${place}` : 'your organization',
    queryLines: lines,
    citation: {
      kind: 'nonprofit',
      nonprofitId: org.rowId,
      field: statement ? 'mission_statement' : 'description',
    },
  };
}

/**
 * Resolve the grounding: ledger first, org record second, null when neither describes
 * the work. Pure, so the skill's I/O (which record to read, and when) stays in the
 * skill and the precedence rule stays testable on its own.
 */
export function resolveScanGrounding(
  ledger: LedgerSnapshot,
  orgRecord: OrgRecordSnapshot | null,
): ScanGrounding | null {
  return groundingFromLedger(ledger) ?? (orgRecord ? groundingFromOrgRecord(orgRecord) : null);
}
