import { describe, expect, it } from 'vitest';
import { extractDraftBundleFromPhilToolTrace } from './extractDraftBundleFromPhilToolTrace';

describe('extractDraftBundleFromPhilToolTrace', () => {
  it('returns null when trace missing', () => {
    expect(extractDraftBundleFromPhilToolTrace(null)).toBeNull();
    expect(extractDraftBundleFromPhilToolTrace([])).toBeNull();
  });

  it('extracts bundle from last start_orchestration row', () => {
    const bundle = extractDraftBundleFromPhilToolTrace([
      { name: 'list_open_grants', ok: true },
      {
        name: 'start_orchestration',
        ok: true,
        resultCapsule: {
          orchestrationRunId: 'run-uuid',
          siteUrl: 'https://example.org/programs',
          draftItems: [
            {
              workItemId: 'wi-1',
              domain: 'program',
              title: 'After-school care',
              bullets: ['Serves K–8', 'Evidence: /programs'],
              confidence: 0.82,
              selected: true,
            },
          ],
        },
      },
    ]);
    expect(bundle?.version).toBe(1);
    expect(bundle?.orchestrationRunId).toBe('run-uuid');
    expect(bundle?.items.length).toBe(1);
    expect(bundle?.items[0]?.title).toBe('After-school care');
  });

  it('ignores failed orchestration rows', () => {
    expect(
      extractDraftBundleFromPhilToolTrace([
        { name: 'start_orchestration', ok: false, resultCapsule: { orchestrationRunId: 'x' } },
      ]),
    ).toBeNull();
  });
});
