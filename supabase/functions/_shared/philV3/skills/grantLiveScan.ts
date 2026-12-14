/**
 * Phil grant_live_scan skill (Edge / Deno runtime).
 *
 * The LIVE lane of grant discovery: given an explicit live-web ask ("scan the
 * web for new grants for us"), it grounds a web search in the org's Mission
 * Ledger, runs a small live LOOKUP (Grants.gov plus one grounded OpenRouter
 * web search, or the state, community, and private lanes when
 * `PHIL_GRANT_LIVE_LANES_ENABLED` is on), then applies row-level cite-or-strip:
 * a candidate survives ONLY when its application URL's host is backed by a
 * returned web citation and its deadline is not already past. Survivors are
 * deduped against what THIS org tracks and dismissed, never a catalog (there is
 * none: docs/engineering/GRANT_LIVE_LOOKUP.md), scored in code, and the top few
 * pages are confirmed through the SSRF guard.
 *
 * Survivors are then RANKED into a ladder (`grantDiscoveryLadder.io.ts`): one
 * primary pick whose thesis names the specific overlaps that produced it, the
 * ones worth filing in parallel, and an explicit "ruled out" list carrying each
 * disqualifier. The flat table this used to emit left the reader to work out
 * which of eight rows deserved a month, and buried the two facts that most often
 * waste one (invitation-only, and a lead-applicant type that is not a nonprofit)
 * in a drop count. Every pick keeps its `web` citation plus the `ledger` driver.
 *
 * FLAG-DARK by default: `match()` returns false unless
 * `PHIL_GRANT_LIVE_SCAN_ENABLED` is on, so registering the skill changes
 * nothing in production until the operator flips the env. The predicate also
 * requires an explicit live-web cue, so the corpus `grant_search` skill keeps
 * every ordinary discovery ask.
 *
 * GOVERNED write-back (Engine 2): the skill is `draft` (the repo's governed
 * write class the loop's `commit()` runs, exactly like `grant_draft`), NOT
 * `read_only`. A SECOND flag `PHIL_GRANT_LIVE_SCAN_WRITE_ENABLED` (DEFAULT OFF)
 * gates ONLY the write-back: `run()` stages the web-verified survivors on the
 * draft's `draftAction` and `commit()` ENQUEUES them into `grant_sync_queue` as
 * `system_ingest` items the `grant-worker` drains for full NOFO enrichment,
 * labeled `source: 'phil_live_scan'` and tagged with the discovering
 * nonprofit. With the write flag OFF, `run()` stages nothing and `commit()` is
 * a byte-identical no-op (the scan still returns its read answer). Any enqueue
 * error is caught (fail-soft) so a write failure never breaks the turn. The
 * model call lives behind the injected port (`args.provider` is unused), so the
 * suite tests the whole skill with a fake port and zero network.
 *
 * All I/O is behind `GrantLiveScanPort`. Consumes the spine ONLY via
 * `../mod.ts` types. No cross-runtime import. No `any`. No em dashes.
 */

