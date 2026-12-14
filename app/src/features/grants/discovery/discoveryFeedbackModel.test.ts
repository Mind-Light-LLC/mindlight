import { describe, it, expect } from 'vitest';
import {
  ALL_FEEDBACK_REASONS,
  CORRECTION_REASON,
  DISMISSAL_REASONS,
  findDismissalReason,
  isDismissalReason,
  mayInformSharedPredicate,
  scopeForReason,
  signalForReason,
} from './discoveryFeedbackModel';

describe('discoveryFeedbackModel', () => {
  it('offers the eligibility correction first, not buried under preferences', () => {
    // If the only reason that corrects the screen is fourth in the list, the
    // label set fills with the cheap signal and the loop learns nothing.
    expect(DISMISSAL_REASONS[0].reason).toBe('not_eligible');
  });

  it('routes exactly one reason to global scope', () => {
    const global = DISMISSAL_REASONS.filter((entry) => entry.scope === 'global');
    expect(global.map((entry) => entry.reason)).toEqual(['not_eligible']);
  });

  it('keeps every non-eligibility reason per-org', () => {
    // The whole point: one org's disinterest must never become everyone's
    // disqualifier.
    for (const entry of DISMISSAL_REASONS) {
      if (entry.reason === 'not_eligible') continue;
      expect(entry.scope).toBe('org');
    }
  });

  it('gives each reason a distinct signal so they are never averaged', () => {
    const signals = DISMISSAL_REASONS.map((entry) => entry.signal);
    expect(new Set(signals).size).toBe(DISMISSAL_REASONS.length);
  });

  it('derives scope from the reason', () => {
    expect(scopeForReason('not_eligible')).toBe('global');
    expect(scopeForReason('wrong_focus')).toBe('org');
    expect(scopeForReason('not_now')).toBe('org');
    expect(scopeForReason('already_have')).toBe('org');
  });

  it('resolves an unknown reason to the NARROW scope', () => {
    // Failing open here would let drift promote junk into the shared registry.
    expect(scopeForReason('something_new')).toBe('org');
    expect(scopeForReason(null)).toBe('org');
    expect(scopeForReason(42)).toBe('org');
    expect(mayInformSharedPredicate('something_new')).toBe(false);
  });

  it('only the eligibility correction may inform a shared predicate', () => {
    expect(mayInformSharedPredicate('not_eligible')).toBe(true);
    expect(mayInformSharedPredicate('wrong_focus')).toBe(false);
    expect(mayInformSharedPredicate('not_now')).toBe(false);
    expect(mayInformSharedPredicate('already_have')).toBe(false);
  });

  it('treats an unknown reason as preference rather than evidence', () => {
    expect(signalForReason('not_eligible')).toBe('eligibility-error');
    expect(signalForReason('mystery')).toBe('preference');
  });

  it('recognizes and resolves the controlled set', () => {
    expect(isDismissalReason('not_now')).toBe(true);
    expect(isDismissalReason('nope')).toBe(false);
    expect(findDismissalReason('already_have')?.signal).toBe('duplicate');
    expect(findDismissalReason('nope')).toBeNull();
  });

  it('keeps the correction OUT of the dismissal menu', () => {
    // It is raised from a ruled-out row, not offered as a way to reject a
    // suggestion. Showing it in the menu would invite the opposite claim.
    expect(DISMISSAL_REASONS.some((e) => e.reason === 'wrongly_excluded')).toBe(false);
    expect(ALL_FEEDBACK_REASONS.some((e) => e.reason === 'wrongly_excluded')).toBe(true);
  });

  it('never files "we are eligible" under the label that means the opposite', () => {
    // The whole loop depends on these two staying distinguishable.
    expect(CORRECTION_REASON.reason).toBe('wrongly_excluded');
    expect(CORRECTION_REASON.reason).not.toBe('not_eligible');
    expect(CORRECTION_REASON.signal).toBe('exclusion-error');
    expect(signalForReason('not_eligible')).toBe('eligibility-error');
    expect(CORRECTION_REASON.signal).not.toBe(signalForReason('not_eligible'));
  });

  it('lets the correction inform a shared predicate, since it is a claim about a page', () => {
    expect(scopeForReason('wrongly_excluded')).toBe('global');
    expect(mayInformSharedPredicate('wrongly_excluded')).toBe(true);
  });

  it('allows exactly two global reasons, one per direction', () => {
    const global = ALL_FEEDBACK_REASONS.filter((e) => e.scope === 'global').map((e) => e.reason);
    expect(global.sort()).toEqual(['not_eligible', 'wrongly_excluded']);
  });

  it('gives every reason a consequence sentence the user can read', () => {
    for (const entry of ALL_FEEDBACK_REASONS) {
      expect(entry.label.length).toBeGreaterThan(0);
      expect(entry.consequence.length).toBeGreaterThan(0);
    }
  });
});
