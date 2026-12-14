import { describe, it, expect } from 'vitest';
import { CONNECT_WALKTHROUGHS, walkthroughFor } from './connectWalkthroughs';
import { API_KEY_PROVIDER_KEYS } from './apiKeyProviders';

/**
 * The property under test is that every connector which asks a person to go and
 * fetch a credential tells them where to go, and that the content stays the shape
 * the UI relies on.
 *
 * These do not, and cannot, prove a menu path is still correct at the provider.
 * Vendors move those. What they hold is the part that is checkable here: coverage,
 * so a fifth pasted-key connector cannot ship with no route written down, and the
 * `fallback` on every entry, which is the thing a reader falls back to when a step
 * has gone stale.
 */

describe('connect walkthroughs', () => {
  it('covers every pasted-key connector, plus Little Green Light', () => {
    for (const key of API_KEY_PROVIDER_KEYS) {
      expect(walkthroughFor(key), `no walkthrough for ${key}`).not.toBeNull();
    }
    // LGL keeps its own modal but shares this content rather than duplicating it.
    expect(walkthroughFor('littlegreenlight')).not.toBeNull();
  });

  it('returns null for a connector that does not take a pasted key', () => {
    expect(walkthroughFor('plaid')).toBeNull();
    expect(walkthroughFor(null)).toBeNull();
    expect(walkthroughFor(undefined)).toBeNull();
  });

  it.each(CONNECT_WALKTHROUGHS.map((w) => [w.key, w] as const))(
    '%s gives ordered steps, a fallback, and a named link',
    (_key, walkthrough) => {
      expect(walkthrough.steps.length).toBeGreaterThanOrEqual(3);
      for (const step of walkthrough.steps) {
        expect(step.text.trim().length).toBeGreaterThan(0);
      }
      // The sentence someone reads when the screen does not match the step. An
      // entry without one goes stale silently, which is the failure this whole
      // module exists to replace.
      expect(walkthrough.fallback.trim().length).toBeGreaterThan(0);
      expect(walkthrough.readOnlyHint.trim().length).toBeGreaterThan(0);
      expect(walkthrough.docsUrl).toMatch(/^https:\/\//);
      expect(walkthrough.docsLabel.trim().length).toBeGreaterThan(0);
      expect(walkthrough.syncs.trim().length).toBeGreaterThan(0);
    },
  );

  it('marks DonorPerfect as request-only, because nothing in it generates a key', () => {
    // The old copy said "open Settings and find the API key". There is no such
    // screen; their support team issues it. The heading changes off this flag, so
    // it is what stops the modal implying a dead end is the org's mistake.
    expect(walkthroughFor('donorperfect')!.issuance).toBe('request');
  });

  it('tells a Neon org where BOTH values live, on their two different screens', () => {
    const paths = walkthroughFor('neoncrm')!
      .steps.map((s) => s.path ?? '')
      .join(' | ');
    expect(paths).toContain('Organization Profile');
    expect(paths).toContain('User Management');
  });

  it('walks a Monday.com workspace through Avatar > Developers > My Access Tokens', () => {
    const monday = walkthroughFor('monday')!;
    expect(monday).not.toBeNull();
    expect(monday.steps.map((s) => s.text)).toEqual([
      'Open Monday.com and click your avatar in the bottom-left corner.',
      'Choose Developers, then open My Access Tokens.',
      'Copy your API v2 token and paste it below.',
    ]);
  });

  it('carries no em dashes, per the house copy rule', () => {
    for (const walkthrough of CONNECT_WALKTHROUGHS) {
      const copy = [
        walkthrough.readOnlyHint,
        walkthrough.fallback,
        walkthrough.syncs,
        walkthrough.docsLabel,
        ...walkthrough.steps.flatMap((s) => [s.text, s.path ?? '']),
      ].join(' ');
      expect(copy, `em dash in ${walkthrough.key} copy`).not.toMatch(/[\u2014\u2013]/);
    }
  });
});