import type {
  AwareTokenUsage,
  PhilV3Citation,
  Skill,
  SkillCommit,
  SkillContract,
  SkillDraft,
  SkillMessage,
  SkillRunArgs,
  SkillSession,
} from '../mod.ts';
import type { LedgerSnapshot, OrgRecordSnapshot } from './grantSearch.port.ts';
import {
  groundingFromLedger,
  groundingFromOrgRecord,
  type ScanGrounding,
} from './grantScanGrounding.io.ts';
import {
  isFunderEnumerationEnabled,
  isGrantLiveScanEnabled,
  LIVE_SCAN_ABSTAIN_NO_LEDGER,
  LIVE_SCAN_ABSTAIN_NOTHING_VERIFIED,
  LIVE_SCAN_ABSTAIN_SEARCH_FAILED,
  matchesGrantLiveScanIntent,
  normalizeUrlKey,
  parseLiveScanCandidates,
  renderAllKnownText,
  splitKnownRows,
  titleFunderKey,
  verifyLiveScanCandidates,
  type LiveScanEnvGetter,
  type VerifiedLiveScanRow,
} from './grantLiveScan.io.ts';
import {
  buildFunderEnumerationQuery,
  buildFunderVerifyQuery,
  FUNDER_ENUMERATION_INSTRUCTION,
  parseProposedFunders,
  type ProposedFunder,
} from './grantFunderEnumeration.io.ts';
import { GrantLiveScanPortError, type GrantLiveScanPort } from './grantLiveScan.port.ts';
import { buildLookupPlan, buildLookupProfile } from './grantLiveScanPlan.ts';
import { LaneTimeoutError, loadOrgTrackedKeys, runLookupSearch } from './grantLiveScanSearch.ts';
import { confirmTopCandidates } from './grantLiveScanConfirm.ts';
import { rankLookupRows } from './grantLiveScanRank.ts';
import {
  buildDiscoveryLadder,
  buildOrgFitProfile,
  type CandidateFacts,
} from './grantDiscoveryLadder.io.ts';
import { parseDiscoveryFacts } from './grantDiscoveryFacts.io.ts';
import { LIVE_SCAN_SYSTEM_INSTRUCTION } from './grantLiveScanInstruction.ts';
import { runFoundationProofPass } from './grantLiveScanProofs.ts';
import {
  composeDiscoveryLadderBlocks,
  renderAllRuledOutText,
  renderDiscoveryLadderText,
} from './grantDiscoveryLadderBlocks.io.ts';
import { renderDiscoveryLadderToolText } from './grantDiscoveryLadderToolText.io.ts';
import {
  buildDiscoveryDraftAction,
  isGrantLiveScanWriteEnabled,
  parseDiscoveryDraftAction,
} from './grantLiveScanWriteback.io.ts';
import type { PhilTokenUsage } from '../../philTokenUsage.ts';
import { GRANT_LIVE_SCAN_CONTRACT } from './contracts.generated.ts';

/** The single factual claim this skill makes: "this live opportunity exists and is open". */
const LIVE_GRANT_CLAIM = 'live_grant_candidate';

/** The declarative contract. Pure metadata the registry, validator, and evals read. */
/**
 * Build the grounded-search user prompt. Deterministic.
 *
 * Takes a `ScanGrounding` rather than a `LedgerSnapshot` so the same prompt shape is
 * produced whether the org has a Mission Ledger (2 of 629 workspaces on prod) or only
 * its own record (629 of 629). See `grantScanGrounding.io.ts`.
 */
export function buildLiveScanQuery(grounding: ScanGrounding, todayIso: string): string {
  const parts: string[] = [...grounding.queryLines];
  parts.push(
    `Today is ${todayIso}. Find currently OPEN grant funding opportunities (federal, state, ` +
      'foundation, or corporate) that this nonprofit could apply to. Only include opportunities ' +
      'whose application page you actually found in the search results, with the deadline as ' +
      'stated on that page (use "Rolling" or "Unknown" when no date is stated; never invent a date).',
  );
  return parts.join('\n');
}

export { LIVE_SCAN_SYSTEM_INSTRUCTION };

/** Map port token usage onto the envelope's aware-usage shape. */
function mapUsage(usage: PhilTokenUsage | null): AwareTokenUsage | null {
  if (!usage) return null;
  return {
    prompt: usage.promptTokens,
    completion: usage.completionTokens,
    total: usage.totalTokens,
  };
}

/** An abstain draft: the copy is both the user text and the abstain reason. */
function abstainDraft(reason: string): SkillDraft {
  return { text: reason, citations: [], assertedClaims: [], abstained: { reason } };
}

/**
 * Create the grant_live_scan skill over an injected port. `env` and `now` are
 * injectable for the suite; production uses Deno env + wall clock.
 */
