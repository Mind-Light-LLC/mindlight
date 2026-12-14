/**
 * Canonical perceive port (Edge / Deno runtime). Lives in `_shared/` so
 * philEnterprise can hydrate without importing `phil-v3/lib/`. This is the ONLY
 * snapshot hydration; wrappers project from the snapshot without a second `.from()`.
 *
 * Hydrates ONE nonprofit's `WorldModelSnapshot` from bounded, org-scoped,
 * soft-delete-filtered reads over a service-role `SupabaseClient`: `nonprofits`,
 * `nonprofit_programs`, `financial_transactions` (no PII), `nonprofit_grant_applications`,
 * `donations` (no PII), `nonprofit_funds`, Mission Ledger (`nonprofit_mission`,
 * `nonprofit_pillars`, `nonprofit_aspirations`, `nonprofit_program_outcomes`),
 * org-record assertions (`perceiveAssertions.ts`), and object summaries.
 *
 * Derived rollups use pure `recomputeOrgRollup` and `buildCrossPillarRollup`.
 * FAIL-SOFT: every slice read degrades gracefully without crashing the turn.
 * Defensive `Record<string, unknown>` reads; no cross-runtime import, `any`, or em dashes.
 */

import type { SupabaseClient } from 'npm:@supabase/supabase-js@2.39.3';
import { createEmptySnapshot, type WorldModelSnapshot } from './world-model/domain/snapshot.ts';
import { deriveOrganizationFlags, type Organization } from './world-model/domain/organization.ts';
import type { Program } from './world-model/domain/program.ts';
import type { FinancialTransaction } from './world-model/domain/financialTransaction.ts';
import { recomputeOrgRollup } from './world-model/state/rollups.ts';
import { buildCrossPillarRollup } from './world-model/domain/crossPillarRollup.ts';
import {
  assessDayOneCoverage,
  public990ListsPrograms,
} from './world-model/domain/dayOneCoverage.ts';
import { PROVIDER_DEFINITIONS } from './connectorRegistry.ts';
import {
  boundContextSnippet,
  readString,
  type AssistLedgerSnippets,
  type AssistPerceivePort,
  type PerceivePort,
  type PerceiveSnapshot,
} from './philV3/mod.ts';
import {
  formatConnectorStatusForPrompt,
  loadConnectorStatus,
  type ConnectorStatusEntry,
} from './loadConnectorStatus.ts';
import { hydrateSnapshotAssertions } from './perceiveAssertions.ts';
import { readFiscalYearEnd } from './fiscalYearEnd.ts';
import {
  mapPerceivedDonation,
  mapPerceivedFund,
  mapPerceivedGrantApplication,
  type PerceiveFund,
} from './philV3/agent/baselineCrossPillar.ts';
import {
  loadPerceiveObjectSummaries,
  readNumberOrNull,
  rowsOf,
} from './perceiveObjectSummaries.ts';

/** Per-list-read caps. The single edit point for the perceive blast radius. */
const PERCEIVE_CAPS = {
  programs: 25,
  /** Bounded recency window of ledger rows; the financial rollup source. */
  financialTransactions: 200,
  grantApplications: 50,
  donations: 25,
  funds: 20,
  pillars: 25,
  aspirations: 25,
  outcomes: 25,
} as const;

/**
 * The perceive result: the hydrated snapshot PLUS the Mission Ledger snippets
 * (which are not a world-model entity class) the grounded context cites from.
 * Structurally identical to the spine's `PerceiveSnapshot`.
 */
export type PerceiveResult = PerceiveSnapshot;

/**
 * The perceive port the assist skill injects: `loadSnapshot` (the spec-named
 * snapshot seam) PLUS `perceive` (the snapshot + Mission Ledger snippets the
 * assist skill consumes in one pass).
 */
export interface PerceivePortFull extends PerceivePort, AssistPerceivePort {}

