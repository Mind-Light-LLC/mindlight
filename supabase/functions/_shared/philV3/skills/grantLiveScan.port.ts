/**
 * Phil grant_live_scan port (Edge / Deno runtime).
 *
 * The injectable seam that owns ALL of the live-scan skill's I/O so the skill
 * body stays pure:
 *   1. `loadLedger`: DELEGATES to the hardened grant_search port loader (same
 *      nonprofit_mission + nonprofit_pillars reads; one loader, no drift).
 *   2. `searchWeb`: the grounded AWS Sovereign web search
 *      via `_shared/sovereignWebSearch.ts`. The model id is resolved HERE and
 *      pinned: `PHIL_GRANT_SCAN_MODEL` env override, else
 *      `DEFAULT_LIVE_SCAN_MODEL` on our AWS Gemma-4 31B Multi-LoRA stack. It
 *      NEVER falls through to `CONTENT_AI_MODEL`, so the model-rot failure mode
 *      cannot reach this lane; a provider failure logs the model id loudly and
 *      throws typed.
 *   3. `loadTrackedKeys`: what THIS org already holds (`nonprofit_grants`) and
 *      dismissed (`grant_discovery_dismissals`), to dedupe live finds. Since
 *      2026-10-05 the catalog (`grant_opportunities`) is never read: no catalog,
 *      live lookup at ask time (docs/engineering/GRANT_LIVE_LOOKUP.md).
 *   4. `searchGrantsGov` and `fetchPage`: the federal lane and the SSRF-guarded
 *      page confirm, implemented in `grantLiveScanLookup.port.ts`.
 *
 * No `any`. No em dashes.
 */

import type { SupabaseClient } from 'npm:@supabase/supabase-js@2.39.3';
import type { OpenRouterWebCitation } from '../../openRouterCitations.ts';
import { DEFAULT_SOVEREIGN_DRAFTER_MODEL } from '../../sovereignAiTransport.ts';
import { sovereignGenerateJson } from '../../sovereignGenerateJson.ts';
import { sovereignGroundedWebSearch } from '../../sovereignWebSearch.ts';
import type { PhilTokenUsage } from '../../philTokenUsage.ts';
import { createGrantSearchPort, GrantSearchPortError } from './grantSearch.port.ts';
import type { LedgerSnapshot, OrgRecordSnapshot } from './grantSearch.port.ts';
import type { CorpusKeyRow, LiveScanEnvGetter } from './grantLiveScan.io.ts';
import type { DiscoveryEnqueueItem } from './grantLiveScanWriteback.io.ts';
import type { FoundationProofSource } from './grantFoundationProof.io.ts';
import type { GrantsGovHit, GrantsGovSearchRequest } from './grantsGovSearch.ts';
import {
  fetchCandidatePage,
  loadTrackedKeysFor,
  searchGrantsGovLane,
  type TrackedKeys,
} from './grantLiveScanLookup.port.ts';
import { findFoundationByName } from '../../irs990/propublicaNameLookup.ts';
import { fetchFilingXml, resolveFilingLocation } from '../../irs990/filingLocator.ts';
import { parseFoundationGrants, parseFoundationSummary } from '../../irs990/partXvGrants.ts';

/** Env override for the grounded scan model (server-side, not a secret). */
export const GRANT_SCAN_MODEL_FLAG = 'PHIL_GRANT_SCAN_MODEL';

/**
 * Pinned default for the grounded scan on Mind Light's AWS Sovereign Gemma-4 31B stack.
 */
export const DEFAULT_LIVE_SCAN_MODEL = DEFAULT_SOVEREIGN_DRAFTER_MODEL;

/** Typed port failure; `reason` keys the skill's abstain copy. */
export class GrantLiveScanPortError extends Error {
  readonly reason:
    'ledger_read_failed' | 'web_search_failed' | 'corpus_read_failed' | 'enqueue_failed';
  constructor(
    reason: 'ledger_read_failed' | 'web_search_failed' | 'corpus_read_failed' | 'enqueue_failed',
    message: string,
  ) {
    super(message);
    this.name = 'GrantLiveScanPortError';
    this.reason = reason;
  }
}

