/**
 * Phil aware-agent in-turn READ tools (Edge / Deno runtime). Slice 2.3.
 *
 * The P0 world-model READ verbs, re-surfaced as `ProviderTool`s the model can
 * call mid-turn. Each tool is a THIN wrapper: it exposes the catalog capability's
 * own JSON-Schema as the tool `inputSchema`, and its executor calls the EXISTING
 * world-model registry `invoke(name, args, ctx)` (read-only, RLS-safe by
 * construction because membership is verified upstream at ingress and the
 * `CapabilityContext` carries the verified `nonprofitId`). There is NO new query
 * here and NO new RLS surface; this module re-uses the registry, it does not
 * re-implement it.
 *
 * READ-ONLY this slice. No write tools (that is slice 2.4). The canonical
 * workspace-read capabilities (`world-model/registry/catalog.ts`):
 *   list_open_grants, list_active_programs, list_recent_transactions,
 *   get_burn_summary, get_program_cost_snapshot, get_giving_summary,
 *   list_recent_donations, list_recent_events,
 * plus donor RFM reads:
 *   list_top_donors, list_lapsed_donors, list_donor_call_list,
 * plus the S3b read-coverage verbs (campaigns, team roster, volunteer roster):
 *   list_active_campaigns, list_team_members, list_volunteers,
 * plus the mid-market operating reads (board pack, reporting attention, stewardship):
 *   get_board_money_pack, get_reporting_readiness, list_unthanked_gifts,
 * plus the Slice C verification-tab reads (trust status, signed attestations):
 *   get_verification_status, list_verification_attestations.
 *
 * The executor maps a successful `CapabilityResult.provenance` into the turn
 * retrieval set as `RetrievedSource[]`. A ROW-ADDRESSABLE source carries a typed
 * `PhilCitation` bound to the row's real id, so the turn verifier (slice 2.5)
 * can resolve a specific org claim against it and cite-or-strip a forged one. The
 * citable verbs and their kinds (`CITABLE_ROW_SPECS`):
 *   - `list_active_programs` -> `program`
 *   - `list_recent_donations` / `list_unthanked_gifts` (real `donations` row) and
 *     `list_top_donors` / `list_lapsed_donors` / `list_donor_call_list` (a donor
 *     card, keyed by its `crm_contacts` id) -> `donation`
 *   - `list_recent_transactions` -> `financial`
 *   - `list_recent_events` -> `event`
 *   - `list_active_campaigns` -> `campaign`
 *   - `list_team_members` -> `team`
 *   - `get_verification_status` (the org's trust-signals row, keyed by its
 *     nonprofit id) -> `nonprofit` (the kind whose contract covers the PUBLIC
 *     verification score)
 * A COARSE source (a finance rollup like `get_burn_summary` / `get_board_money_pack`
 * / `get_giving_summary`,
 * a grant pipeline, the volunteer roster, an empty list) carries `citation: null`:
 * the data is surfaced to the model, but it is framing, not a forgeable typed
 * citation. This is honest by construction: the model can only cite ids that exist,
 * read straight off the RLS-scoped payload it also sees verbatim; an id-less row is
 * never given a forged citation.
 *
 * On a capability error the executor feeds back a BOUNDED message (never the raw
 * DB error, SQL, or any secret) and marks the result so the loop can flag the
 * tool result as an error; the model adapts or answers from what it has.
 *
 * Consumes the spine ONLY via sibling agent modules + `../citation.ts` +
 * `../providers/types.ts` + the registry types. No cross-runtime import. No
 * `any`. No em dashes.
 */

