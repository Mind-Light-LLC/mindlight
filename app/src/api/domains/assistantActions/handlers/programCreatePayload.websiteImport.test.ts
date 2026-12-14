import { describe, expect, it, vi } from 'vitest';
import { parseWebsiteImportLineage } from './websiteImportLineage';
import { resolveProgramUpsertPayload } from './programCreatePayload';

vi.mock('../../../client', () => ({
  api: {
    query: vi.fn().mockResolvedValue({ data: [], error: null }),
  },
}));

describe('websiteImportLineage', () => {
  it('parses allowlisted websiteImport fields', () => {
    const row = parseWebsiteImportLineage({
      websiteImport: {
        siteUrl: 'https://example.org',
        orchestrationRunId: 'aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee',
        workItemId: '11111111-2222-3333-4444-555555555555',
        pipeline: 'website_import_orchestration_v1',
        confidence: 0.72,
        evidenceSnippet: 'We run after-school',
        importReview: 'low_confidence',
      },
    });
    expect(row?.source).toBe('website_import');
    expect(row?.siteUrl).toBe('https://example.org');
    expect(row?.importReview).toBe('low_confidence');
  });

  it('returns lineage when only workItemId is set', () => {
    const row = parseWebsiteImportLineage({
      websiteImport: {
        workItemId: '11111111-2222-3333-4444-555555555555',
        pipeline: 'x',
      },
    });
    expect(row?.workItemId).toBe('11111111-2222-3333-4444-555555555555');
  });
});

describe('resolveProgramUpsertPayload website import', () => {
  it('merges kpis and workspace_config for website import', async () => {
    const out = await resolveProgramUpsertPayload(
      {
        name: 'Youth Arts',
        description: 'From site',
        status: 'planning',
        idempotencyKey: 'ml_webimp_abc123456789012345678901234567890abcd',
        websiteImport: {
          siteUrl: 'https://arts.org',
          orchestrationRunId: 'aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee',
          confidence: 0.5,
          pipeline: 'website_import_orchestration_v1',
        },
      },
      'nonprofit-uuid-placeholder-not-used',
    );
    expect(out.ok).toBe(true);
    if (out.ok !== true) return;
    const kpis = out.data.kpis as Record<string, unknown>;
    expect(kpis.source).toBe('website_import');
    expect(kpis.siteUrl).toBe('https://arts.org');
    const cfg = out.data.workspace_config as Record<string, unknown>;
    expect(cfg.philWebsiteImport).toBeDefined();
  });
});