/** What one enqueue returns to the skill: the count of queued discoveries. */
export interface DiscoveryEnqueueResult {
  enqueued: number;
}

/** What one grounded web search returns to the skill. */
export interface LiveScanWebResult {
  text: string;
  citations: OpenRouterWebCitation[];
  usage: PhilTokenUsage | null;
  /** The model id the port requested (threaded to the audit event). */
  modelId: string;
}

/** The injectable port. The skill depends only on this interface. */
export interface GrantLiveScanPort {
  loadLedger(nonprofitId: string): Promise<LedgerSnapshot>;
  /**
   * The org's own `nonprofits` record, used to ground a scan for an org with no
   * Mission Ledger. Measured on prod 2026-08-19: 2 of 629 organizations have a
   * ledger row, so before this the lane abstained for 627 of them and live
   * discovery was unreachable for all but two workspaces.
   *
   * Optional, following `proposeFunders` and `loadVoiceProfile`: a port built
   * before this need not implement it, and the skill falls back to the old
   * abstain. DELEGATES to the same hardened grant_search loader `loadLedger`
   * uses, so there is one org read, not two that can drift.
   */
  loadOrgRecord?(nonprofitId: string): Promise<OrgRecordSnapshot | null>;
  searchWeb(args: { systemInstruction: string; userText: string }): Promise<LiveScanWebResult>;
  /**
   * ENUMERATE: a plain model call, NO web plugin, that proposes funders by name.
   *
   * Optional on purpose, following `loadVoiceProfile`: a port or fake built before
   * this need not implement it, and the skill runs the broad sweep alone when it is
   * absent. That also makes the enumerate lane genuinely additive rather than a
   * rewrite of the working path.
   *
   * It is NOT a search. Latent knowledge is what a model is good at when the task is
   * "who are the grantmakers here", and paying for a web search to answer that is
   * both slower and worse. Every FACT still comes from the verify pass.
   */
  proposeFunders?(args: {
    systemInstruction: string;
    userText: string;
  }): Promise<{ text: string; usage: PhilTokenUsage | null; modelId: string }>;
  /**
   * LEGACY dedupe source, kept optional so ports and fixtures written before
   * 2026-10-05 still compile and still dedupe. The real port no longer has it: it
   * read the catalog, and there is no catalog. `loadTrackedKeys` wins when both exist.
   */
  loadCorpusKeyRows?(): Promise<CorpusKeyRow[]>;
  /** What this org tracks and dismissed. Org-scoped; never the catalog. */
  loadTrackedKeys?(nonprofitId: string): Promise<TrackedKeys>;
  /** The federal lane: Grants.gov search2. Optional; absent means no federal lane. */
  searchGrantsGov?(request: GrantsGovSearchRequest): Promise<GrantsGovHit[]>;
  /** SSRF-guarded fetch of one candidate page; null when it cannot be read. */
  fetchPage?(url: string): Promise<string | null>;
  /**
   * GOVERNED write-back (Engine 2): enqueue each web-verified discovery into
   * `grant_sync_queue` as a `system_ingest` item the `grant-worker` drains for
   * full NOFO enrichment. Only ever called from `commit()` behind the WRITE
   * flag. Throws `GrantLiveScanPortError('enqueue_failed', ...)` on a DB error;
   * the skill catches it (fail-soft) so a write failure never breaks the turn.
   */
  enqueueDiscoveries(items: readonly DiscoveryEnqueueItem[]): Promise<DiscoveryEnqueueResult>;
  /**
   * Fetch and parse a funder's latest 990-PF by NAME: ProPublica resolves the
   * EIN and the filing, the IRS XML is parsed for Part XV grants. Null when the
   * name does not resolve to one 501(c)(3), the filing is not e-filed, or any
   * fetch fails; a missing proof is a missing line, never a failed scan.
   */
  proveFoundation?(funderName: string): Promise<FoundationProofSource | null>;
}

/** Resolve the scan model: env override, else the pinned default. Never CONTENT_AI_MODEL. */
export function resolveLiveScanModel(env: LiveScanEnvGetter): string {
  const override = env(GRANT_SCAN_MODEL_FLAG)?.trim();
  return override && override.length > 0 ? override : DEFAULT_LIVE_SCAN_MODEL;
}

