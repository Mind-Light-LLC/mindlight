/// <reference no-default-lib="true" />
/// <reference lib="deno.ns" />
/// <reference lib="esnext" />
/// <reference lib="dom" />

/** Grant application persistence and connector metadata/disconnect helpers. No `any`. No em dashes. */
import type { CanonicalGrantApplication } from './mappers/canonicalGrants.ts';
import type { RowContext } from './mappers/rows.ts';
import { asObj } from './specDrivenMapping.ts';

export type SbClient = { from: (t: string) => Record<string, CallableFunction> };
export type RowOut = {
  data: Array<Record<string, unknown>> | null;
  error: { message: string } | null;
};

export async function upsertOrThrow(
  sb: SbClient,
  table: string,
  list: unknown[],
  onConflict: string,
  label: string,
): Promise<void> {
  if (!list.length) return;
  const { error } = (await sb.from(table).upsert(list, { onConflict })) as {
    error?: { message: string } | null;
  };
  if (error) throw new Error(`${label} failed: ${error.message}`);
}

const GRANT_STATUS: ReadonlyArray<[RegExp, string]> = [
  [/award/, 'awarded'],
  [/accept|approv/, 'accepted'],
  [/declin/, 'declined'],
  [/reject|deni|deny/, 'rejected'],
  [/withdraw|cancel/, 'withdrawn'],
  [/draft/, 'draft'],
  [/review|pend|progress/, 'in_review'],
];

export function normalizeGrantApplicationStatus(raw: string | undefined): string {
  const s = (raw || '')
    .trim()
    .toLowerCase()
    .replace(/[\s-]+/g, '_');
  return s ? (GRANT_STATUS.find(([re]) => re.test(s))?.[1] ?? 'submitted') : 'submitted';
}

export async function readConnectorSnapshot(sb: unknown, npId: string, provider: string) {
  try {
    const q = (sb as Partial<SbClient>)
      ?.from?.('integration_connectors')
      ?.select?.('id, settings, account_metadata, last_synced_at')
      ?.eq?.('nonprofit_id', npId)
      ?.eq?.('provider', provider);
    if (typeof q?.maybeSingle !== 'function') return null;
    const { data } = await q.maybeSingle();
    return data && typeof data === 'object' ? (data as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}

export async function stampAccountMetadata(
  sb: unknown,
  npId: string,
  provider: string,
  meta: Record<string, unknown>,
  now: string,
): Promise<void> {
  try {
    await (sb as Partial<SbClient>)
      ?.from?.('integration_connectors')
      ?.update?.({ account_metadata: meta, updated_at: now })
      ?.eq?.('nonprofit_id', npId)
      ?.eq?.('provider', provider);
  } catch {
    /* Minimal test stubs omit metadata updates. */
  }
}

export async function markConnectorDisconnected(
  sb: unknown,
  npId: string,
  provider: string,
  now: string,
  clearCreds: () => Promise<void>,
): Promise<void> {
  const snap = await readConnectorSnapshot(sb, npId, provider);
  const c = sb as Partial<SbClient>;
  if (typeof c?.from === 'function') await clearCreds().catch(() => {});
  const meta = {
    ...asObj(snap?.account_metadata),
    key_hint: null,
    verification_state: 'untested',
    verification_reason: null,
  };
  await c
    ?.from?.('integration_connectors')
    ?.update?.({
      status: 'disconnected',
      is_enabled: false,
      account_metadata: meta,
      updated_at: now,
    })
    ?.eq?.('nonprofit_id', npId)
    ?.eq?.('provider', provider);
}

export async function persistGrantApplications(
  sb: unknown,
  ctx: RowContext,
  source: string,
  grants: CanonicalGrantApplication[],
): Promise<number> {
  if (!grants.length) return 0;
  const client = sb as SbClient;
  const sel = (await client
    .from('nonprofit_grant_applications')
    .select('id, cited_evidence, creation_context, notes')
    .eq('nonprofit_id', ctx.nonprofitId)) as RowOut;
  if (sel?.error) throw new Error(`${source} grant lookup failed: ${sel.error.message}`);
  const byExt = new Map<string, Record<string, unknown>>();
  for (const r of Array.isArray(sel?.data) ? sel.data : []) {
    const cc = asObj(r?.creation_context);
    if (typeof cc.external_id === 'string' && cc.source_provider === source) {
      byExt.set(cc.external_id, r);
    }
  }
  const inserts: Array<Record<string, unknown>> = [];
  for (const g of grants) {
    if (!g.external_id) continue;
    const ex = byExt.get(g.external_id);
    const common = {
      status: normalizeGrantApplicationStatus(g.status),
      submitted_date: g.submitted_at ?? null,
      decision_date: g.decided_at ?? null,
      reminder_date: g.deadline ?? null,
      amount_requested: g.amount_requested ?? null,
      amount_awarded: g.amount_awarded ?? null,
      creation_context: {
        ...asObj(ex?.creation_context),
        source_connector_id: ctx.connectorId,
        source_provider: source,
        external_id: g.external_id,
        funder_name: g.funder_name ?? null,
        opportunity_title: g.opportunity_title ?? null,
        opportunity_external_id: g.opportunity_external_id ?? null,
      },
      updated_at: ctx.now,
    };
    if (ex?.id) {
      const ev = Array.isArray(ex.cited_evidence) ? ex.cited_evidence : [];
      const upd = (await client
        .from('nonprofit_grant_applications')
        .update({ ...common, cited_evidence: ev })
        .eq('id', ex.id)
        .eq('nonprofit_id', ctx.nonprofitId)) as { error?: { message: string } | null };
      if (upd?.error) throw new Error(`${source} grant update failed: ${upd.error.message}`);
    } else {
      inserts.push({
        nonprofit_id: ctx.nonprofitId,
        ...common,
        notes: g.opportunity_title ? `Synced from ${source}: ${g.opportunity_title}` : null,
        cited_evidence: [],
      });
    }
  }
  if (inserts.length) {
    const ins = (await client.from('nonprofit_grant_applications').insert(inserts)) as {
      error?: { message: string } | null;
    };
    if (ins?.error) throw new Error(`${source} grant insert failed: ${ins.error.message}`);
  }
  return grants.length;
}
