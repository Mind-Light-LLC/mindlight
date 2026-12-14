import type { GrantSourceDefinition } from './grantSources.ts';

export type ProbeResult = {
  ok: boolean;
  latencyMs?: number;
  sampleCount?: number;
  error?: string;
};

export type HarvestContext = {
  limit: number;
  offset: number;
  keyword: string;
};

export type HarvestResult = {
  records: Record<string, unknown>[];
  sourceLabel: string;
};

/**
 * Port a later country cell implements. US Grants.gov and CA CKAN are
 * implementation 1. Registry is keyed by source `id` (the grantSources.json
 * key), not by the shared `adapter` string, so a `state` row without a
 * registered adapter stays a no-op.
 */
export type GrantSourceAdapter = {
  id: string;
  kind: string;
  probe: (definition: GrantSourceDefinition) => Promise<ProbeResult>;
  harvest: (definition: GrantSourceDefinition, context: HarvestContext) => Promise<HarvestResult>;
};

const adapters = new Map<string, GrantSourceAdapter>();

export function registerGrantSourceAdapter(adapter: GrantSourceAdapter): void {
  adapters.set(adapter.id, adapter);
}

export function getGrantSourceAdapter(id: string): GrantSourceAdapter | null {
  return adapters.get(id) ?? null;
}

export function listGrantSourceAdapterIds(): string[] {
  return [...adapters.keys()].sort();
}

/** Test-only. Production registration is idempotent overwrite by id. */
export function clearGrantSourceAdapters(): void {
  adapters.clear();
}