import type { PhilV3Citation } from '../citation.ts';
import type { ProviderTool } from '../providers/types.ts';
import type { Capability, CapabilityResult } from '../../world-model/registry/types.ts';
import {
  CAPABILITY_CATALOG,
  DONOR_PORTAL_EXTENDED_CATALOG,
} from '../../world-model/registry/catalog.ts';
import { CONNECTOR_READ_CAPABILITY_NAMES } from '../../world-model/registry/connectorReadCapabilities.ts';
import { boundReadPayload } from './readToolPayload.ts';
import { type LimitSchema, type ReadCoverage, readCoverage, withCoverage } from './readCoverage.ts';
import { rowEvidence } from './sampleTotalGuard.ts';
import { AGGREGATE_READS, aggregateSource, PIPELINE_ROW_SPECS } from './citableReads.ts';
import type {
  AgentReadTool,
  ReadToolContext,
  ReadToolResult,
  RegistryInvoke,
  RetrievedSource,
} from './types.ts';

/**
 * The P0 read verbs exposed in-turn. Exactly the canonical workspace-read
 * capabilities; the names match the catalog so the wrap stays thin (no aliasing
 * layer to drift). A future slice can widen this list; it is a closed set per
 * turn so the model is only ever offered real, registered tools.
 */
export const P0_READ_CAPABILITY_NAMES: readonly string[] = [
  // Whether the org's books / bank / payments / CRM are actually connected.
  // Phil had no integration verb at all, so "why don't you know our finances"
  // could only be declined. Status only; it can never connect anything, and its
  // handler names every column so no OAuth token can reach the model.
  'get_integration_status',
  'read_connected_source',
  'list_open_grants',
  // The awarded grants on the books, the rows propose_grant_allocation draws
  // from. Added 2026-09-14 after the state eval showed the write verb offered
  // and unreachable: nothing listed nonprofit_grants in status awarded.
  'list_awarded_grants',
  // Readers before writers (2026-09-15): the ledger rows Phil could write
  // toward (allocations) or be asked about (funds, budgets, the coordination
  // loop) and could not read. All four are row-bearing; only the allocation
  // read is row-citable (the `grant_allocation` kind already exists).
  'list_funds',
  'list_budgets',
  'list_grant_allocations',
  'list_coordination_loops',
  // The grant pipeline a user can actually see. `list_open_grants` above reads
  // `nonprofit_grants`, which has held zero rows on production since it was
  // created, so it answered "no open grants" to every organization forever while
  // the Grants board showed real work. This one reads
  // `nonprofit_grant_applications`, the table the NOFO intake and the board both
  // write. Attested at .claude/plans/2026-07-30-phil-read-scope/.
  // The legacy verb stays registered because retiring a capability name is a
  // breaking change to TOOL_SURFACE_MAP, the manifest, and the routing goldens.
  'list_grant_applications',
  // The approvals Phil itself queued. workItemBridge writes phil_work_items on
  // every staged action and Home renders them, but no read verb existed, so the
  // turn that created an item could not answer "what is waiting on me?" about
  // its own output. Pre-approval drafts are excluded by the verb, matching the
  // ledger's own decision at agentTaskFeed.ts:21-23.
  'list_open_work_items',
  'list_active_monitors',
  'list_active_programs',
  'list_recent_transactions',
  'get_burn_summary',
  'get_program_cost_snapshot',
  // Whole-period giving totals (T450), summed on the server with the Money In
  // rule. Before it, a "how much did we raise" turn could only add up the
  // bounded list_recent_donations sample. Coarse: an aggregate has no row id.
  'get_giving_summary',
  'list_recent_donations',
  'list_top_donors',
  'list_lapsed_donors',
  'list_recent_events',
  // The org's own calendar (T18): events with drafts, grant deadlines and task due
  // dates, each filtered to what the asking seat can already see. Coarse.
  'check_org_calendar',
  // S3b read coverage: the last three workspace activities without a read verb.
  // `list_active_campaigns` -> `campaign` and `list_team_members` -> `team` are now
  // row-addressable (CITABLE_ROW_SPECS); `list_volunteers` stays coarse (no
  // volunteer citation kind in the closed set).
  'list_active_campaigns',
  'list_team_members',
  'list_volunteers',
  'discover_volunteer_opportunities',
  // The Giving Map, which had no verb at all. Phil could read every other
  // dashboard surface and was structurally blind to the one that connects this
  // organization to any other, so "who else works on this near us" could only be
  // declined. Bounding box over `nonprofits`, because the two existing map RPCs
  // do not answer: `find_similar_nonprofits` scores on unpopulated embeddings
  // and returns nothing, and `get_nonprofits_in_viewport` selects a column that
  // does not exist and raises on every call (both checked on prod 2026-09-04).
  'get_map_presence',
  'list_nearby_orgs',
  // The World Lens (WL-03, 2026-10-12): what the world measures under the map.
  // Public verbs; a value is a publisher's row (World Bank, UNICEF, HDX) with a
  // year and a rowRef, or a named gap, never a model guess. Their figures are
  // citable because the verbs are in AGGREGATE_READS (citableReads.ts), so a
  // number Phil repeats must be one the read returned.
  'world_indicator',
  'world_rank',
  'world_places_where',
  'world_who_works_here',
  'map_focus',
  // Program-workspace coverage: one open program, tab by tab. Before these,
  // every workspace tab (overview, spine, home, artifacts, activity, sources)
  // was unanswerable because `workspace_config` was never read. `get_program_detail`
  // -> `program` and `list_program_campaigns` -> `campaign` are row-addressable
  // (CITABLE_ROW_SPECS); `list_program_artifacts` and `get_program_surface_activity`
  // stay coarse (no artifact or record citation kind in the closed set).
  'get_program_detail',
  'list_program_artifacts',
  'get_program_surface_activity',
  'list_program_campaigns',
  // Mid-market operating reads (board pack, reporting attention, stewardship).
  // ARRIVAL-SAFE: these register in the catalog on the in-flight financials
  // branch; until that lands, createReadTools skips absent names, so naming them
  // here is inert. The moment the catalog registers them they are offered
  // in-turn with no further wiring. `list_unthanked_gifts` -> `donation` is
  // row-addressable; `get_board_money_pack` / `get_reporting_readiness` are
  // aggregate rollups and stay coarse. Cite-or-abstain discipline is unchanged.
  'get_board_money_pack',
  'get_reporting_readiness',
  'list_unthanked_gifts',
  // Slice C verification-tab coverage. `get_verification_status` -> `nonprofit`
  // is row-addressable (the org's PUBLIC verification score; see CITABLE_ROW_SPECS);
  // `list_verification_attestations` stays coarse (no attestation citation kind in
  // the closed set). Both register in the catalog on this branch, so they light up
  // in-turn immediately (not arrival-safe-inert).
  'get_verification_status',
  'list_verification_attestations',
  // CA-011 (2026-09-22): the compliance engine's posture. Verdicts are derived
  // by packages/compliance from the org's own records; `unknown` stays unknown.
  // Coarse: a posture is not a row, and no compliance citation kind exists yet
  // (typed receipt citations wait on CA-005).
  'get_compliance_posture',
  // Who to contact this week, and for how much. `donor_call_list` (the view) has
  // carried the segmentation, the suggested ask and the call priority since
  // 20260823070608, and `list_donor_call_list` has been registered in
  // CAPABILITY_CATALOG the whole time, but it was never named here, so the best
  // donor-targeting read in the system was unreachable from a chat turn: the one
  // question it answers ("who do I ask, and for how much") fell through to
  // `list_top_donors`, which ranks by lifetime total and knows nothing about
  // lapsing. Row-addressable via `crmContactId` (see CITABLE_ROW_SPECS); a
  // name-only donor carries no contact id and is skipped rather than forged.
  'list_donor_call_list',
  'prepare_giving_link',
  // One read per connector spec (2026-09-23), generated from the spec registry
  // so a new connector spec needs no edit here. Offered per turn only to an
  // organization whose connection for that provider is live
  // (phil/lib/connectorToolFilter.ts); the handler re-checks and answers
  // "not connected" honestly if it is ever reached without one.
  ...CONNECTOR_READ_CAPABILITY_NAMES,
];

