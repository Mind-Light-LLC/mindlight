import { existsSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

import { collectClaimCopy, SECURITY_CLAIMS, type SecurityClaimId } from './securityClaims';

const EXPECTED_IDS: SecurityClaimId[] = [
  'storage',
  'model-provider',
  'no-training',
  // Added 2026-09-03, directly after no-training: "we do not train on your
  // workspace" was true and, standing alone, let a reader assume nothing else
  // was done with their conversations. Automated quality review was.
  'quality-review',
  'human-approval',
  'phil-history',
  'rls',
  'definer-audit',
  'gaps',
];

describe('SECURITY_CLAIMS', () => {
  it('has every claim in the published order', () => {
    expect(SECURITY_CLAIMS.map((claim) => claim.id)).toEqual(EXPECTED_IDS);
  });

  it('gives every claim a body and an evidence file that exists', () => {
    for (const claim of SECURITY_CLAIMS) {
      expect(claim.body.length).toBeGreaterThan(40);
      expect(claim.evidence.length).toBeGreaterThan(0);
      for (const evidence of claim.evidence) {
        expect(existsSync(path.resolve(evidence)), evidence).toBe(true);
      }
    }
  });

  it('states storage, the model-provider boundary, no-training, approval, RLS, dated definer numbers, and gaps', () => {
    const copy = collectClaimCopy().toLowerCase();
    expect(copy).toContain('stores the records');
    expect(copy).toContain('settings, then security');
    expect(copy).toContain('privacy@mindlight.studio');
    expect(copy).not.toContain('no self-serve account delete');
    expect(copy).toContain('model provider');
    expect(copy).toContain('inference may send context');
    expect(copy).toContain('do not train');
    expect(copy).toContain('own amazon web services account');
    expect(copy).toContain('fail-closed network fence');
    // The quality-review disclosure has to say the three things a reader needs:
    // that scoring happens, that it is not training, and where to stop it.
    expect(copy).toContain('score a sample');
    expect(copy).toContain('nothing about it changes a model');
    expect(copy).toContain('settings, then team');
    expect(copy).toContain('named approver');
    expect(copy).toContain('signed-in user');
    expect(copy).toContain('row-level security');
    // The Phil-history claim is about a policy a human has not yet applied to
    // production. It may describe the mechanism; it may not assert a live
    // property. These two needles pin the tense so a later edit that drops the
    // caveat fails the build instead of quietly shipping an overclaim.
    expect(copy).toContain('read only');
    expect(copy).toContain('once that migration is applied to production');
    expect(copy).toContain('58');
    expect(copy).toContain('27');
    expect(copy).toContain('2026-07-25');
    expect(copy).toContain('does not hold soc 2');
    expect(copy).toContain('penetration test');
  });
});
