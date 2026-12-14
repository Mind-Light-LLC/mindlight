import { describe, expect, it } from 'vitest';
import { isProgramWebsiteImported } from '@features/programs';

describe('isProgramWebsiteImported', () => {
  it('detects kpis.source website_import', () => {
    expect(isProgramWebsiteImported({ kpis: { source: 'website_import' } })).toBe(true);
  });

  it('detects philWebsiteImport in workspace_config', () => {
    expect(
      isProgramWebsiteImported({
        workspace_config: { philWebsiteImport: { sourceSiteUrl: 'https://a.org' } },
      }),
    ).toBe(true);
  });

  it('returns false otherwise', () => {
    expect(isProgramWebsiteImported({ kpis: { source: 'other' } })).toBe(false);
  });
});