/** Cap on the snippet length of a retrieved source (bounded context discipline). */
const SOURCE_SNIPPET_MAX = 280;

/** Cap on how many row-addressable citations one read contributes to the turn set. */
const MAX_CITATIONS_PER_READ = 10;

/** Bound a snippet to the source cap without an ellipsis character. */
function boundSnippet(value: string): string {
  const trimmed = value.trim();
  return trimmed.length > SOURCE_SNIPPET_MAX ? trimmed.slice(0, SOURCE_SNIPPET_MAX) : trimmed;
}

/** Read a non-empty string field from an unknown row; '' when absent. */
function readId(row: Record<string, unknown>, key: string): string {
  const value = row[key];
  return typeof value === 'string' && value.trim().length > 0 ? value.trim() : '';
}

/** Read a string-or-fallback display field from an unknown row. */
function readLabel(row: Record<string, unknown>, key: string, fallback: string): string {
  const value = row[key];
  return typeof value === 'string' && value.trim().length > 0 ? value.trim() : fallback;
}

/** Coerce the capability `data.<key>` field to an array of rows; [] otherwise. */
function rowsFrom(data: Record<string, unknown>, key: string): Array<Record<string, unknown>> {
  const value = data[key];
  if (!Array.isArray(value)) return [];
  return value.filter((r): r is Record<string, unknown> => typeof r === 'object' && r !== null);
}

