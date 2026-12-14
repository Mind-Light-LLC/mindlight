/**
 * Whether a program row came from a public website import (orchestration or staged execute).
 */
export function isProgramWebsiteImported(row: {
  kpis?: unknown;
  workspace_config?: unknown;
}): boolean {
  const k = row.kpis;
  if (k && typeof k === 'object' && !Array.isArray(k)) {
    const o = k as Record<string, unknown>;
    if (o.source === 'website_import') return true;
    if (o.importLineage && typeof o.importLineage === 'object') return true;
  }
  const w = row.workspace_config as Record<string, unknown> | undefined;
  const p = w?.philWebsiteImport;
  if (p && typeof p === 'object' && !Array.isArray(p)) {
    return true;
  }
  return false;
}
