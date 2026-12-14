/**
 * ENUMERATE THEN VERIFY: propose funders by name, then check each one's own page.
 * Pure module (Edge / Deno runtime). No I/O, no `any`, no em dashes.
 *
 * WHY THIS EXISTS, and it is the whole quality gap in the discovery lane.
 *
 * `grantLiveScan` makes ONE grounded web search and asks the web "what grants fit
 * this mission?". That retrieves DOCUMENTS. What a development director needs is a
 * FUNDER ROSTER, and a roster is knowledge rather than a search result. The
 * difference is not subtle. Asked on 2026-08-13 for a South Los Angeles
 * human-services organisation whose ledger mentions urban forestry, the single
 * sweep returned the Fruit Tree Planting Foundation and the Burpee Foundation.
 * Both real, both correctly cited, both nearly useless: the answer that org needed
 * begins with Weingart, Parsons and Ahmanson, and a semantic sweep will not surface
 * those because no page says "grants that fit a South LA human services nonprofit".
 *
 * A hand-run the same day produced twelve defensible funders in about twenty
 * minutes, and the thing that made it work was not more searching. It was searching
 * BY NAME: enumerate the plausible funders for this profile and county first, then
 * open each funder's own guidelines page.
 *
 * THE RULE THAT MAKES THIS AFFORDABLE AND HONEST:
 *
 *     Trust the model for the CANDIDATE LIST. Never for the FACTS.
 *
 * Proposing "check Weingart, Parsons, Ahmanson" is cheap, high recall, and tolerant
 * of error, because every name is then verified against the funder's own page and a
 * name that does not survive costs one fetch. Proposing a DEADLINE is the opposite:
 * a wrong date costs the customer a month. So this module's enumeration output
 * carries names and a reason and NOTHING ELSE. Every fact still comes from the
 * verify pass and still goes through the existing cite-or-strip.
 *
 * That is also why the enumeration call is deliberately NOT a web search. It is a
 * plain model call over latent knowledge, which is what it is good at, and it is
 * bounded so a confused reply cannot fan out into an unbounded number of searches.
 */

import type { ScanGrounding } from './grantScanGrounding.io.ts';

/**
 * Hard bound on how many funders one enumeration may propose.
 *
 * This is a COST bound, not a quality one. Every proposed funder becomes its own
 * grounded web search, so N here is N extra searches per discovery turn. The
 * searches run in parallel so wall clock stays near a single call, but spend does
 * not. Six keeps a turn's search count at seven including the broad sweep.
 */
export const MAX_PROPOSED_FUNDERS = 6;

/** Bound a proposed name so a runaway reply cannot carry a paragraph as a "name". */
const FUNDER_NAME_MAX = 90;
const FUNDER_REASON_MAX = 220;

/** One funder the model believes is worth checking. Names a target, asserts no facts. */
export interface ProposedFunder {
  /** The funder's name as it would appear on their own site. */
  name: string;
  /** One sentence on why this org, used only to shape the verify query and for logs. */
  reason: string;
}

/**
 * The enumeration contract. Note what it REFUSES to ask for: no deadlines, no
 * amounts, no URLs, no eligibility. Asking a model for those without a page in
 * front of it is how a fabricated deadline reaches a director, and the whole
 * point of the verify pass is that those come from the funder's own page.
 */
export const FUNDER_ENUMERATION_INSTRUCTION =
  'You are a grants researcher naming FUNDERS worth checking for one nonprofit. ' +
  'Reply as JSON only, in this exact shape: ' +
  '{"funders":[{"name":string,"reason":string}]}. ' +
  `At most ${MAX_PROPOSED_FUNDERS} funders. Rules: name real, currently operating grantmakers ` +
  'whose stated giving plausibly covers this organisation, favouring the ones that fund its ' +
  'COUNTY and its FIELD rather than nationally famous names. Prefer private and community ' +
  'foundations, which are the hardest for a keyword search to surface, over federal portals. ' +
  'The name must be the funder as written on their own website, with no programme or year ' +
  'appended. reason is one short sentence on why this organisation specifically. ' +
  'Do NOT state deadlines, amounts, URLs, eligibility rules or whether they accept unsolicited ' +
  'applications: you have not read their page yet and every one of those is checked separately. ' +
  'If you cannot name a plausible funder, return an empty array. No prose outside the JSON.';