/**
 * Per-verb row-addressable citation config. Maps a read verb to the `data` key
 * holding its bounded row list, the row field carrying the citeable id, a display
 * field for the source snippet, and a builder wrapping that id in the matching
 * typed `PhilCitation` kind. A verb ABSENT here falls through to the coarse
 * framing default (`citation: null`), so nothing is forced citable and an aggregate
 * verb (`get_burn_summary`, `get_board_money_pack`) or a kind-less roster
 * (`list_volunteers`) stays coarse.
 *
 * Every id is read straight off the RLS-scoped tool payload the model also sees
 * verbatim; a row with an empty id is skipped, so a citation is never forged.
 *
 * The donor RFM verbs (`list_top_donors`, `list_lapsed_donors`) address a donor
 * CARD whose stable row id is the `crm_contacts` id (`contactId`); the closed
 * citation set has no donor kind, and the `donation` kind's contract explicitly
 * covers an "at-risk-donor card" (see citation.ts), so a donor card is surfaced
 * under `donation` with its real contact id. `list_recent_donations` and
 * `list_unthanked_gifts` address a real `donations` row id.
 */
interface CitableRowSpec {
  readonly rowsKey: string;
  readonly idField: string;
  readonly labelField: string;
  readonly build: (id: string) => PhilV3Citation;
}

/**
 * Exported so a skill's `allowedCitationKinds` can be pinned against the kinds the
 * read tools ACTUALLY mint. A kind minted here but absent from a skill's allow-list
 * is vetoed at the evidence gate and the turn is emitted BLOCKED, even though the
 * tool live-confirmed the row (this is how the `nonprofit` kind killed every
 * verification answer). The golden-case guard cannot catch that class because it
 * derives its expected kinds from the goldens themselves, so an uncovered kind is
 * invisible. This export makes the mint-vs-allow invariant directly testable.
 */