export function createGrantLiveScanSkill(
  port: GrantLiveScanPort,
  opts?: { env?: LiveScanEnvGetter; now?: () => Date },
): Skill {
  const env: LiveScanEnvGetter = opts?.env ?? ((key) => Deno.env.get(key));
  const now: () => Date = opts?.now ?? (() => new Date());

  return {
    contract: GRANT_LIVE_SCAN_CONTRACT,

    match(message: SkillMessage, _session: SkillSession): boolean {
      if (!isGrantLiveScanEnabled(env)) return false;
      return matchesGrantLiveScanIntent(message.text);
    },

    async run(args: SkillRunArgs): Promise<SkillDraft> {
      const nonprofitId = args.message.nonprofitId;

      // (1) Ground the query: Mission Ledger first, the org's own record second.
      //
      // This used to read "no ledger, no scan", and on prod that meant no scan for
      // 627 of 629 organizations, because only 2 have a `nonprofit_mission` row. The
      // ledger is still preferred (richer, human-reviewed, and it cites as `ledger`);
      // the org record is the fallback, and only when it carries real descriptive
      // text. With neither, the abstain is unchanged, so this widens what can be
      // GROUNDED and never what can be asserted.
      let ledger: LedgerSnapshot;
      try {
        ledger = await port.loadLedger(nonprofitId);
      } catch (err) {
        if (err instanceof GrantLiveScanPortError) {
          return abstainDraft(LIVE_SCAN_ABSTAIN_SEARCH_FAILED);
        }
        throw err;
      }
      let grounding = groundingFromLedger(ledger);
      let orgRecord: OrgRecordSnapshot | null = null;
      if (!grounding && typeof port.loadOrgRecord === 'function') {
        // Fail-soft: the fallback read must never turn a scan into an error. A port
        // fault here degrades to the same abstain an empty record produces.
        try {
          orgRecord = await port.loadOrgRecord(nonprofitId);
          if (orgRecord) grounding = groundingFromOrgRecord(orgRecord);
        } catch (err) {
          if (!(err instanceof GrantLiveScanPortError)) throw err;
        }
      }
      if (!grounding) {
        return abstainDraft(LIVE_SCAN_ABSTAIN_NO_LEDGER);
      }

      // (2) SEARCH. A broad sweep, plus (when enumeration is on) one funder-scoped
      // search per proposed funder. See grantFunderEnumeration.io.ts for why the
      // sweep alone is not enough: it retrieves documents, and a director needs a
      // funder roster, which is knowledge rather than a search result.
      const scanTime = now();
      const todayIso = scanTime.toISOString().slice(0, 10);

      // ENUMERATE. One cheap non-search model call proposing funders BY NAME. Its
      // output is names and reasons only; every fact still comes from a verify
      // search below. Fail-soft on purpose: if enumeration errors, is disabled, or
      // the port predates it, the turn degrades to the sweep it already did well.
      let proposed: ProposedFunder[] = [];
      if (isFunderEnumerationEnabled(env) && port.proposeFunders) {
        try {
          const enumeration = await port.proposeFunders({
            systemInstruction: FUNDER_ENUMERATION_INSTRUCTION,
            userText: buildFunderEnumerationQuery(grounding, todayIso),
          });
          proposed = parseProposedFunders(enumeration.text);
        } catch (err) {
          if (!(err instanceof GrantLiveScanPortError)) throw err;
        }
      }

      // (2b) LIVE LOOKUP: a small lane plan run in parallel under declared caps
      // (grantLiveScanPlan.ts, grantLiveScanSearch.ts).
      const profile = buildLookupProfile(ledger, orgRecord);
      const search = await runLookupSearch({
        port,
        env,
        plan: buildLookupPlan(grounding, profile, todayIso),
        systemInstruction: LIVE_SCAN_SYSTEM_INSTRUCTION,
        sweepText: buildLiveScanQuery(grounding, todayIso),
        funderQueries: proposed.map((funder) => ({
          label: funder.name,
          userText: buildFunderVerifyQuery(funder, grounding, todayIso),
        })),
        now: scanTime,
      });
      if (search.kind === 'failed') {
        const reason = search.reason;
        if (reason instanceof GrantLiveScanPortError || reason instanceof LaneTimeoutError) {
          return abstainDraft(LIVE_SCAN_ABSTAIN_SEARCH_FAILED);
        }
        throw reason;
      }
      const results = search.webResults;
      const usage: PhilTokenUsage | null = results[0]?.usage ?? null;
      const modelId: string | null = results[0]?.modelId ?? null;

      // (3) Parse and verify EACH result against ITS OWN citations, then merge.
      // Per-result rather than against a pooled citation set on purpose: pooling
      // would let a row from one search be "verified" by a URL another search
      // returned, which is weaker than the guarantee this lane already gives.
      const verified: VerifiedLiveScanRow[] = [];
      const seenRows = new Set<string>();
      // The ladder scores each row on the funder facts parsed out of the same
      // reply the row came from, so the map is merged alongside the rows rather
      // than re-derived later. First write wins, matching the row dedupe: a fact
      // read off the funder's own page should not be overwritten by the sweep's.
      const facts = new Map<string, CandidateFacts>();
      let droppedUncited = 0;
      let droppedStale = 0;
      for (const result of results) {
        const parsed = verifyLiveScanCandidates(
          parseLiveScanCandidates(result.text),
          result.citations.map((citation) => citation.url),
          scanTime,
        );
        droppedUncited += parsed.droppedUncited;
        droppedStale += parsed.droppedStale;
        for (const [urlKey, candidateFacts] of parseDiscoveryFacts(result.text)) {
          if (!facts.has(urlKey)) facts.set(urlKey, candidateFacts);
        }
        for (const row of parsed.verified) {
          // The sweep and a funder verify can legitimately return the same
          // opportunity. Keep the first; the ladder ranks, it does not need copies.
          const key =
            normalizeUrlKey(row.applicationUrl) || titleFunderKey(row.title, row.funderName);
          if (seenRows.has(key)) continue;
          seenRows.add(key);
          verified.push(row);
        }
      }
      // Grants.gov rows are verified at the source: open status and close date are
      // the system of record's, so they skip cite-or-strip and join here.
      for (const row of search.federalRows) {
        if (seenRows.has(row.urlKey)) continue;
        seenRows.add(row.urlKey);
        verified.push(row);
        if (!facts.has(row.urlKey)) facts.set(row.urlKey, search.federalFacts);
      }
      if (verified.length === 0) {
        return abstainDraft(LIVE_SCAN_ABSTAIN_NOTHING_VERIFIED);
      }

      // (4) Dedupe against what THIS org holds and dismissed; never a catalog.
      const tracked = await loadOrgTrackedKeys(port, nonprofitId);
      const { fresh: untracked, knownCount } = splitKnownRows(verified, tracked.known);
      const undismissed = untracked.filter((row) => !tracked.dismissed.has(row.urlKey));
      const dismissedCount = untracked.length - undismissed.length;

      // (4b) Rank in code, confirm only the top few pages through the SSRF guard,
      // then rank again on what the pages said. Unknown fields stay unknown.
      const fetchPage = port.fetchPage;
      const confirmed = await confirmTopCandidates({
        rows: rankLookupRows(undismissed, facts, profile, scanTime),
        facts,
        fetchPage: fetchPage ? (url: string) => fetchPage.call(port, url) : undefined,
        now: scanTime,
      });
      droppedStale += confirmed.droppedStale;
      const fresh = rankLookupRows(confirmed.rows, confirmed.facts, profile, scanTime);
      if (fresh.length === 0 && knownCount + dismissedCount === 0) {
        return abstainDraft(LIVE_SCAN_ABSTAIN_NOTHING_VERIFIED);
      }

      const label = grounding.label;
      const driver = grounding.citation;

      // (5) Everything verified is already tracked: a useful, claim-free answer.
      if (fresh.length === 0) {
        return {
          text: renderAllKnownText(verified.length),
          citations: driver ? [driver] : [],
          assertedClaims: [],
          tokens: mapUsage(usage),
          modelId,
        };
      }

      // (6) Rank into the ladder: one primary pick with a traceable thesis, the
      // ones worth filing in parallel, and the eligibility exclusions stated out
      // loud. A flat table left the reader to work out which row to spend a month
      // on, and hid the two facts (invitation-only, wrong lead applicant) that
      // would have saved them the month.
      const org = buildOrgFitProfile(ledger, label);
      // (6a) PROOF. Each fresh funder is looked up in its own latest 990-PF and
      // what Part XV shows (grants paid, where, for what) is attached to the row
      // and folded into its facts before ranking. The web says what a funder
      // wants to fund; the filing says what it paid for. See
      // grantLiveScanProofs.ts; fail-soft, bounded, and off with one flag.
      const proofPass = await runFoundationProofPass({
        port,
        env,
        fresh,
        facts: confirmed.facts,
        org,
      });
      const ladder = buildDiscoveryLadder({
        verified: fresh,
        factsByUrlKey: proofPass.facts,
        org,
        proofsByUrlKey: proofPass.proofsByUrlKey,
      });

      // Every fresh row was ruled out on eligibility. That is still an answer, and
      // a more useful one than a table of things not to apply for, so it is
      // returned as prose with the reasons and no factual claim asserted.
      if (ladder.primary === null && ladder.parallel.length === 0) {
        return {
          text: renderAllRuledOutText(ladder),
          citations: driver ? [driver] : [],
          assertedClaims: [],
          tokens: mapUsage(usage),
          modelId,
        };
      }

      // The cited answer: one web citation per recommended row + the ledger driver.
      const recommended = ladder.primary ? [ladder.primary, ...ladder.parallel] : ladder.parallel;
      const citations: PhilV3Citation[] = [
        ...(driver ? [driver] : []),
        ...recommended.map((candidate) => candidate.row.webCitation),
        // The filing each pick was proven against, when one was found.
        ...recommended.flatMap((candidate) => (candidate.proof ? [candidate.proof.citation] : [])),
      ];

      // (7) GOVERNED write-back staging (Engine 2): when the WRITE flag is on,
      // stage the fresh, web-verified survivors on `draftAction` for `commit()`
      // to enqueue. When off, `draftAction` stays null and the turn is
      // byte-identical to the read-only scan.
      const draftAction = isGrantLiveScanWriteEnabled(env)
        ? buildDiscoveryDraftAction(nonprofitId, fresh)
        : null;

      return {
        text: renderDiscoveryLadderText(ladder, org),
        // Every pick's stated facts and source page, for when the scan runs as the
        // find_grants_live tool and the model writes the reply. Never user-visible.
        toolText: renderDiscoveryLadderToolText(ladder, org),
        citations,
        assertedClaims: [LIVE_GRANT_CLAIM],
        draftAction: draftAction as Record<string, unknown> | null,
        blocks: composeDiscoveryLadderBlocks({
          ladder,
          org,
          knownCount,
          droppedUncited,
          droppedStale,
          dismissedCount,
        }),
        tokens: mapUsage(usage),
        modelId,
      };
    },

    // GOVERNED write-back (Engine 2). When the WRITE flag is OFF this is a
    // byte-identical no-op (the read-only behavior of before). When ON, it
    // enqueues the staged, web-verified survivors into `grant_sync_queue` so the
    // grant-worker enriches + lands them. Fail-soft: any enqueue error is
    // swallowed so a write failure NEVER breaks the turn's read answer. The
    // returned commit shape is identical regardless (the enqueue is a side
    // effect, not part of the user-visible response).
    async commit(draft: SkillDraft, _session: SkillSession): Promise<SkillCommit> {
      if (isGrantLiveScanWriteEnabled(env)) {
        const staged = parseDiscoveryDraftAction(draft.draftAction);
        if (staged) {
          try {
            await port.enqueueDiscoveries(staged.items);
          } catch (err) {
            if (!(err instanceof GrantLiveScanPortError)) throw err;
            console.error('[grant_live_scan] write-back enqueue failed (fail-soft):', err.message);
          }
        }
      }
      return {
        text: draft.text,
        citations: draft.citations,
        taskActions: [],
        draftAction: draft.draftAction ?? null,
        blocks: draft.blocks,
      };
    },
  };
}
