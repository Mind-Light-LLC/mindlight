/**
 * Pledge ingest, shared by every CRM adapter.
 *
 * Written against an injected `fetchPledges` so the whole path is testable
 * without API keys or network, and so adding a provider is a mapper plus one
 * fetch closure rather than another copy of this logic.
 *
 * Installments are replaced, not merged, on each sync: a payment schedule is a
 * single thing the CRM owns, and merging would leave a cancelled installment
 * behind forever. Replacement is scoped to the one pledge being written.
 */
import type { CanonicalPledge } from '../adapters/mappers/pledges.ts';
import type { RowContext } from '../adapters/mappers/rows.ts';
import {
  pledgeGaps,
  pledgeInstallmentRows,
  pledgeRow,
  summarizePledges,
  type PledgeProjectionSummary,
} from '../adapters/mappers/pledgeRows.ts';

export interface PledgeSyncDeps {
  // deno-lint-ignore no-explicit-any
  supabase: any;
  nonprofitId: string;
  connectorId: string;
  runId: string;
  source: string;
  now: () => string;
  /** Business date used to age installments. Injected to keep projection pure. */
  asOf: string;
  fetchPledges: () => Promise<unknown[]>;
  mapPledge: (raw: unknown) => CanonicalPledge;
}

export interface PledgeSyncResult {
  pledgesUpserted: number;
  installmentsUpserted: number;
  /** Outstanding balance on pledges known to be unconditional. */
  receivableRecognized: number;
  /** Outstanding balance held back because conditionality is unknown. */
  receivableWithheld: number;
  summary: PledgeProjectionSummary;
  gaps: string[];
}

/** Donor provider id -> crm_contacts.id, so a pledge links to its donor. */
async function loadContactMap(deps: PledgeSyncDeps): Promise<Map<string, string>> {
  const { data } = await deps.supabase
    .from('crm_contacts')
    .select('id, raw_data')
    .eq('nonprofit_id', deps.nonprofitId);

  const map = new Map<string, string>();
  for (const row of data ?? []) {
    const external = row?.raw_data?.external_id;
    if (external) map.set(String(external), row.id);
  }
  return map;
}

function outstanding(p: CanonicalPledge): number {
  return Math.max(0, p.total_amount - (p.received_amount ?? 0));
}

export async function syncPledges(deps: PledgeSyncDeps): Promise<PledgeSyncResult> {
  const raw = await deps.fetchPledges();
  const pledges = raw.map(deps.mapPledge).filter((p) => p.external_id);

  const summary = summarizePledges(pledges);
  const gaps = pledgeGaps(summary);

  const ctx: RowContext = {
    nonprofitId: deps.nonprofitId,
    connectorId: deps.connectorId,
    runId: deps.runId,
    now: deps.now(),
  };

  if (pledges.length === 0) {
    return {
      pledgesUpserted: 0,
      installmentsUpserted: 0,
      receivableRecognized: 0,
      receivableWithheld: 0,
      summary,
      gaps,
    };
  }

  const contacts = await loadContactMap(deps);

  const rows = pledges.map((p) =>
    pledgeRow(p, ctx, deps.source, p.donor_external_id ? contacts.get(p.donor_external_id) : null),
  );

  const { data: written, error } = await deps.supabase
    .from('pledges')
    .upsert(rows, { onConflict: 'nonprofit_id, source, external_id' })
    .select('id, external_id');

  if (error) {
    return {
      pledgesUpserted: 0,
      installmentsUpserted: 0,
      receivableRecognized: 0,
      receivableWithheld: 0,
      summary,
      gaps: [...gaps, `Pledges could not be written: ${error.message}.`],
    };
  }

  // Provider external id -> our pledge id, so installments attach to the right row.
  const pledgeIds = new Map<string, string>();
  for (const row of written ?? []) {
    if (row?.external_id) pledgeIds.set(String(row.external_id), row.id);
  }

  let installmentsUpserted = 0;
  const installmentRows: Record<string, unknown>[] = [];
  const replacedPledgeIds: string[] = [];

  for (const p of pledges) {
    const pledgeId = pledgeIds.get(p.external_id);
    if (!pledgeId || !p.installments?.length) continue;
    replacedPledgeIds.push(pledgeId);
    installmentRows.push(...pledgeInstallmentRows(p, ctx, pledgeId, deps.source, deps.asOf));
  }

  if (installmentRows.length > 0) {
    // Replace rather than merge: the schedule belongs to the CRM, and a merge
    // would leave a removed installment behind forever. Scoped to the pledges
    // actually being rewritten, so nothing else is touched.
    await deps.supabase.from('pledge_installments').delete().in('pledge_id', replacedPledgeIds);

    const { error: instErr } = await deps.supabase
      .from('pledge_installments')
      .insert(installmentRows);

    if (instErr) {
      gaps.push(`Pledge payment schedules could not be written: ${instErr.message}.`);
    } else {
      installmentsUpserted = installmentRows.length;
    }
  }

  let receivableRecognized = 0;
  let receivableWithheld = 0;
  for (const p of pledges) {
    if (p.is_conditional === false) receivableRecognized += outstanding(p);
    else receivableWithheld += outstanding(p);
  }

  return {
    pledgesUpserted: rows.length,
    installmentsUpserted,
    receivableRecognized: round2(receivableRecognized),
    receivableWithheld: round2(receivableWithheld),
    summary,
    gaps,
  };
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}