export const CITABLE_ROW_SPECS: Readonly<Record<string, CitableRowSpec>> = {
  list_recent_donations: {
    rowsKey: 'donations',
    idField: 'id',
    labelField: 'donorName',
    build: (donationId) => ({ kind: 'donation', donationId }),
  },
  list_unthanked_gifts: {
    rowsKey: 'gifts',
    idField: 'id',
    labelField: 'donorName',
    build: (donationId) => ({ kind: 'donation', donationId }),
  },
  list_top_donors: {
    rowsKey: 'donors',
    idField: 'contactId',
    labelField: 'name',
    build: (donationId) => ({ kind: 'donation', donationId }),
  },
  list_lapsed_donors: {
    rowsKey: 'donors',
    idField: 'contactId',
    labelField: 'name',
    build: (donationId) => ({ kind: 'donation', donationId }),
  },
  // Same donor-card citation shape as the two verbs above, keyed by the donor's
  // `crm_contacts` id. The call list reports `crmContactId` (nullable: a donor
  // resolved by name alone has no contact row), and an id-less row is skipped by
  // the loop below, so a name-only donor degrades the read to a coarse source
  // rather than minting a citation that resolves to nothing.
  list_donor_call_list: {
    rowsKey: 'donors',
    idField: 'crmContactId',
    labelField: 'name',
    build: (donationId) => ({ kind: 'donation', donationId }),
  },
  list_recent_transactions: {
    rowsKey: 'transactions',
    idField: 'id',
    labelField: 'vendorName',
    build: (transactionId) => ({ kind: 'financial', transactionId }),
  },
  list_recent_events: {
    rowsKey: 'events',
    idField: 'id',
    labelField: 'title',
    build: (eventId) => ({ kind: 'event', eventId }),
  },
  list_active_campaigns: {
    rowsKey: 'campaigns',
    idField: 'id',
    labelField: 'name',
    build: (campaignId) => ({ kind: 'campaign', campaignId }),
  },
  // One open program, addressed by its own id. `list_program_artifacts` and
  // `get_program_surface_activity` are deliberately ABSENT (coarse only).
  get_program_detail: {
    rowsKey: 'programs',
    idField: 'id',
    labelField: 'name',
    build: (programId) => ({ kind: 'program', programId }),
  },
  list_program_campaigns: {
    rowsKey: 'campaigns',
    idField: 'id',
    labelField: 'name',
    build: (campaignId) => ({ kind: 'campaign', campaignId }),
  },
  list_team_members: {
    rowsKey: 'teamMembers',
    idField: 'id',
    labelField: 'name',
    build: (memberId) => ({ kind: 'team', memberId }),
  },
  // A grant allocation row, through the kind `grant_spend` already mints, so a
  // figure the model states about an allocation is traceable to its row.
  // Coordination loops have no kind in the closed set and stay coarse.
  // A grant on the books (`nonprofit_grants`), through the `grant` kind added
  // 2026-09-15 as a deliberate contract change: an award figure traces to its
  // own row instead of the coarse "list_awarded_grants from ..." line.
  list_awarded_grants: {
    rowsKey: 'grants',
    idField: 'id',
    labelField: 'title',
    build: (grantId) => ({ kind: 'grant', grantId }),
  },
  list_open_grants: {
    rowsKey: 'grants',
    idField: 'id',
    labelField: 'title',
    build: (grantId) => ({ kind: 'grant', grantId }),
  },
  list_grant_allocations: {
    rowsKey: 'allocations',
    idField: 'id',
    labelField: 'costCategory',
    build: (allocationId) => ({ kind: 'grant_allocation', allocationId }),
  },
  // Slice C: the org's verification status row is addressed by its nonprofit id.
  // The `nonprofit` citation kind's contract explicitly covers the PUBLIC
  // verification score (citation.ts), so the trust profile is cited under it with
  // NO new citation kind. An org with no computed signals row yields an empty
  // `signals` list, which degrades to the coarse framing default. Its sibling
  // `list_verification_attestations` is ABSENT here and stays coarse (there is no
  // attestation-level citation kind in the closed set), like `list_volunteers`.
  get_verification_status: {
    rowsKey: 'signals',
    idField: 'nonprofitId',
    labelField: 'summary',
    build: (nonprofitId) => ({ kind: 'nonprofit', nonprofitId }),
  },
  // Grant applications, funds and budgets (2026-10-11), through the kinds
  // `grant_application`, `fund` and `budget`. Before this every pipeline,
  // fund-balance and budget sentence was stripped (agent/citableReads.ts).
  ...PIPELINE_ROW_SPECS,
};

/** The single coarse framing source: data surfaced to the model, no typed citation. */
function coarseSource(
  capabilityName: string,
  data: Record<string, unknown>,
  source: string,
  asOf: string,
): RetrievedSource {
  const count = typeof data.count === 'number' ? data.count : null;
  const countNote = count === null ? '' : ` (${count} record${count === 1 ? '' : 's'})`;
  return {
    label: capabilityName,
    snippet: boundSnippet(`${capabilityName}${countNote} from ${source}, as of ${asOf}.`),
    citation: null,
  };
}

