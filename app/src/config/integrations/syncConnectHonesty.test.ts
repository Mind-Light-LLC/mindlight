import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { LAUNCHER_PROVIDER_KEYS } from '@features/financials';
import { syncConnectors } from './catalog';

/**
 * A `connect: 'sync'` row is a promise that Connect starts a real flow.
 * OAuth rows must return a consent URL without a code already in hand, and
 * the SPA must have the callback that provider redirects to.
 * The URL itself is executed in `supabase/functions/tests/oauthStartUrl.test.ts`.
 */

const read = (path: string) => readFileSync(join(process.cwd(), path), 'utf8');

const ROUTES = read('src/app/routes/dashboardAndAuthRoutes.tsx');

const OAUTH_ADAPTER: Record<string, string> = {
  salesforce: 'supabase/functions/_shared/adapters/SalesforceAdapter.ts',
  quickbooks: 'supabase/functions/_shared/adapters/QuickBooksAdapter.ts',
  hubspot: 'supabase/functions/_shared/adapters/HubSpotAdapter.ts',
  blackbaud: 'supabase/functions/_shared/adapters/BlackbaudSkyAdapter.ts',
  financialedge: 'supabase/functions/_shared/adapters/BlackbaudSkyAdapter.ts',
};

const OAUTH_REDIRECT_FILE: Record<string, string> = {
  salesforce: 'supabase/functions/_shared/adapters/SalesforceAdapter.ts',
  quickbooks: 'supabase/functions/_shared/adapters/quickbooks/oauth.ts',
  hubspot: 'supabase/functions/_shared/adapters/HubSpotAdapter.ts',
  blackbaud: 'supabase/functions/_shared/adapters/BlackbaudSkyAdapter.ts',
  financialedge: 'supabase/functions/_shared/adapters/BlackbaudSkyAdapter.ts',
};

function methodBody(source: string, name: string): string {
  const start = source.indexOf(`async ${name}(`);
  if (start < 0) return '';
  const rest = source.slice(start);
  const end = rest.slice(1).search(/\n {2}(?:private |public |protected )?async /);
  return end < 0 ? rest : rest.slice(0, end + 1);
}

describe('sync connect honesty', () => {
  it('puts every sync key on the launcher', () => {
    const launcher = new Set(LAUNCHER_PROVIDER_KEYS);
    const missing = syncConnectors()
      .map((spec) => spec.key)
      .filter((key) => !launcher.has(key));
    expect(missing).toEqual([]);
  });

  it('gives every oauth sync key a callback route and a consent start that does not require a code', () => {
    const oauth = syncConnectors().filter((spec) => spec.auth === 'oauth');
    expect(oauth.map((spec) => spec.key).sort()).toEqual([
      'blackbaud',
      'financialedge',
      'hubspot',
      'quickbooks',
      'salesforce',
    ]);
    for (const spec of oauth) {
      expect(ROUTES).toContain(`path: '/auth/${spec.key}/callback'`);
      const connect = methodBody(read(OAUTH_ADAPTER[spec.key]!), 'connect');
      expect(connect).toContain('url');
      expect(connect).not.toContain('Authorization code is required');
      expect(read(OAUTH_REDIRECT_FILE[spec.key]!)).toContain('oauthCallbackUri');
    }
  });
});
