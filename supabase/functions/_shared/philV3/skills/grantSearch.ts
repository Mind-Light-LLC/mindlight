/**
 * Phil grant_search skill (Edge / Deno runtime).
 *
 * The first Phil DOMAIN skill: a `read_only` retrieval skill that proves the skill
 * pattern end to end on real data. Given a nonprofit and optional filters it
 * queries the hardened, jurisdiction-aware RPC (grounded in the org's STORED
 * mission embedding, read server-side by the RPC) and returns a ranked list of
 * `{ opportunityId, fitScore, fitRationale, blockers[] }`.
 *
 * Evidence is first-class: every fit rationale cites at least one real `ledger`
 * (Mission Ledger) item plus the `opportunity` it is about. When the RPC returns
 * nothing at/above the fit floor, OR there is no citable Ledger driver, the skill
 * ABSTAINS rather than emit an uncited or empty fit.
 *
 * NO model loop: `run()` NEVER calls `args.provider.generate` (the fit rationale
 * is deterministic structured text), so `meta.modelId` stays null and no model
 * spend occurs. NO embedding-API call (the RPC reads the stored embedding). NO
 * Gemini. `read_only`: `commit()` is a no-op; nothing is written.
 *
 * All I/O is behind the injected `GrantSearchPort`; the skill body is pure
 * mapping. Consumes the spine ONLY via `../mod.ts`. No cross-runtime import. No
 * `any`. No em dashes.
 */

import type {
  PhilV3Citation,
  Skill,
  SkillCommit,
  SkillContract,
  SkillDraft,
  SkillMessage,
  SkillRunArgs,
  SkillSession,
} from '../mod.ts';
import type { PhilV3Block } from '../envelope.ts';
import {
  isEmptyGrantLearning,
  learningRankTier,
  learningRationaleClause,
  normalizeFunderKey,
  type GrantLearningSummary,
} from './grantLearning.io.ts';
import type { GrantBlocker, GrantSearchFilters, GrantSearchFit } from './grantSearch.io.ts';
import { namedBlockerLabels } from './grantSearch.io.ts';
import type {
  GrantMatchRow,
  GrantPipelineSnapshot,
  GrantSearchPort,
  LedgerSnapshot,
  OrgRecordSnapshot,
} from './grantSearch.port.ts';
import { GrantSearchPortError } from './grantSearch.port.ts';
import { namesReportArtifact } from './reportArtifact.ts';
import { composeGrantBlocks } from './grantBlocks.io.ts';
import { GRANT_SEARCH_CONTRACT } from './contracts.generated.ts';

/** The single factual claim this skill makes: "this grant fits this org". */
const GRANT_FIT_CLAIM = 'grant_fit';

/** Client-side defaults. The floor is a product-judgment call (spec Open Question 5). */
const DEFAULT_MATCH_COUNT = 25;
const DEFAULT_MIN_FIT_SCORE = 0.2;
/** Bound on a single blocker detail string so user-visible text stays sane. */
const BLOCKER_DETAIL_MAX = 240;
/** Bound on how many blockers a single fit surfaces. */
const BLOCKER_MAX = 5;

/** Abstain copy. Makes no factual claim about the org; names no domain, URL, or email. */
const ABSTAIN_NO_MATCH =
  'I could not find a funding opportunity that fits this organization right now. ' +
  'Try broadening the search or check back after new opportunities are added.';
/**
 * No-match while the org's profile is not indexed for semantic matching (the
 * match RPC reads a stored embedding; without one every similarity is 0.0 and
 * nothing clears the fit floor). Honest about the cause instead of implying the
 * corpus is thin.
 */
const ABSTAIN_NO_MATCH_UNINDEXED =
  'I found open opportunities but could not rank how well they fit you yet: your ' +
  'organization profile has not been indexed for matching. Your record itself is in ' +
  'place; ranking will work once indexing catches up.';
/**
 * The empty-ledger AND empty-org-record dead end. Active voice: it names the one
 * concrete step and the phrase that routes to mission_seed, never "add a mission
 * statement, then ask again".
 */