/**
 * Map a successful capability result to the turn retrieval set. A verb registered
 * in `CITABLE_ROW_SPECS` (plus `list_active_programs`) yields one ROW-ADDRESSABLE
 * `PhilCitation` per bounded row that carries a real id, so the turn verifier can
 * resolve a `[kind:<id>]` marker the model emits and cite-or-strip a forged one.
 * Every OTHER verb, and any citable verb whose rows carry no id, yields a single
 * COARSE framing source (`citation: null`) carrying a bounded summary of what was
 * fetched. This still includes `list_volunteers` (no citation kind for volunteers)
 * and the aggregate finance verbs. The row cap is `MAX_CITATIONS_PER_READ`. Pure;
 * never throws; never forges an id.
 */
export function mapResultToSources(
  capabilityName: string,
  result: Extract<CapabilityResult, { ok: true }>,
  coverage: ReadCoverage | null = null,
): RetrievedSource[] {
  // A computed read also yields one `aggregate` source whose snippet is its own
  // figures, so a cited total is admitted only when the read returned it
  // (agent/citableReads.ts, claimGrounding.ts). A partial read's `count` is the
  // rows returned, not the rows that exist, so it never becomes citable evidence.
  const partial = coverage !== null && (coverage.isSample || !coverage.complete);
  const sources = rowOrCoarseSources(capabilityName, result);
  const aggregate = aggregateSource(
    capabilityName,
    partial ? withoutCount(result.data) : result.data,
  );
  const all = aggregate ? [...sources, aggregate] : sources;
  // Coverage rides on every citable source, so admission can refuse a total
  // drawn from a sample (sampleTotalGuard.ts).
  return coverage === null ? all : all.map((s) => (s.citation === null ? s : { ...s, coverage }));
}

/** The payload without its `count`, which on a partial read is only the rows returned. */
function withoutCount(data: Record<string, unknown>): Record<string, unknown> {
  const out = { ...data };
  delete out.count;
  return out;
}

function rowOrCoarseSources(
  capabilityName: string,
  result: Extract<CapabilityResult, { ok: true }>,
): RetrievedSource[] {
  const data = result.data;
  const asOf = result.provenance?.asOf ?? '';
  const source = result.provenance?.source ?? capabilityName;

  if (capabilityName === 'list_active_programs') {
    const programs = rowsFrom(data, 'programs');
    const out: RetrievedSource[] = [];
    for (const row of programs.slice(0, MAX_CITATIONS_PER_READ)) {
      const programId = readId(row, 'id');
      if (programId.length === 0) continue;
      const name = readLabel(row, 'name', 'Untitled program');
      const summary = readLabel(row, 'summary', '');
      const snippet = boundSnippet(summary.length > 0 ? `${name}. ${summary}` : name);
      const citation: PhilV3Citation = { kind: 'program', programId };
      out.push({ label: capabilityName, snippet, citation, evidence: rowEvidence(row) });
    }
    if (out.length === 0) {
      out.push({
        label: capabilityName,
        snippet: boundSnippet(`No active programs found (source ${source}, as of ${asOf}).`),
        citation: null,
      });
    }
    return out;
  }

  // A row-citable verb (donations, donors, transactions, events, campaigns, team,
  // verification status): emit one typed citation per bounded row that carries a real
  // id. An id-less row is skipped (never forged); an all-empty result degrades to the
  // coarse source.
  const spec = CITABLE_ROW_SPECS[capabilityName];
  if (spec) {
    const rows = rowsFrom(data, spec.rowsKey);
    const out: RetrievedSource[] = [];
    for (const row of rows.slice(0, MAX_CITATIONS_PER_READ)) {
      const rowId = readId(row, spec.idField);
      if (rowId.length === 0) continue;
      const snippet = boundSnippet(readLabel(row, spec.labelField, capabilityName));
      out.push({
        label: capabilityName,
        snippet,
        citation: spec.build(rowId),
        evidence: rowEvidence(row),
      });
    }
    if (out.length === 0) return [coarseSource(capabilityName, data, source, asOf)];
    return out;
  }

  // Every other P0 verb is a coarse framing source: the data is surfaced to the
  // model via the tool payload, but it carries no row-addressable typed citation.
  return [coarseSource(capabilityName, data, source, asOf)];
}