/** Real port over the service-role client + AWS Sovereign AI. */
export function createGrantLiveScanPort(
  client: SupabaseClient,
  env: LiveScanEnvGetter = (key) => Deno.env.get(key),
): GrantLiveScanPort {
  const searchPort = createGrantSearchPort(client);

  return {
    async loadLedger(nonprofitId: string): Promise<LedgerSnapshot> {
      try {
        return await searchPort.loadLedger(nonprofitId);
      } catch (err) {
        if (err instanceof GrantSearchPortError) {
          throw new GrantLiveScanPortError('ledger_read_failed', err.message);
        }
        throw err;
      }
    },

    async loadOrgRecord(nonprofitId: string): Promise<OrgRecordSnapshot | null> {
      if (typeof searchPort.loadOrgRecord !== 'function') return null;
      try {
        return await searchPort.loadOrgRecord(nonprofitId);
      } catch (err) {
        if (err instanceof GrantSearchPortError) {
          throw new GrantLiveScanPortError('ledger_read_failed', err.message);
        }
        throw err;
      }
    },

    async proposeFunders(args: {
      systemInstruction: string;
      userText: string;
    }): Promise<{ text: string; usage: PhilTokenUsage | null; modelId: string }> {
      // The SAME pinned model as the sweep, passed explicitly to `sovereignGenerateJson`
      // so `resolveContentAiModel` never falls through to `CONTENT_AI_MODEL`.
      const modelId = resolveLiveScanModel(env);
      try {
        const result = await sovereignGenerateJson({
          systemInstruction: args.systemInstruction,
          userText: args.userText,
          modelId,
          temperature: 0.3,
          // Names and one-line reasons only. A larger budget here buys nothing and
          // invites the model to start asserting the facts this call must not assert.
          maxOutputTokens: 900,
        });
        return { text: result.text, usage: null, modelId };
      } catch (err) {
        const message = err instanceof Error ? err.message : String(err);
        throw new GrantLiveScanPortError('web_search_failed', `enumerate (${modelId}): ${message}`);
      }
    },

    async searchWeb(args: {
      systemInstruction: string;
      userText: string;
    }): Promise<LiveScanWebResult> {
      const modelId = resolveLiveScanModel(env);
      try {
        const result = await sovereignGroundedWebSearch({
          systemInstruction: args.systemInstruction,
          userText: args.userText,
          modelId,
          json: true,
          temperature: 0.2,
          maxOutputTokens: 3200,
          maxResults: 8,
          env,
        });
        return {
          text: result.text,
          citations: result.citations,
          usage: result.usage,
          modelId,
        };
      } catch (err) {
        const message = err instanceof Error ? err.message : String(err);
        // Loud on purpose: a rotted / missing model id must be greppable in the
        // edge logs, never a silent abstain (the grant-worker rot lesson).
        console.error(`[grant_live_scan] grounded web search failed (model: ${modelId}):`, message);
        throw new GrantLiveScanPortError('web_search_failed', message);
      }
    },

    async loadTrackedKeys(nonprofitId: string): Promise<TrackedKeys> {
      try {
        return await loadTrackedKeysFor(client, nonprofitId);
      } catch (err) {
        const message = err instanceof Error ? err.message : String(err);
        throw new GrantLiveScanPortError('corpus_read_failed', message);
      }
    },

    searchGrantsGov: searchGrantsGovLane,
    fetchPage: fetchCandidatePage,

    async enqueueDiscoveries(
      items: readonly DiscoveryEnqueueItem[],
    ): Promise<DiscoveryEnqueueResult> {
      if (items.length === 0) return { enqueued: 0 };
      // Reuse the EXACT enqueue shape the grant-worker consumes: type
      // 'system_ingest' + source_url (the verified application page). The
      // attribution columns (source, discovered_*) ride alongside so the landed
      // opportunity is labeled `phil_live_scan` and traceable to the discovering
      // org, never an anonymous curated-corpus row. `uploaded_by` stays null
      // (this is a system ingest, not a user upload).
      const rows = items.map((item) => ({
        type: 'system_ingest',
        status: 'pending',
        source_url: item.applicationUrl,
        source: item.source,
        discovered_nonprofit_id: item.nonprofitId,
        discovered_title: item.title,
        discovered_funder_name: item.funderName,
        discovered_deadline: item.deadline,
        discovered_citation_url: item.citationUrl,
      }));
      const { data, error } = await client.from('grant_sync_queue').insert(rows).select('id');
      if (error) {
        throw new GrantLiveScanPortError('enqueue_failed', error.message);
      }
      return { enqueued: Array.isArray(data) ? data.length : 0 };
    },

    async proveFoundation(funderName: string): Promise<FoundationProofSource | null> {
      const hit = await findFoundationByName(funderName);
      if (!hit) return null;

      // (1) The platform's own cache first: rows the 990-PF backfill landed for
      // this EIN. One read for the profile, one for its latest year's grants.
      const cached = await readCachedFiling(client, hit.ein, hit.name);
      if (cached) return cached;

      // (2) Else the filing itself, when a fetchable XML mirror is configured.
      // ProPublica's XML download sits behind a Cloudflare challenge (measured
      // 2026-09-05: HTTP 403, cf-mitigated: challenge, with or without a browser
      // user agent), so it is not a server-side source and is not the default.
      const template = env('IRS_990_XML_BASE')?.trim();
      if (!template) return null;
      const located = await resolveFilingLocation({ ein: hit.ein, xmlBaseTemplate: template });
      if (!located.ok) return null;
      const fetched = await fetchFilingXml(located.location.xmlUrl);
      if (!fetched.ok) return null;
      const summary = parseFoundationSummary(fetched.xml);
      if (!summary) return null;
      const grants = parseFoundationGrants(fetched.xml);
      // A filing with no Part XV grants proves nothing about who it funds. A
      // 990 (not a PF) parses to zero grants too, which is the same answer.
      if (grants.length === 0) return null;
      return {
        ein: hit.ein,
        name: summary.name || hit.name,
        xmlUrl: located.location.xmlUrl,
        summary,
        grants,
      };
    },
  };
}

