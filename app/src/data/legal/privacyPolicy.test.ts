import { describe, expect, it } from 'vitest';

import { PRIVACY_POLICY } from './privacyPolicy';

/**
 * The companies Section 5 must name: every company the code sends personal data
 * to, checked against the code on release 2026-11-11. `serviceProviders.test.ts`
 * ties the same names to a call site each and `SERVICE_PROVIDERS` renders them on
 * /trust; QuickBooks (Intuit) is covered in Section 3, as a service a team connects.
 */
const SECTION_5_PROVIDERS = [
  'Amazon Web Services',
  'Supabase',
  'Google',
  'Resend',
  'Stripe',
  'Plaid',
  'Twilio',
  'Photon',
  'PostHog',
  'Sentry',
  'Mapbox',
];

/** Named in Section 5 without being Mind Light's processor: a donor gives to Every.org directly. */
const NAMED_NOT_PROCESSORS = ['Every.org'];

function section5(): string {
  const start = PRIVACY_POLICY.indexOf('## 5.');
  const end = PRIVACY_POLICY.indexOf('## 6.');
  expect(start).toBeGreaterThan(-1);
  expect(end).toBeGreaterThan(start);
  return PRIVACY_POLICY.slice(start, end);
}

/** Bold names on Section 5's bullet lines, without a trailing "(AWS)" style abbreviation. */
function bulletNames(): string[] {
  return section5()
    .split('\n')
    .filter((line) => line.startsWith('- '))
    .flatMap((line) =>
      [...line.matchAll(/\*\*([^*]+)\*\*/g)].map((match) =>
        (match[1] ?? '').replace(/\s*\([^)]*\)$/, '').trim(),
      ),
    );
}

describe('PRIVACY_POLICY', () => {
  it('names in Section 5 every company the code sends personal data to, and no other', () => {
    const named = bulletNames();
    for (const provider of SECTION_5_PROVIDERS) expect(named, provider).toContain(provider);
    const allowed = [...SECTION_5_PROVIDERS, ...NAMED_NOT_PROCESSORS];
    for (const name of named) expect(allowed, name).toContain(name);
  });

  it('drops the claims the code contradicts', () => {
    const retracted = [
      'Vercel',
      'no model of its own',
      'does not permit training',
      'one of the providers already named',
      'Each request to the model provider',
    ];
    for (const phrase of retracted) expect(PRIVACY_POLICY, phrase).not.toContain(phrase);
  });

  it("says where Phil's chat and quality scoring run", () => {
    expect(PRIVACY_POLICY).toContain("hosted in Mind Light's own Amazon Web Services account");
    expect(PRIVACY_POLICY).toContain(
      "The scoring is done by a model hosted in Mind Light's own Amazon Web Services account",
    );
    expect(PRIVACY_POLICY).toContain('Other requests carry no such code.');
  });

  it('keeps the training sentence as written until counsel decides', () => {
    // Whether customer data trained the live Gemma adapter cannot be shown from
    // the repo, and release 709e53829 added a training consent switch. Change
    // this sentence only with counsel's wording, and this test with it.
    expect(PRIVACY_POLICY).toContain('By default, we do not train any model on your workspace.');
  });
});