/**
 * Build the executor for one capability. On a successful `invoke` it surfaces the
 * capability's `data` to the model verbatim (the model reasons over the real
 * payload) and maps provenance to the turn retrieval set. On an error it returns a
 * BOUNDED payload (no raw DB error) and `ok: false` so the loop flags the tool
 * result; the executor itself never throws (a thrown invoke is caught and bounded
 * too).
 */
function buildRunner(
  capabilityName: string,
  invoke: RegistryInvoke,
  schema?: LimitSchema,
): (args: Record<string, unknown>, ctx: ReadToolContext) => Promise<ReadToolResult> {
  return async (args, ctx) => {
    let result: CapabilityResult;
    try {
      result = await invoke(capabilityName, args, ctx.capabilityContext);
    } catch {
      // The registry invoke already catches handler throws and returns a typed
      // error; this guard covers an unexpected throw in the seam itself.
      return {
        ok: false,
        payload: { error: `The ${capabilityName} lookup did not complete.` },
        retrieved: [],
      };
    }

    if (!result.ok) {
      // Bounded message only: never the raw `result.error` string (it can carry
      // DB / SQL detail). The model adapts or answers from what it has.
      return {
        ok: false,
        payload: { error: `The ${capabilityName} lookup was unavailable.` },
        retrieved: [],
      };
    }

    const bounded = boundReadPayload(result.data);
    const coverage = readCoverage(args, result.data, schema, bounded !== result.data);
    const covered = withCoverage(bounded, coverage);
    const payload =
      typeof covered === 'object' && covered !== null && !Array.isArray(covered)
        ? { ...covered, _citationContract: describeToolCitationContract(capabilityName) }
        : covered;
    return {
      ok: true,
      // BOUNDED. This payload is pushed onto the turn history and RE-SENT on every
      // later round of the ReAct loop, so an uncapped roster read is paid for once
      // per remaining round rather than once. `boundReadPayload` caps rows and total
      // size and, when it caps anything, says so in `_truncated` so the model can
      // narrow its query instead of reporting a partial list as complete. A payload
      // already inside the caps is returned unchanged.
      // COVERED. Every row-bearing payload also says whether it is the whole list
      // (`_coverage`, readCoverage.ts), and the same coverage rides on its sources.
      payload,
      retrieved: mapResultToSources(capabilityName, result, coverage),
    };
  };
}

/**
 * Self-describing citation contract for any model layer or external agent calling a
 * read capability. Keeps the citation format explicit on the function schema and
 * returned payload so the caller never has to guess which `[kind:id]` or
 * `[aggregate:<name>]` marker the verifier indexes.
 */
export function describeToolCitationContract(capabilityName: string): string {
  const rowSpec =
    capabilityName === 'list_active_programs'
      ? {
          rowsKey: 'programs',
          idField: 'id',
          build: (programId: string): PhilV3Citation => ({ kind: 'program', programId }),
        }
      : CITABLE_ROW_SPECS[capabilityName];
  const hasAggregate = AGGREGATE_READS.has(capabilityName);
  if (rowSpec) {
    const sampleKind = rowSpec.build('x').kind;
    const rowMarker = `[${sampleKind}:<${rowSpec.idField}>]`;
    if (hasAggregate) {
      return `Cite individual rows as ${rowMarker} using ${rowSpec.rowsKey}[].${rowSpec.idField}, and cite summary counts or totals as [aggregate:${capabilityName}].`;
    }
    return `Cite each row as ${rowMarker} using ${rowSpec.rowsKey}[].${rowSpec.idField}; do not cite [aggregate:${capabilityName}].`;
  }
  if (hasAggregate) {
    return `Cite facts and figures from this read as [aggregate:${capabilityName}]; do not invent a row citation kind.`;
  }
  return `Framing read only; do not emit [aggregate:${capabilityName}] or an invented row citation marker.`;
}