/** Map a `nonprofits` row into the world-model `Organization`. Defensive; never throws. */
function mapOrganization(row: Record<string, unknown>, generatedAt: string): Organization {
  const id = readString(row, 'id');
  const name = readString(row, 'name');
  const createdAt = readString(row, 'created_at');
  const updatedAt = readString(row, 'last_profile_update') || createdAt;
  const latitude = readNumberOrNull(row.latitude);
  const longitude = readNumberOrNull(row.longitude);
  const geo = latitude !== null && longitude !== null ? { latitude, longitude } : null;
  return {
    id,
    createdAt,
    updatedAt,
    name: name.length > 0 ? name : 'This nonprofit',
    ein: readString(row, 'ein') || null,
    // coalesce(jurisdiction_code, country): rows created before the jurisdiction
    // spine have a NULL jurisdiction_code but a populated country, so no backfill
    // is needed for the resolution to be correct.
    jurisdictionCode: readString(row, 'jurisdiction_code') || readString(row, 'country') || null,
    subdivisionCode: readString(row, 'state') || null,
    mission: readString(row, 'mission_statement') || null,
    tagline: readString(row, 'tagline') || null,
    description: readString(row, 'description') || null,
    issue: readString(row, 'issue') || null,
    solution: readString(row, 'solution') || null,
    category: readString(row, 'category') || null,
    location: readString(row, 'location') || null,
    geo,
    websiteUrl: readString(row, 'website_url') || null,
    planType: readString(row, 'plan_type') || null,
    subscriptionStatus: readString(row, 'subscription_status') || null,
    publicContextEnabled: row.public_context_enabled === true,
    annualBudget: readNumberOrNull(row.annual_revenue),
    fiscalYearEnd: readFiscalYearEnd(row, new Date(generatedAt)),
    foundedYear: readNumberOrNull(row.founded_year),
    qualityScore: readNumberOrNull(row.quality_score),
    isPriority: row.is_priority === true,
    status: readString(row, 'status') || 'active',
  };
}

/** Map a `nonprofit_programs` row into the world-model `Program`. */
function mapProgram(row: Record<string, unknown>, nonprofitId: string): Program {
  const createdAt = readString(row, 'created_at');
  return {
    id: readString(row, 'id'),
    createdAt,
    updatedAt: readString(row, 'updated_at') || createdAt,
    nonprofitId,
    name: readString(row, 'name'),
    description: readString(row, 'description') || null,
    status: readString(row, 'status') || 'active',
    budget: readNumberOrNull(row.budget),
    focusArea: readString(row, 'focus_area') || null,
    startDate: readString(row, 'start_date') || null,
    endDate: readString(row, 'end_date') || null,
  };
}

/** Map a `financial_transactions` row into the world-model `FinancialTransaction`. No PII. */
function mapFinancialTransaction(
  row: Record<string, unknown>,
  nonprofitId: string,
): FinancialTransaction {
  const createdAt = readString(row, 'created_at');
  return {
    id: readString(row, 'id'),
    createdAt,
    updatedAt: readString(row, 'updated_at') || createdAt,
    nonprofitId,
    source: readString(row, 'source') || 'manual',
    transactionType: readString(row, 'transaction_type') || 'income',
    transactionDate: readString(row, 'transaction_date'),
    amount: readNumberOrNull(row.amount) ?? 0,
    category: readString(row, 'category') || null,
    fundType: readString(row, 'fund_type') || 'unrestricted',
    grantId: readString(row, 'grant_id') || null,
    campaignId: readString(row, 'campaign_id') || null,
    programArea: readString(row, 'program_area') || null,
    status: readString(row, 'status') || 'pending',
  };
}

/** True when a connected connector is a financial (books) provider. */
function booksConnectedFromEntries(entries: ConnectorStatusEntry[]): boolean {
  return entries.some((entry) => {
    if (!entry.connected) return false;
    return PROVIDER_DEFINITIONS[entry.provider]?.category === 'financial';
  });
}

const GRANT_APPS_SELECT =
  'id, grant_opportunity_id, program_id, status, amount_requested, amount_awarded, submitted_date, decision_date, reminder_date, created_at, updated_at, grant_opportunity:grant_opportunities(title, funder_name, deadline)';

const DONATIONS_SELECT =
  'id, amount, currency, status, received_date, created_at, program_id, campaign_id, fund_id, is_recurring';

