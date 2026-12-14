import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

import { SERVICE_PROVIDERS } from './serviceProviders';

/**
 * Each listed company, a file that sends it data, and a string in that file that
 * proves the call. When code stops calling a company this test names the file,
 * so the list loses that company in the same change; a company added to the list
 * needs its line here first.
 */
const EVIDENCE: Record<string, { file: string; marker: string }> = {
  Supabase: { file: 'src/lib/supabaseClient.ts', marker: 'createClient(' },
  'Amazon Web Services': {
    file: 'infra/aws/sagemaker/philGemma/README.md',
    marker: 'phil-v4-gemma4-endpoint',
  },
  Google: {
    file: 'src/components/ui/google-places-input/helpers.ts',
    marker: 'maps.googleapis.com',
  },
  Resend: {
    file: 'supabase/functions/send-auth-email/index.ts',
    marker: 'https://api.resend.com/emails',
  },
  Twilio: { file: 'supabase/functions/sms-gateway/index.ts', marker: 'api.twilio.com' },
  Photon: {
    file: 'supabase/functions/verify-phone/lib/photonRegister.ts',
    marker: 'spectrum.photon.co',
  },
  Stripe: {
    file: 'supabase/functions/phil/lib/imessageBillingCheckout.ts',
    marker: 'api.stripe.com',
  },
  Plaid: { file: 'supabase/functions/_shared/plaid/config.ts', marker: 'production.plaid.com' },
  'Intuit (QuickBooks)': {
    file: 'supabase/functions/_shared/adapters/quickbooks/billRead.ts',
    marker: 'quickbooks.api.intuit.com',
  },
  PostHog: { file: 'src/lib/monitoring.ts', marker: 'posthog.init' },
  Sentry: { file: 'src/lib/monitoring.ts', marker: 'Sentry.init' },
  Mapbox: { file: 'src/features/map/components/DiscoveryMapCanvas.tsx', marker: "'mapbox-gl'" },
};

const names = SERVICE_PROVIDERS.map((provider) => provider.name);
const EM_DASH = String.fromCharCode(0x2014);

describe('SERVICE_PROVIDERS', () => {
  it('names each company once, with a plain purpose and no em dash', () => {
    expect(new Set(names).size).toBe(names.length);
    for (const provider of SERVICE_PROVIDERS) {
      expect(provider.purpose.trim().length, provider.name).toBeGreaterThan(10);
      expect(`${provider.name} ${provider.purpose}`).not.toContain(EM_DASH);
    }
  });

  it('lists exactly the companies the code calls, each with a call site', () => {
    expect([...names].sort()).toEqual(Object.keys(EVIDENCE).sort());
    for (const [name, { file, marker }] of Object.entries(EVIDENCE)) {
      const full = path.resolve(file);
      expect(existsSync(full), `${name}: ${file}`).toBe(true);
      expect(readFileSync(full, 'utf8'), `${name}: ${marker} in ${file}`).toContain(marker);
    }
  });

  it('no longer names retired third-party AI subprocessors or Vercel', () => {
    for (const retired of [
      'Vercel',
      'Anthropic',
      'OpenRouter',
      'Exa',
      'Together AI',
      'xAI',
      'Voyage AI',
    ]) {
      expect(names).not.toContain(retired);
    }
    expect(existsSync(path.resolve('vercel.json'))).toBe(false);
  });
});