/** Map a catalog `Capability` into a `ProviderTool` (name + description + schema). */
function toolFromCapability(cap: Capability): ProviderTool {
  const contract = describeToolCitationContract(cap.name);
  return {
    name: cap.name,
    description: `${cap.description} Citation contract: ${contract}`,
    // The catalog's `input` is already the JSON-Schema object shape the provider's
    // `buildAnthropicTools` renames to `input_schema`; pass it through unchanged.
    inputSchema: cap.input as unknown as Record<string, unknown>,
  };
}

/**
 * Build the P0 in-turn read-tool set over an injected registry `invoke`. The
 * deployable entrypoint injects the real `world-model/registry` invoke; tests
 * inject a fake returning a scripted `CapabilityResult` with provenance. Only the
 * read capabilities in `P0_READ_CAPABILITY_NAMES` are exposed; a name absent from
 * the catalog is skipped (defensive; the catalog is the source of truth).
 */
export const DONOR_PORTAL_READ_CAPABILITY_NAMES: readonly string[] = [
  'list_my_donations',
  'list_my_tax_receipts',
  'list_supported_org_updates',
  'prepare_giving_link',
];

const DONOR_PORTAL_PUBLIC_DISCOVERY_NAMES: readonly string[] = [
  'get_verification_status',
  'list_verification_attestations',
  'get_map_presence',
  'list_nearby_orgs',
  'discover_volunteer_opportunities',
  'search_nonprofits',
  'get_nonprofit_profile',
  'world_indicator',
  'world_rank',
  'world_places_where',
  'world_who_works_here',
];

function buildReadToolSet(
  names: readonly string[],
  invoke: RegistryInvoke,
  catalog: readonly Capability[],
): AgentReadTool[] {
  const out: AgentReadTool[] = [];
  for (const name of names) {
    const cap = catalog.find((c) => c.name === name && c.access === 'read');
    if (!cap) continue;
    out.push({
      tool: toolFromCapability(cap),
      capabilityName: cap.name,
      run: buildRunner(cap.name, invoke, cap.input as unknown as LimitSchema),
    });
  }
  return out;
}

export function createReadTools(
  invoke: RegistryInvoke,
  catalog: readonly Capability[] = CAPABILITY_CATALOG,
): AgentReadTool[] {
  return buildReadToolSet(P0_READ_CAPABILITY_NAMES, invoke, catalog);
}

/**
 * Read tools offered only when an org flag is on, built per turn and handed to
 * assist (T24), never by `createReadTools`, so a turn with every flag off is
 * offered exactly the P0 set. `get_teammate_activity` is a registry capability
 * bound to the asker's own client (`createBoundReadTool`); the other two are
 * agent tools (`activityDigestTool.ts`, `whoCanTool.ts`). Each still carries a
 * surface label, a pack and a step label like a P0 read.
 */
export const FLAG_BOUND_READ_TOOL_NAMES: readonly string[] = [
  'get_activity_digest',
  'get_teammate_activity',
  'who_can_do',
];

/**
 * One registry read bound to this turn: the same schema, runner, bounding and
 * citations as a P0 read, over a capability built for this turn only (for
 * example one bound to the asker's own client). Null when it is not a read.
 */
export function createBoundReadTool(cap: Capability, invoke: RegistryInvoke): AgentReadTool | null {
  if (cap.access !== 'read') return null;
  return {
    tool: toolFromCapability(cap),
    capabilityName: cap.name,
    run: buildRunner(cap.name, invoke, cap.input as unknown as LimitSchema),
  };
}

export function createDonorPortalReadTools(
  invoke: RegistryInvoke,
  catalog: readonly Capability[] = DONOR_PORTAL_EXTENDED_CATALOG,
): AgentReadTool[] {
  return buildReadToolSet(
    [...DONOR_PORTAL_READ_CAPABILITY_NAMES, ...DONOR_PORTAL_PUBLIC_DISCOVERY_NAMES],
    invoke,
    catalog,
  );
}