const ABSTAIN_NO_GROUNDING =
  'Your workspace does not describe your work yet, so I have nothing to ground a ' +
  'grant match in. Say "set up my mission profile" and tell me in a sentence what ' +
  'your organization does; I will draft the profile for your approval and match ' +
  'grants against it.';
const ABSTAIN_LOOKUP_FAILED =
  'I could not complete the grant search right now. Please try again in a moment.';

/**
 * The one-line footer on an org-record-grounded answer: names the grounding
 * honestly and offers the durable fix without blocking the answer on it.
 */
const ORG_RECORD_FOOTER =
  'I matched these from your organization record. To sharpen future matches, say ' +
  '"set up my mission profile" and I will draft your Mission Ledger for your approval.';

/** The declarative contract. Pure metadata the registry, validator, and evals read. */
/**
 * Grant-discovery phrases the routing predicate recognizes. Specific, not a
 * catch-all: bare "funding" alone is NOT enough (that hijacks finance / YTD
 * questions into opportunity search). Discovery needs a search/find verb OR a
 * discovery-specific noun (NOFO / RFP / opportunity / funder / solicitation).
 *
 * Exported so `grant_live_scan` consumes the SAME list, so the live lane's
 * explicit-cue path cannot drift from the corpus lane's noun discipline (the
 * documented "one predicate cannot drift from the other" invariant). A bare
 * `funding` here would re-open the finance-hijack vector the live lane's cue
 * path used to have, so it stays excluded.
 */
export const GRANT_DISCOVERY_NOUNS: readonly string[] = [
  'grant',
  'funder',
  'opportunit',
  'nofo',
  'rfp',
  'solicitation',
];

/** Verbs that mark "find me new opportunities" rather than "report on our funding". */
const GRANT_DISCOVERY_VERBS: readonly string[] = [
  'find',
  'search',
  'look for',
  'looking for',
  'show me',
  'show us',
  'match',
  'discover',
  'recommend',
  'suggest',
  'open ',
  'fit us',
  'fits us',
  'fit our',
  'fits our',
];

/**
 * "any" as a WORD ("are there any grants for arts education"). It used to be the
 * substring `'any '` in the list above, which also matched inside "how MANY
 * grants" and "our compANY", so every counting question about the org's own
 * grants read as external discovery. On 2026-09-23 "How many grants are we
 * drafting?" reached the live web scan in production because of it and came back
 * with a funder recommendation instead of a number.
 */
const ANY_DETERMINER_RE = /\bany\s/;

/**
 * Dashboard / UI-surface / intake-form stand-down. A funder or grant noun plus
 * one of these phrases is a surface or intake ask, not a discovery ask; the
 * surface and intake skills register AFTER `grant_live_scan`, so this stand-down
 * keeps the turn out of the discovery lane. Matched on the RAW text (not the
 * keyword fold) to stay byte-identical to the inline check that lived here
 * before the helper was extracted.
 *
 * Exported so `grant_live_scan`'s explicit-cue path applies the SAME guard, so
 * an incidental web cue ("scan the web for grants and build a dashboard") cannot
 * bypass it and steal a surface ask into a live web scan.
 */
const DASHBOARD_OR_INTAKE_FORM_RE =
  /\b(?:dashboard|at a glance|custom ui|ui screen|compose a view|build a view|lay out|(?:intake|sign[- ]?up|registration|enrollment|referral|waiver)\s+(?:form|card))\b/i;

/** True when the message names a dashboard, UI surface, or intake form. Pure; never throws. */
export function namesUiSurfaceOrIntakeForm(text: string): boolean {
  return DASHBOARD_OR_INTAKE_FORM_RE.test(text);
}

/**
 * True when the message is a grant-opportunity discovery ask. Pure; never throws.
 * Requires a discovery noun plus either a discovery verb or an explicit
 * opportunity/NOFO/RFP/funder/solicitation cue. Bare "how much funding did we
 * get" does NOT match.
 */