/** Compose the org profile the enumeration reasons over. Mirrors the sweep's inputs. */
export function buildFunderEnumerationQuery(grounding: ScanGrounding, todayIso: string): string {
  // Same grounding lines the sweep uses, so the roster and the search cannot end up
  // describing two different organizations. See `grantScanGrounding.io.ts`.
  const parts: string[] = [...grounding.queryLines];
  parts.push(
    `Today is ${todayIso}. Name the grantmakers most worth checking for this organisation. ` +
      'Weight local and regional funders in its own geography above national ones, because ' +
      'those are the ones a generic web search never surfaces.',
  );
  return parts.join('\n');
}

/**
 * Parse the enumeration reply defensively. Never throws; a malformed or hostile
 * reply yields an empty list, which degrades the turn to the broad sweep alone
 * rather than failing it.
 */
export function parseProposedFunders(text: string): ProposedFunder[] {
  const raw = extractJsonObject(text);
  if (!raw) return [];

  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return [];
  }
  if (typeof parsed !== 'object' || parsed === null) return [];
  const list = (parsed as { funders?: unknown }).funders;
  if (!Array.isArray(list)) return [];

  const out: ProposedFunder[] = [];
  const seen = new Set<string>();
  for (const entry of list) {
    if (out.length >= MAX_PROPOSED_FUNDERS) break;
    if (typeof entry !== 'object' || entry === null) continue;
    const record = entry as { name?: unknown; reason?: unknown };
    const name = typeof record.name === 'string' ? record.name.trim() : '';
    if (name.length === 0 || name.length > FUNDER_NAME_MAX) continue;
    // Same funder twice is one search wasted, so dedupe case-insensitively.
    const key = name.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    const reasonRaw = typeof record.reason === 'string' ? record.reason.trim() : '';
    out.push({ name, reason: reasonRaw.slice(0, FUNDER_REASON_MAX) });
  }
  return out;
}

/**
 * The per-funder verify query. Deliberately narrow: it names ONE funder and asks
 * for that funder's own guidelines page, so the search has a target rather than a
 * topic. The reply still goes through the sweep's system instruction and the same
 * cite-or-strip, so nothing here relaxes the evidence rule.
 */
export function buildFunderVerifyQuery(
  funder: ProposedFunder,
  grounding: ScanGrounding,
  todayIso: string,
): string {
  // The applicant lines come from the same grounding as the sweep, so a funder-scoped
  // verify describes the applicant the same way whether the org has a Mission Ledger
  // or only its own record.
  const parts: string[] = [`Funder: ${funder.name}`, ...grounding.queryLines];
  parts.push(
    `Today is ${todayIso}. Find ${funder.name}'s OWN grant guidelines or application page and ` +
      'report the open opportunity or programme this applicant could apply to. Use the funder ' +
      'site itself rather than a grant-listing aggregator, because aggregators restate ' +
      'deadlines that have moved. If the funder does not accept unsolicited applications, say ' +
      'so via invitationOnly rather than omitting the funder. If nothing on their page is open ' +
      'to this applicant, return an empty array rather than a near miss.',
  );
  return parts.join('\n');
}

/**
 * Pull the first balanced JSON object out of a reply that may carry a code fence or
 * stray prose. Shared shape with the sweep parser; kept local so this module stays
 * pure and independently testable.
 */
function extractJsonObject(text: string): string | null {
  const start = text.indexOf('{');
  if (start === -1) return null;
  let depth = 0;
  let inString = false;
  let escaped = false;
  for (let i = start; i < text.length; i += 1) {
    const ch = text[i];
    if (inString) {
      if (escaped) escaped = false;
      else if (ch === '\\') escaped = true;
      else if (ch === '"') inString = false;
      continue;
    }
    if (ch === '"') inString = true;
    else if (ch === '{') depth += 1;
    else if (ch === '}') {
      depth -= 1;
      if (depth === 0) return text.slice(start, i + 1);
    }
  }
  return null;
}