const inFlightPerceive = new WeakMap<SupabaseClient, Map<string, Promise<PerceiveResult>>>();

/**
 * Build the real perceive port over the service-role client. Reads are fail-soft:
 * a failed read leaves the corresponding entity unloaded and the rollup honestly
 * reports the gap; the port returns a partial-but-valid snapshot rather than
 * throwing.
 */
export function createPerceivePort(client: SupabaseClient): PerceivePortFull {
  async function hydratePerceive(nonprofitId: string): Promise<PerceiveResult> {
    const snapshot = createEmptySnapshot(nonprofitId);

    // Every read below is independent of the others, so they are ISSUED together
    // and awaited once (latency: about ten serial round trips became one wave
    // plus the assertion hydration that needs the ledger). Each still resolves
    // to its own `{ data, error }` and is applied in the original order, so the
    // fail-soft contract per slice is unchanged. The connector read is the one
    // that can throw, so it is settled into a value before it joins the wave.
    const connectorRead = loadConnectorStatus(client, nonprofitId).then(
      (entries) => ({ entries, error: null as unknown }),
      (error: unknown) => ({ entries: null, error }),
    );
    const [
      orgResult,
      programsResult,
      financialResult,
      grantAppsResult,
      donationsResult,
      fundsResult,
      ledgerSnippets,
      connector,
      objectSummaries,
    ] = await Promise.all([
      // (1) Organization (one row by id).
      client
        .from('nonprofits')
        .select(
          'id, name, ein, mission_statement, tagline, description, issue, solution, category, ' +
            'location, latitude, longitude, website_url, plan_type, subscription_status, ' +
            'public_context_enabled, annual_revenue, founded_year, quality_score, is_priority, ' +
            'status, created_at, last_profile_update, jurisdiction_code, country, state, ' +
            'tax_form_990_url, compliance_990_url, program_expense_percent, fiscal_year_start_month',
        )
        .eq('id', nonprofitId)
        .maybeSingle(),
      // (2) Programs (recency, capped).
      client
        .from('nonprofit_programs')
        .select('id, name, description, status, budget, start_date, created_at, updated_at')
        .eq('nonprofit_id', nonprofitId)
        .order('created_at', { ascending: false })
        .limit(PERCEIVE_CAPS.programs),
      // (3) Financial transactions (recency, capped; internal-only columns).
      client
        .from('financial_transactions')
        .select(
          'id, source, transaction_type, transaction_date, amount, category, fund_type, ' +
            'grant_id, campaign_id, program_area, status, created_at, updated_at',
        )
        .eq('nonprofit_id', nonprofitId)
        .order('transaction_date', { ascending: false })
        .limit(PERCEIVE_CAPS.financialTransactions),
      // (4) Grant applications summary (recency, capped; includes opportunity details).
      client
        .from('nonprofit_grant_applications')
        .select(GRANT_APPS_SELECT)
        .eq('nonprofit_id', nonprofitId)
        .order('created_at', { ascending: false })
        .limit(PERCEIVE_CAPS.grantApplications),
      // (4b) Bounded recent donations (non-PII fields only; excludes donor names/emails/ids).
      client
        .from('donations')
        .select(DONATIONS_SELECT)
        .eq('nonprofit_id', nonprofitId)
        .order('created_at', { ascending: false })
        .limit(PERCEIVE_CAPS.donations),
      // (4c) Bounded nonprofit funds summary.
      client
        .from('nonprofit_funds')
        .select('id, name, type, balance, program_id, status, net_asset_class, restriction_type')
        .eq('nonprofit_id', nonprofitId)
        .order('created_at', { ascending: false })
        .limit(PERCEIVE_CAPS.funds),
      // (6) Mission Ledger snippets (not a snapshot entity class; the cite source).
      loadLedgerSnippets(client, nonprofitId),
      connectorRead,
      loadPerceiveObjectSummaries(client, nonprofitId),
    ]);

    let publicListedPrograms = false;
    if (!orgResult.error && orgResult.data) {
      const orgRow = orgResult.data as unknown as Record<string, unknown>;
      publicListedPrograms = public990ListsPrograms({
        taxForm990Url: readString(orgRow, 'tax_form_990_url'),
        compliance990Url: readString(orgRow, 'compliance_990_url'),
        programExpensePercent: readNumberOrNull(orgRow.program_expense_percent),
      });
      const org = mapOrganization(orgRow, snapshot.generatedAt);
      snapshot.organization = org;
      snapshot.organizationFlags = deriveOrganizationFlags(org);
      snapshot.loaded.add('organization');
    }

    if (!programsResult.error) {
      snapshot.programs = rowsOf(programsResult).map((r) => mapProgram(r, nonprofitId));
      snapshot.loaded.add('programs');
    }

    if (!financialResult.error) {
      snapshot.financialTransactions = rowsOf(financialResult).map((r) =>
        mapFinancialTransaction(r, nonprofitId),
      );
      snapshot.loaded.add('financial_transactions');
    }

    if (!grantAppsResult.error) {
      snapshot.grantApplications = rowsOf(grantAppsResult).map((r) =>
        mapPerceivedGrantApplication(r, nonprofitId),
      );
      snapshot.loaded.add('grant_applications');
    }
    if (!donationsResult.error) {
      snapshot.donations = rowsOf(donationsResult).map((r) => mapPerceivedDonation(r, nonprofitId));
      snapshot.loaded.add('donations');
    }
    const funds: PerceiveFund[] | undefined = !fundsResult.error
      ? rowsOf(fundsResult).map((r) => mapPerceivedFund(r))
      : undefined;

    // (5) Derived rollups via the EXISTING pure builders (no DB).
    snapshot.orgRollup = recomputeOrgRollup(snapshot);
    snapshot.crossPillarRollup = buildCrossPillarRollup(snapshot);

    // Assertion hydration needs the ledger snippets, so it is the one read that
    // waits for the wave above.
    const assertionHydration = await hydrateSnapshotAssertions(client, nonprofitId, ledgerSnippets);
    snapshot.assertions = assertionHydration.assertions;
    if (assertionHydration.queried) snapshot.loaded.add('assertions');

    let connectorStatusText: string | undefined;
    let booksConnected = false;
    if (connector.entries) {
      booksConnected = booksConnectedFromEntries(connector.entries);
      connectorStatusText = formatConnectorStatusForPrompt(connector.entries);
    } else {
      const message = connector.error instanceof Error ? connector.error.message : 'unknown';
      console.warn('[perceivePort] connector status load failed:', message);
    }

    const knowledgePresent = ledgerSnippets.ledger.length > 0 || ledgerSnippets.outcomes.length > 0;
    const dayOneCoverage = assessDayOneCoverage({
      snapshot,
      hints: { booksConnected, knowledgePresent, publicListedPrograms },
    });

    return {
      snapshot,
      ledgerSnippets,
      connectorStatusText,
      dayOneCoverage,
      ...(funds?.length ? { funds } : {}),
      ...objectSummaries,
    };
  }

  function perceive(nonprofitId: string): Promise<PerceiveResult> {
    const byOrg = inFlightPerceive.get(client) ?? new Map<string, Promise<PerceiveResult>>();
    const active = byOrg.get(nonprofitId);
    if (active) return active;
    inFlightPerceive.set(client, byOrg);
    const pending = hydratePerceive(nonprofitId).finally(() => {
      if (byOrg.get(nonprofitId) === pending) byOrg.delete(nonprofitId);
      if (byOrg.size === 0) inFlightPerceive.delete(client);
    });
    byOrg.set(nonprofitId, pending);
    return pending;
  }

  return {
    perceive,
    loadSnapshot: (nonprofitId: string): Promise<WorldModelSnapshot> =>
      perceive(nonprofitId).then((r) => r.snapshot),
  };
}