export function matchesGrantSearchIntent(text: string): boolean {
  // A named report artifact belongs to the report recipes, which register later. This
  // predicate returns true on a bare 'funder' with no verb required, so without this
  // guard it swallows "write a progress report for our funder" as grant DISCOVERY.
  if (namesReportArtifact(text)) return false;
  // UI surfaces and participant intake forms also register after grant_live_scan;
  // stand down when the user asks for a dashboard, view, or intake form that
  // mentions a funder or grant target.
  if (namesUiSurfaceOrIntakeForm(text)) {
    return false;
  }
  const lower = text.toLowerCase();
  const hasNoun = GRANT_DISCOVERY_NOUNS.some((noun) => lower.includes(noun));
  if (!hasNoun) {
    // "funding opportunities" / "funding opportunity" still count as discovery
    // even without the word "grant".
    if (lower.includes('funding opportunit')) return true;
    return false;
  }
  const hasVerb =
    GRANT_DISCOVERY_VERBS.some((verb) => lower.includes(verb)) || ANY_DETERMINER_RE.test(lower);
  if (hasVerb) return true;
  // Explicit discovery nouns that do not need a verb.
  if (
    lower.includes('nofo') ||
    lower.includes('rfp') ||
    lower.includes('solicitation') ||
    lower.includes('opportunit') ||
    lower.includes('funder')
  ) {
    return true;
  }
  // "what/which grants ..." and "grants for us / we should apply" read as discovery.
  if (
    /\bgrants?\b/.test(lower) &&
    /\b(what|which|for us|we should|should we|to apply|fit)\b/.test(lower)
  ) {
    return true;
  }
  return false;
}

/** Clamp the fit floor into `[0, 1]`; non-finite falls back to the default. */
function clampMinFitScore(requested: number | undefined): number {
  if (requested === undefined || !Number.isFinite(requested)) return DEFAULT_MIN_FIT_SCORE;
  if (requested < 0) return 0;
  if (requested > 1) return 1;
  return requested;
}

/** Resolve permissive filters to concrete RPC arguments with defaults applied. */
function resolveFilters(filters: GrantSearchFilters | undefined): {
  matchCount: number;
  includeAllCountries: boolean;
  includeLooseMatches: boolean;
  minFitScore: number;
} {
  const rawCount = filters?.matchCount;
  const matchCount =
    typeof rawCount === 'number' && Number.isFinite(rawCount) ? rawCount : DEFAULT_MATCH_COUNT;
  return {
    matchCount,
    includeAllCountries: filters?.includeAllCountries === true,
    includeLooseMatches: filters?.includeLooseMatches === true,
    minFitScore: clampMinFitScore(filters?.minFitScore),
  };
}

/** Truncate a detail string to a bounded length without an ellipsis character. */
function boundDetail(detail: string): string {
  const trimmed = detail.trim();
  return trimmed.length > BLOCKER_DETAIL_MAX ? trimmed.slice(0, BLOCKER_DETAIL_MAX) : trimmed;
}

/**
 * Defensive blocker extraction from `grant_opportunities.hidden_requirements`.
 * Accepts an array of entries; tolerates string entries or objects with a
 * label/requirement/detail field. Returns `[]` (never throws, never fabricates)
 * for any unexpected shape.
 */
export function extractBlockers(hiddenRequirements: unknown): GrantBlocker[] {
  if (!Array.isArray(hiddenRequirements)) return [];
  const blockers: GrantBlocker[] = [];
  for (const entry of hiddenRequirements) {
    if (typeof entry === 'string') {
      const detail = boundDetail(entry);
      if (detail.length > 0) blockers.push({ label: 'Requirement', detail });
    } else if (typeof entry === 'object' && entry !== null) {
      const obj = entry as Record<string, unknown>;
      const labelRaw = obj.label ?? obj.title ?? obj.name;
      const detailRaw = obj.detail ?? obj.requirement ?? obj.description ?? obj.text;
      const label =
        typeof labelRaw === 'string' && labelRaw.trim().length > 0
          ? labelRaw.trim()
          : 'Requirement';
      const detail = typeof detailRaw === 'string' ? boundDetail(detailRaw) : '';
      if (detail.length > 0) blockers.push({ label, detail });
    }
    if (blockers.length >= BLOCKER_MAX) break;
  }
  return blockers;
}

