import { describe, expect, it } from 'vitest';
import {
  PLATFORM_DISCLAIMERS,
  PRIVACY_POLICY,
  SMS_PROGRAM_TERMS,
  TERMS_OF_SERVICE,
} from '@data/legalContent';
import { SMS_PROGRAM_NUMBER } from '@data/legal/smsProgram';
import { FORBIDDEN_SECURITY_OVERCLAIMS } from '@features/marketing';
import { FALLBACK_TIERS } from '@hooks/useStripePricing';
import { LEGAL_PRIVACY_VERSION, LEGAL_TERMS_VERSION } from '@lib/legal/legalVersions';

const ALL_LEGAL_TEXT = [
  TERMS_OF_SERVICE,
  PRIVACY_POLICY,
  PLATFORM_DISCLAIMERS,
  SMS_PROGRAM_TERMS,
].join('\n');

describe('legal documents factual accuracy and completeness', () => {
  it('keeps version constants and displayed Last Updated dates in lockstep', () => {
    expect(LEGAL_TERMS_VERSION).toBe('2026-12-03');
    expect(LEGAL_PRIVACY_VERSION).toBe('2026-11-11');
    expect(TERMS_OF_SERVICE).toContain('Last Updated: December 3, 2026');
    expect(PLATFORM_DISCLAIMERS).toContain('Last Updated: November 11, 2026');
  });

  it('uses mindlight.studio only, has no em dashes, no 628 phone digits, and no security overclaims', () => {
    expect(ALL_LEGAL_TEXT).not.toContain('\u2014');
    expect(ALL_LEGAL_TEXT).not.toMatch(/mindlight\.(org|com)/i);
    expect(ALL_LEGAL_TEXT).not.toContain('628');
    // The site moved to AWS and no code calls Vercel (2026-11-11).
    expect(ALL_LEGAL_TEXT).not.toContain('Vercel');

    const lower = ALL_LEGAL_TEXT.toLowerCase();
    for (const forbidden of FORBIDDEN_SECURITY_OVERCLAIMS) {
      expect(lower).not.toContain(forbidden);
    }
  });

  it('names the live subscription tiers from FALLBACK_TIERS, drops stale Pro Max copy, and uses flat organization pricing without per-seat or per-task fees', () => {
    expect(TERMS_OF_SERVICE).not.toContain('Pro Max');
    expect(TERMS_OF_SERVICE).not.toContain('$1.25');
    expect(TERMS_OF_SERVICE).not.toContain('per task');
    for (const tier of FALLBACK_TIERS) {
      expect(TERMS_OF_SERVICE).toContain(tier.name);
    }
    expect(TERMS_OF_SERVICE).toContain('$50/month');
    expect(TERMS_OF_SERVICE).toContain('$500/year');
    expect(TERMS_OF_SERVICE).toContain('$250/month');
    expect(TERMS_OF_SERVICE).toContain('$2,500/year');
    expect(TERMS_OF_SERVICE).not.toContain('$40/month');
    expect(TERMS_OF_SERVICE).not.toContain('$150/month');
    expect(TERMS_OF_SERVICE).toContain('no per-seat or per-task fees');
    expect(TERMS_OF_SERVICE).toContain('$20, $50, or $100');
  });

  it('covers workspace governance, Phil AI, standing tasks, MCP agents, donation rails, and honest encryption/SOC 2 posture', () => {
    expect(TERMS_OF_SERVICE).toMatch(/Section 230 Notice/);
    expect(TERMS_OF_SERVICE).toContain('Suggest');
    expect(TERMS_OF_SERVICE).toContain('Approve');
    expect(TERMS_OF_SERVICE).toContain('Auto');
    expect(TERMS_OF_SERVICE).toContain('Every.org');
    expect(TERMS_OF_SERVICE).toContain('Stripe Connect');
    expect(TERMS_OF_SERVICE).toContain('Model Context Protocol');

    expect(PLATFORM_DISCLAIMERS).toContain('Every.org');
    expect(PLATFORM_DISCLAIMERS).toContain('Stripe Connect');
    expect(PLATFORM_DISCLAIMERS).toContain('California AB 488');
    expect(PLATFORM_DISCLAIMERS).toContain('Form 990');
    expect(PLATFORM_DISCLAIMERS).toContain('not end-to-end encryption');
    expect(PLATFORM_DISCLAIMERS.toLowerCase()).toContain('does not hold soc 2');

    expect(PRIVACY_POLICY).toContain('Amazon Web Services');
    expect(PRIVACY_POLICY).toContain('Supabase');
    expect(PRIVACY_POLICY).toContain('Photon');
    expect(PRIVACY_POLICY).toContain('Every.org');
    expect(PRIVACY_POLICY).toContain('not end-to-end encryption');
  });

  it('preserves every A2P 10DLC carrier disclosure in SMS_PROGRAM_TERMS', () => {
    expect(SMS_PROGRAM_TERMS).toContain(SMS_PROGRAM_NUMBER);
    expect(SMS_PROGRAM_TERMS).toContain('START');
    expect(SMS_PROGRAM_TERMS).toContain('STOP');
    expect(SMS_PROGRAM_TERMS).toContain('HELP');
    expect(SMS_PROGRAM_TERMS).toContain('Message frequency varies.');
    expect(SMS_PROGRAM_TERMS).toContain('Message and data rates may apply.');
    expect(SMS_PROGRAM_TERMS).toContain(
      'No mobile information will be shared with third parties or affiliates for marketing or promotional purposes.',
    );
    expect(SMS_PROGRAM_TERMS).toContain('/privacy-policy');
    expect(SMS_PROGRAM_TERMS).toContain('/terms');
  });
});