/**
 * Load the Mission Ledger snippets (mission + active pillars + active aspirations
 * + recent program outcomes), each carrying its resolvable citation. Same filters
 * as `grantDraftPort.loadSourcePack`. Fail-soft per read.
 */
async function loadLedgerSnippets(
  client: SupabaseClient,
  nonprofitId: string,
): Promise<AssistLedgerSnippets> {
  // Four independent reads, issued together (see `perceive`).
  const [missionResult, pillarsResult, aspirationsResult, outcomesResult] = await Promise.all([
    client
      .from('nonprofit_mission')
      .select('id, mission_statement, theory_of_change, primary_population, geographic_scope')
      .eq('nonprofit_id', nonprofitId)
      .is('deleted_at', null)
      .maybeSingle(),
    client
      .from('nonprofit_pillars')
      .select('id, name, description')
      .eq('nonprofit_id', nonprofitId)
      .is('archived_at', null)
      .is('deleted_at', null)
      .order('display_order', { ascending: true })
      .limit(PERCEIVE_CAPS.pillars),
    client
      .from('nonprofit_aspirations')
      .select('id, title, description')
      .eq('nonprofit_id', nonprofitId)
      .is('retired_at', null)
      .is('deleted_at', null)
      .limit(PERCEIVE_CAPS.aspirations),
    client
      .from('nonprofit_program_outcomes')
      .select('id, metric_name, metric_target, metric_achieved, metric_unit')
      .eq('nonprofit_id', nonprofitId)
      .order('created_at', { ascending: false })
      .limit(PERCEIVE_CAPS.outcomes),
  ]);

  const ledger: AssistLedgerSnippets['ledger'] = [];
  const missionRow = (missionResult.error ? null : missionResult.data) as unknown as Record<
    string,
    unknown
  > | null;
  if (missionRow) {
    const rowId = readString(missionRow, 'id');
    if (rowId.length > 0) {
      const snippet = boundContextSnippet(
        [
          readString(missionRow, 'mission_statement'),
          readString(missionRow, 'theory_of_change'),
          readString(missionRow, 'primary_population'),
          readString(missionRow, 'geographic_scope'),
        ]
          .filter((s) => s.length > 0)
          .join('. '),
      );
      if (snippet.length > 0) {
        ledger.push({ snippet, citation: { kind: 'ledger', table: 'nonprofit_mission', rowId } });
      }
    }
  }
  for (const pillar of rowsOf(pillarsResult)) {
    const rowId = readString(pillar, 'id');
    if (rowId.length === 0) continue;
    const snippet = boundContextSnippet(
      [readString(pillar, 'name'), readString(pillar, 'description')]
        .filter((s) => s.length > 0)
        .join('. '),
    );
    if (snippet.length === 0) continue;
    ledger.push({ snippet, citation: { kind: 'ledger', table: 'nonprofit_pillars', rowId } });
  }
  for (const aspiration of rowsOf(aspirationsResult)) {
    const rowId = readString(aspiration, 'id');
    if (rowId.length === 0) continue;
    const snippet = boundContextSnippet(
      [readString(aspiration, 'title'), readString(aspiration, 'description')]
        .filter((s) => s.length > 0)
        .join('. '),
    );
    if (snippet.length === 0) continue;
    ledger.push({ snippet, citation: { kind: 'ledger', table: 'nonprofit_aspirations', rowId } });
  }

  const outcomes: AssistLedgerSnippets['outcomes'] = [];
  for (const row of rowsOf(outcomesResult)) {
    const outcomeId = readString(row, 'id');
    if (outcomeId.length === 0) continue;
    const metric = readString(row, 'metric_name');
    const achieved = readNumberOrNull(row.metric_achieved);
    const target = readNumberOrNull(row.metric_target);
    const unit = readString(row, 'metric_unit');
    const snippet = boundContextSnippet(
      `${metric}: ${achieved ?? 'n/a'} of ${target ?? 'n/a'} ${unit}`.trim(),
    );
    if (snippet.length === 0) continue;
    outcomes.push({ snippet, citation: { kind: 'outcome', outcomeId } });
  }

  return { ledger, outcomes };
}

/**
 * Typed perceive failure. Carries a FIXED, non-sensitive message only; never the
 * raw DB error string, SQL, or any secret. The default port path degrades rather
 * than raising, but the skill's abstain contract references this type for the
 * hard-error path.
 */
export class PerceivePortError extends Error {
  constructor(stage: string) {
    super(`perceive ${stage} failed`);
    this.name = 'PerceivePortError';
  }
}