/** Phrase the Ledger-grounded driver clause from the snapshot. Always non-empty. */
function ledgerDriverPhrase(ledger: LedgerSnapshot): string {
  if (ledger.mission) {
    const population = ledger.mission.primaryPopulation?.trim();
    const scope = ledger.mission.geographicScope?.trim();
    if (population && scope) {
      return `your mission serving ${population} in ${scope}`;
    }
    if (population) return `your mission serving ${population}`;
    if (scope) return `your mission focus in ${scope}`;
    return 'your mission profile';
  }
  const firstPillar = ledger.pillars[0]?.description?.trim();
  if (firstPillar) return `your program pillar "${firstPillar}"`;
  return 'your program pillars';
}

/**
 * The grounding driver for a run: the citation the fits carry plus the phrase
 * the rationale names. Ledger-first; the org's own record is the fallback so an
 * empty ledger stops being a dead end (the match RPC never read the ledger
 * anyway; it reads the stored `nonprofits.embedding`).
 */
interface FitDriver {
  citation: PhilV3Citation;
  phrase: string;
  fromOrgRecord: boolean;
}

/**
 * Build the org-record fallback driver. Grounding text preference order matches
 * the live data (attested 2026-08-11: `description` is the broadly populated
 * column; `mission_statement` is usually empty): mission_statement, then
 * description, then tagline. Null when the record carries no usable text, which
 * keeps abstain-over-fabricate intact.
 */
export function orgRecordDriver(org: OrgRecordSnapshot): FitDriver | null {
  const candidates: Array<{ field: string; value: string | null }> = [
    { field: 'mission_statement', value: org.missionStatement },
    { field: 'description', value: org.description },
    { field: 'tagline', value: org.tagline },
  ];
  const found = candidates.find((c) => typeof c.value === 'string' && c.value.trim().length > 0);
  if (!found) return null;
  return {
    citation: { kind: 'nonprofit', nonprofitId: org.rowId, field: found.field },
    phrase:
      found.field === 'mission_statement'
        ? 'your stated mission (from your organization record)'
        : 'what your organization record says you do',
    fromOrgRecord: true,
  };
}

/**
 * Load the org record without letting the fallback read turn into a hard throw.
 * A missing port method (older / fake port) or a port error yields null; the
 * caller then abstains with the active-voice copy.
 */
async function loadOrgRecordSafe(
  port: GrantSearchPort,
  nonprofitId: string,
): Promise<OrgRecordSnapshot | null> {
  if (typeof port.loadOrgRecord !== 'function') return null;
  try {
    return await port.loadOrgRecord(nonprofitId);
  } catch (err) {
    if (err instanceof GrantSearchPortError) return null;
    throw err;
  }
}

/**
 * Build the deterministic, structured fit rationale. No LLM prose: it names the
 * grounding driver and the funder/title and states the similarity band.
 */
function buildFitRationale(row: GrantMatchRow, driverPhrase: string): string {
  const funder = row.funderName.trim().length > 0 ? row.funderName.trim() : 'this funder';
  const band = row.similarity >= 0.5 ? 'a strong' : 'a moderate';
  return `Matched to ${driverPhrase}; ${funder}'s opportunity is ${band} fit by mission-embedding similarity.`;
}

/**
 * Pure mapper: one normalized RPC row plus the grounding-driver phrase to a
 * `GrantSearchFit`. Exported so the real-port mapping test and the skill body
 * share one path. It maps `hidden_requirements` to `blockers` and phrases the
 * cited rationale.
 */
export function mapRowToFit(row: GrantMatchRow, driverPhrase: string): GrantSearchFit {
  return {
    opportunityId: row.id,
    title: row.title,
    funderName: row.funderName,
    fitScore: row.similarity,
    fitRationale: buildFitRationale(row, driverPhrase),
    blockers: extractBlockers(row.hiddenRequirements),
  };
}