/**
 * The backfill's cache, read back as a filing. `foundation_profiles` carries the
 * summary for the EIN; `foundation_grants_history` carries Part XV for its
 * latest fiscal year. The citation URL is ProPublica's public page for the
 * filing, which a person can open even though its XML endpoint refuses servers.
 */
async function readCachedFiling(
  client: SupabaseClient,
  ein: string,
  fallbackName: string,
): Promise<FoundationProofSource | null> {
  const profile = await client
    .from('foundation_profiles')
    .select('ein, name, fiscal_year, state, total_assets')
    .eq('ein', ein)
    .maybeSingle();
  if (profile.error || !profile.data) return null;
  const record = profile.data as Record<string, unknown>;
  const fiscalYear = typeof record.fiscal_year === 'number' ? record.fiscal_year : null;

  let query = client
    .from('foundation_grants_history')
    .select(
      'recipient_name, recipient_city, recipient_state, grant_amount, grant_purpose, fiscal_year',
    )
    .eq('foundation_ein', ein)
    .limit(2000);
  if (fiscalYear !== null) query = query.eq('fiscal_year', fiscalYear);
  const history = await query;
  if (history.error || !Array.isArray(history.data) || history.data.length === 0) return null;

  const grants = history.data.map((row) => {
    const r = row as Record<string, unknown>;
    return {
      recipientName: typeof r.recipient_name === 'string' ? r.recipient_name : '',
      recipientCity: typeof r.recipient_city === 'string' ? r.recipient_city : undefined,
      recipientState: typeof r.recipient_state === 'string' ? r.recipient_state : undefined,
      purpose: typeof r.grant_purpose === 'string' ? r.grant_purpose : undefined,
      amount: typeof r.grant_amount === 'number' ? r.grant_amount : Number(r.grant_amount ?? 0),
    };
  });
  const name = typeof record.name === 'string' && record.name ? record.name : fallbackName;
  return {
    ein,
    name,
    xmlUrl: `https://projects.propublica.org/nonprofits/organizations/${ein}`,
    summary: {
      ein,
      name,
      taxYear: fiscalYear,
      state: typeof record.state === 'string' ? record.state : undefined,
      totalAssets: typeof record.total_assets === 'number' ? record.total_assets : undefined,
    },
    grants,
  };
}
