/**
 * Perceive-time assertion hydration. Sibling of `perceivePort.ts` so that file
 * does not grow past the modularity cap. Reads current facts (`valid_to` null)
 * from `phil_memory_entries` and `nonprofit_field_facts`, then projects Mission
 * Ledger snippets already loaded by perceive. Fail-soft. No writes.
 */

import type { SupabaseClient } from 'npm:@supabase/supabase-js@2.39.3';
import {
  currentOrgAssertions,
  projectFieldFact,
  projectLedgerAssertion,
  projectMemoryEntry,
  type OrgAssertion,
} from './world-model/domain/assertion.ts';
import { readString, type AssistLedgerSnippets } from './philV3/mod.ts';

const ASSERTION_READ_CAPS = {
  memoryEntries: 50,
  fieldFacts: 50,
} as const;

export type AssertionHydration = {
  assertions: OrgAssertion[];
  /** True when at least one current-fact table read succeeded. */
  queried: boolean;
};

function rowsOf(result: { data: unknown; error: unknown }): Array<Record<string, unknown>> {
  if (result.error || !Array.isArray(result.data)) return [];
  return result.data as Array<Record<string, unknown>>;
}

function asObject(value: unknown): Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};
}

function strOrNull(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
}

function projectMemoryRow(row: Record<string, unknown>): OrgAssertion | null {
  const payload = asObject(row.structured_payload);
  return projectMemoryEntry({
    id: readString(row, 'id'),
    content: readString(row, 'content'),
    memoryType: readString(row, 'memory_type'),
    scope: readString(row, 'scope'),
    status: readString(row, 'status'),
    conversationId: strOrNull(row.conversation_id),
    providedOrInferred: row.provided_or_inferred,
    validFrom: strOrNull(row.valid_from),
    validTo: strOrNull(row.valid_to),
    supersedesId: strOrNull(row.supersedes_id),
    actor: strOrNull(row.approved_by),
    field: strOrNull(payload.field) ?? strOrNull(payload.field_key),
  });
}

function projectFactRow(row: Record<string, unknown>): OrgAssertion | null {
  return projectFieldFact({
    id: readString(row, 'id'),
    fieldKey: readString(row, 'field_key'),
    value: strOrNull(row.value),
    providedOrInferred: row.provided_or_inferred,
    validFrom: strOrNull(row.valid_from),
    validTo: strOrNull(row.valid_to),
    supersededBy: strOrNull(row.superseded_by),
    sourceSystem: readString(row, 'source_system'),
  });
}

function projectLedgerSnippets(snippets: AssistLedgerSnippets): OrgAssertion[] {
  const out: OrgAssertion[] = [];
  for (const line of snippets.ledger) {
    const projected = projectLedgerAssertion({
      id: line.citation.rowId,
      field: line.citation.table,
      content: line.snippet,
      source: line.citation.table,
    });
    if (projected) out.push(projected);
  }
  for (const line of snippets.outcomes) {
    const projected = projectLedgerAssertion({
      id: line.citation.outcomeId,
      field: 'outcome',
      content: line.snippet,
      source: 'nonprofit_program_outcomes',
    });
    if (projected) out.push(projected);
  }
  return out;
}

async function readCurrentMemory(
  client: SupabaseClient,
  nonprofitId: string,
): Promise<{ rows: OrgAssertion[]; ok: boolean }> {
  const result = await client
    .from('phil_memory_entries')
    .select(
      'id, content, memory_type, scope, status, conversation_id, provided_or_inferred, ' +
        'valid_from, valid_to, supersedes_id, approved_by, created_at, structured_payload',
    )
    .eq('nonprofit_id', nonprofitId)
    .is('valid_to', null)
    .order('created_at', { ascending: false })
    .limit(ASSERTION_READ_CAPS.memoryEntries);
  if (result.error) return { rows: [], ok: false };
  const rows: OrgAssertion[] = [];
  for (const row of rowsOf(result)) {
    const projected = projectMemoryRow(row);
    if (projected) rows.push(projected);
  }
  return { rows, ok: true };
}

async function readCurrentFieldFacts(
  client: SupabaseClient,
  nonprofitId: string,
): Promise<{ rows: OrgAssertion[]; ok: boolean }> {
  const result = await client
    .from('nonprofit_field_facts')
    .select(
      'id, field_key, value, provided_or_inferred, valid_from, valid_to, superseded_by, ' +
        'source_system, deleted_at',
    )
    .eq('nonprofit_id', nonprofitId)
    .is('valid_to', null)
    .is('deleted_at', null)
    .order('valid_from', { ascending: false })
    .limit(ASSERTION_READ_CAPS.fieldFacts);
  if (result.error) return { rows: [], ok: false };
  const rows: OrgAssertion[] = [];
  for (const row of rowsOf(result)) {
    const projected = projectFactRow(row);
    if (projected) rows.push(projected);
  }
  return { rows, ok: true };
}

/**
 * Hydrate current org-record assertions. Chat residue is projected then dropped
 * so it never lands on the snapshot. Never throws.
 */
export async function hydrateSnapshotAssertions(
  client: SupabaseClient,
  nonprofitId: string,
  ledgerSnippets: AssistLedgerSnippets,
): Promise<AssertionHydration> {
  const memory = await readCurrentMemory(client, nonprofitId);
  const facts = await readCurrentFieldFacts(client, nonprofitId);
  const queried = memory.ok || facts.ok;
  if (!queried) return { assertions: [], queried: false };

  const merged = [...memory.rows, ...facts.rows, ...projectLedgerSnippets(ledgerSnippets)];
  return { assertions: currentOrgAssertions(merged), queried: true };
}