/** The single `ledger` citation naming the driver: the mission row, else the first pillar. */
function ledgerCitation(ledger: LedgerSnapshot): PhilV3Citation | null {
  if (ledger.mission) {
    return { kind: 'ledger', table: 'nonprofit_mission', rowId: ledger.mission.rowId };
  }
  const firstPillar = ledger.pillars[0];
  if (firstPillar) {
    return { kind: 'ledger', table: 'nonprofit_pillars', rowId: firstPillar.rowId };
  }
  return null;
}

/** The `opportunity` citation for one fit; `field` names the matched column. */
function opportunityCitation(fit: GrantSearchFit): PhilV3Citation {
  return { kind: 'opportunity', opportunityId: fit.opportunityId, field: 'embedding' };
}

/**
 * The next step for one fit, as a verb the reader can act on.
 *
 * WHY THIS EXISTS: a ranked list with a fit percentage tells a reader what
 * EXISTS. It never tells them what to DO, which is why this skill scored 0.01 on
 * actionability. The blockers are the cheapest honest next step available: they
 * are already loaded, they are specific to this grant, and confirming one is a
 * finite outcome. When a grant has none, the step is to start it.
 */
function nextStepFor(fit: GrantSearchFit): string {
  const named = namedBlockerLabels(fit.blockers);
  return named === null
    ? 'Next: draft the application for this grant.'
    : `Next: review this grant against ${named} before you apply.`;
}

/**
 * Render the ranked fits as bounded user-visible text. No domain, URL, or email.
 *
 * Deadline and award amount are deliberately absent: the similarity RPC does not
 * return those columns, and on prod only 24% of discoverable open grants carry a
 * deadline and 14% an amount, so promising them here would print "unknown" for
 * most rows. Surfacing them is a separate change to the RPC, not a formatting one.
 */
export function renderFitsText(fits: GrantSearchFit[], footer: string | null = null): string {
  const header =
    fits.length === 1
      ? 'I found 1 funding opportunity that fits this organization:'
      : `I found ${fits.length} funding opportunities that fit this organization:`;
  const lines = fits.map((fit, index) => {
    const pct = Math.round(fit.fitScore * 100);
    // Blockers are NAMED rather than counted. "2 requirement(s) to review" told
    // the reader a number and left them with nothing to check.
    return `${index + 1}. ${fit.title} (${fit.funderName}) at ${pct}% fit. ${fit.fitRationale} ${nextStepFor(fit)}`;
  });
  return [header, ...lines, ...(footer ? [footer] : [])].join('\n');
}

/**
 * Load the open-grant pipeline snapshot without turning a pipeline read failure
 * into a full abstain. A missing `loadPipeline` (older / fake port) or a
 * `GrantSearchPortError` yields null so the composer strips the metric; any other
 * error still propagates. The fit answer stays valid either way.
 */
async function loadPipelineSafe(
  port: GrantSearchPort,
  nonprofitId: string,
): Promise<GrantPipelineSnapshot | null> {
  if (typeof port.loadPipeline !== 'function') return null;
  try {
    return await port.loadPipeline(nonprofitId);
  } catch (err) {
    if (err instanceof GrantSearchPortError) return null;
    throw err;
  }
}

/**
 * Fire start / delta / end progress events for each composed block, in list
 * order, so the live stream reveals the same blocks the terminal draft carries.
 * A no-op when no sink is present (the run stays byte-identical).
 */
function emitBlockStream(onBlockEvent: SkillRunArgs['onBlockEvent'], blocks: PhilV3Block[]): void {
  if (!onBlockEvent) return;
  blocks.forEach((block, index) => {
    onBlockEvent({ phase: 'start', index, kind: block.kind });
    onBlockEvent({ phase: 'delta', index, delta: JSON.stringify(block) });
    onBlockEvent({ phase: 'end', index });
  });
}

/**
 * Load the learning signal for the re-rank without letting a learning read break
 * search. A missing `loadLearningSignal` (older / fake port, or the flag OFF) or
 * any thrown error yields null so the skill keeps the deterministic embedding
 * order. Fail-soft by construction.
 */
async function loadLearningSignalSafe(
  port: GrantSearchPort,
  nonprofitId: string,
): Promise<GrantLearningSummary | null> {
  if (typeof port.loadLearningSignal !== 'function') return null;
  try {
    return await port.loadLearningSignal(nonprofitId);
  } catch {
    return null;
  }
}

