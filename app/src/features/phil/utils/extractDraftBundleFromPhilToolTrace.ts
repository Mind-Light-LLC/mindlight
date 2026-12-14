import type { PhilDraftBundleItemV1, PhilDraftBundleV1 } from '../types';

/** Pull program draft cards from the last successful `start_orchestration` tool row. */
export function extractDraftBundleFromPhilToolTrace(toolTrace: unknown): PhilDraftBundleV1 | null {
  if (!Array.isArray(toolTrace)) return null;

  for (let i = toolTrace.length - 1; i >= 0; i -= 1) {
    const row = toolTrace[i];
    if (!row || typeof row !== 'object') continue;
    const r = row as Record<string, unknown>;
    if (r.name !== 'start_orchestration' || !r.ok) continue;

    const cap = r.resultCapsule;
    if (!cap || typeof cap !== 'object' || Array.isArray(cap)) continue;
    const c = cap as Record<string, unknown>;

    const oid = c.orchestrationRunId;
    if (typeof oid !== 'string' || !oid.trim()) continue;

    const rawItems = c.draftItems;
    if (!Array.isArray(rawItems) || rawItems.length === 0) continue;

    const items: PhilDraftBundleItemV1[] = [];
    for (const it of rawItems) {
      if (!it || typeof it !== 'object' || Array.isArray(it)) continue;
      const o = it as Record<string, unknown>;
      const workItemId = typeof o.workItemId === 'string' ? o.workItemId.trim() : '';
      const title = typeof o.title === 'string' ? o.title.trim() : '';
      if (!workItemId || !title || o.domain !== 'program') continue;

      const bullets = Array.isArray(o.bullets)
        ? o.bullets
            .filter((x): x is string => typeof x === 'string' && x.trim().length > 0)
            .slice(0, 6)
        : [];

      const confRaw = o.confidence;
      const confidence = typeof confRaw === 'number' && Number.isFinite(confRaw) ? confRaw : null;

      items.push({
        workItemId,
        domain: 'program',
        title,
        bullets,
        confidence,
        selected: o.selected !== false,
      });
    }

    if (items.length === 0) continue;

    const siteUrlRaw = c.siteUrl;
    const siteUrl =
      typeof siteUrlRaw === 'string' && siteUrlRaw.trim().length > 0 ? siteUrlRaw.trim() : null;

    return {
      version: 1,
      kind: 'website_import_programs',
      orchestrationRunId: oid.trim(),
      siteUrl,
      items,
    };
  }

  return null;
}