/**
 * Secondary re-rank by the org's historical win pattern (the learn-read-back).
 * Applied AFTER the deterministic embedding similarity and clearly separated from
 * it: it NEVER changes the displayed `fitScore` (still similarity), only the ORDER
 * (net-positive funders promoted, net-negative demoted) and appends an HONEST
 * prior-record clause to the rationale. It never fabricates a fit: a fit with no
 * funder record is untouched, and the ledger-driver citation contract is unchanged.
 * A no-op (returns the input order) when there is no signal. Pure; never throws.
 */
export function reRankFitsByLearning(
  fits: GrantSearchFit[],
  summary: GrantLearningSummary | null,
): GrantSearchFit[] {
  if (!summary || isEmptyGrantLearning(summary)) return fits;
  // Annotate + tag each fit with its learning tier, preserving incoming order.
  const tagged = fits.map((fit, index) => {
    const funderKey = normalizeFunderKey(fit.funderName);
    const clause = learningRationaleClause(summary, funderKey);
    const annotated: GrantSearchFit = clause
      ? { ...fit, fitRationale: `${fit.fitRationale} Note: ${clause}.` }
      : fit;
    return { fit: annotated, tier: learningRankTier(summary, funderKey), index };
  });
  // Stable sort: learning tier DESC (won funders first); ties keep the incoming
  // similarity-sorted order (the embedding ranking stays primary within a tier).
  tagged.sort((a, b) => b.tier - a.tier || a.index - b.index);
  return tagged.map((t) => t.fit);
}

/**
 * An abstain draft: zero citations, zero asserted claims; the loop emits
 * `abstained`. `recoverable` marks an abstain whose cause is missing data/context
 * the general `assist` aware loop might still ground (the loop then hands the turn
 * back to assist once). Default false keeps the abstain a terminal hard stop.
 */
function abstainDraft(reason: string, recoverable = false): SkillDraft {
  return {
    text: reason,
    reasoningSummary: null,
    citations: [],
    assertedClaims: [],
    taskActions: [],
    draftAction: null,
    abstained: { reason, recoverable },
  };
}

/**
 * The grant_search read-only skill, parameterized by an injected port. The port
 * owns ALL I/O; this body is pure mapping and never reaches the provider.
 */
export function createGrantSearchSkill(port: GrantSearchPort): Skill {
  return {
    contract: GRANT_SEARCH_CONTRACT,

    // Specific grant-discovery predicate; pure, no I/O, no provider. When this
    // skill is registered BEFORE clarify (whose match is always true), the
    // first-match route sends grant intents here and everything else to clarify.
    match(message: SkillMessage, _session: SkillSession): boolean {
      return matchesGrantSearchIntent(message.text);
    },

    async run(args: SkillRunArgs): Promise<SkillDraft> {
      const filters = resolveFilters(undefined);
      const nonprofitId = args.message.nonprofitId;

      // (1) Both reads behind the port; any failure abstains (no leaked DB text).
      let ledger: LedgerSnapshot;
      let rows: GrantMatchRow[];
      try {
        ledger = await port.loadLedger(nonprofitId);
        rows = await port.matchGrants({
          nonprofitId,
          matchCount: filters.matchCount,
          includeAllCountries: filters.includeAllCountries,
          includeLooseMatches: filters.includeLooseMatches,
        });
      } catch (err) {
        // A transient grant-match read failure is a TERMINAL stop: re-running assist
        // would not fix an upstream IO error, so it is not recoverable.
        if (err instanceof GrantSearchPortError) return abstainDraft(ABSTAIN_LOOKUP_FAILED);
        throw err;
      }

      // (2) Evidence-first, ledger-first: a Ledger row is the preferred driver.
      // With no Ledger row, fall back to the org's OWN record (nonprofits row):
      // the match RPC reads the stored org embedding rather than the ledger, so
      // matching works either way; only the citation changes. The workspace
      // already knows what the org does; refusing to look was the old dead end.
      const ledgerCite = ledgerCitation(ledger);
      let driver: FitDriver | null = ledgerCite
        ? { citation: ledgerCite, phrase: ledgerDriverPhrase(ledger), fromOrgRecord: false }
        : null;
      let orgRecord: OrgRecordSnapshot | null = null;
      if (!driver) {
        orgRecord = await loadOrgRecordSafe(port, nonprofitId);
        driver = orgRecord ? orgRecordDriver(orgRecord) : null;
        // RECOVERABLE: no ledger AND no org-record text. The aware loop may still
        // answer a broader question that over-matched here; otherwise the copy
        // names the one concrete step (mission_seed's own routing phrase).
        if (!driver) return abstainDraft(ABSTAIN_NO_GROUNDING, true);
      }

      // (3) Keep only rows at/above the fit floor; re-sort DESC defensively; cap length.
      const kept = rows
        .filter((row) => row.similarity >= filters.minFitScore)
        .sort((a, b) => b.similarity - a.similarity)
        .slice(0, filters.matchCount);
      // No opportunity at/above the fit floor: a DATA miss, not a hard stop. When
      // the org's embedding is missing (every similarity degrades to 0.0), say
      // that instead of implying the corpus is thin. Recoverable either way: the
      // proven dead-end (a general "status check ..." routed here) is recovered
      // by handing the turn back to the assist aware loop.
      if (kept.length === 0) {
        if (orgRecord === null) orgRecord = await loadOrgRecordSafe(port, nonprofitId);
        const unindexed = orgRecord !== null && orgRecord.hasEmbedding === false;
        return abstainDraft(unindexed ? ABSTAIN_NO_MATCH_UNINDEXED : ABSTAIN_NO_MATCH, true);
      }

      // (4) Map to cited fits. Every fit carries the grounding driver + its opportunity.
      const mappedFits = kept.map((row) => mapRowToFit(row, driver.phrase));
      // (4b) Secondary re-rank by the org's historical win pattern (learn-read-back).
      // Runs AFTER the similarity filter/sort and is clearly separated: it only
      // reorders + annotates, never changes fitScore or fabricates a fit. Skipped
      // entirely (byte-identical) when the port exposes no learning signal (flag OFF).
      const learningSummary = await loadLearningSignalSafe(port, nonprofitId);
      const fits = reRankFitsByLearning(mappedFits, learningSummary);
      const citations: PhilV3Citation[] = [driver.citation, ...fits.map(opportunityCitation)];

      // (5) Load the open-grant pipeline for the metric block. A pipeline read
      // failure or a missing port method is NOT a full abstain: the fit answer is
      // still valid, so treat it as "no pipeline" and let the composer strip the
      // metric rather than fabricate one.
      const pipeline = await loadPipelineSafe(port, nonprofitId);

      // (6) Compose the contract's ordered blocks (metric + table + card), each run
      // through the shared cite-or-strip + caps path in composeGrantBlocks. A block
      // that cannot carry an allowed-kind citation is dropped (absent, never uncited).
      // The composer's `ledgerCitation` slot carries the GROUNDING driver, which is
      // the org-record citation on the fallback path.
      const blocks = composeGrantBlocks({ fits, pipeline, ledgerCitation: driver.citation });

      // Stream each composed block progressively (WS1). The final draft.blocks stays
      // authoritative; the two must carry identical block JSON, so we stream from the
      // same composed list.
      emitBlockStream(args.onBlockEvent, blocks);

      return {
        text: renderFitsText(fits, driver.fromOrgRecord ? ORG_RECORD_FOOTER : null),
        reasoningSummary: null,
        citations,
        assertedClaims: [GRANT_FIT_CLAIM],
        taskActions: [],
        draftAction: { fits },
        blocks,
        abstained: null,
      };
    },

    // No-op commit: `read_only` writes nothing. Carries the validated citations through.
    commit(draft: SkillDraft, _session: SkillSession): Promise<SkillCommit> {
      return Promise.resolve({
        text: draft.text,
        citations: draft.citations,
        taskActions: [],
        draftAction: draft.draftAction ?? null,
        blocks: draft.blocks,
      });
    },
  };
}
