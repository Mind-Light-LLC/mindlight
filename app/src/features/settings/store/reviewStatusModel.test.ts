import { describe, expect, it } from 'vitest';
import { STATUS_PILL_TONE, getReviewActions, getStepState, statusIndex } from './reviewStatusModel';
import { STORE_REVIEW_STEPS } from './storeSharingTypes';

describe('reviewStatusModel', () => {
  it('orders the four steps and classifies done, current, and pending states', () => {
    expect(STORE_REVIEW_STEPS).toEqual(['draft', 'submitted', 'in_review', 'listed']);
    expect(statusIndex('draft')).toBe(0);
    expect(statusIndex('listed')).toBe(3);

    expect(getStepState('draft', 'in_review')).toBe('done');
    expect(getStepState('submitted', 'in_review')).toBe('done');
    expect(getStepState('in_review', 'in_review')).toBe('current');
    expect(getStepState('listed', 'in_review')).toBe('pending');
  });

  it('maps status pill tones', () => {
    expect(STATUS_PILL_TONE.listed).toBe('success');
    expect(STATUS_PILL_TONE.in_review).toBe('warning');
    expect(STATUS_PILL_TONE.submitted).toBe('neutral');
    expect(STATUS_PILL_TONE.draft).toBe('neutral');
  });

  it('computes the button matrix for all five review states', () => {
    const draftNoBlockersUnchecked = getReviewActions({
      status: 'draft',
      blockerCount: 0,
      assertions: { noClientInfo: false, acceptedTerms: false },
      neverListPublicly: false,
      canManage: true,
      busy: false,
    });
    expect(draftNoBlockersUnchecked.secondaryLabel).toBeNull();
    expect(draftNoBlockersUnchecked.primaryLabel).toBe('Submit for review');
    expect(draftNoBlockersUnchecked.primaryDisabled).toBe(true);
    expect(draftNoBlockersUnchecked.showConfirmations).toBe(true);
    expect(draftNoBlockersUnchecked.confirmationsLocked).toBe(false);

    const draftReady = getReviewActions({
      status: 'draft',
      blockerCount: 0,
      assertions: { noClientInfo: true, acceptedTerms: true },
      neverListPublicly: false,
      canManage: true,
      busy: false,
    });
    expect(draftReady.primaryDisabled).toBe(false);

    const draftPrivateMode = getReviewActions({
      status: 'draft',
      blockerCount: 0,
      assertions: { noClientInfo: true, acceptedTerms: true },
      neverListPublicly: true,
      canManage: true,
      busy: false,
    });
    expect(draftPrivateMode.primaryDisabled).toBe(true);
    expect(draftPrivateMode.confirmationsLocked).toBe(true);

    const draftBlockers = getReviewActions({
      status: 'draft',
      blockerCount: 2,
      assertions: { noClientInfo: true, acceptedTerms: true },
      neverListPublicly: false,
      canManage: true,
      busy: false,
    });
    expect(draftBlockers.primaryDisabled).toBe(true);
    expect(draftBlockers.showBlockers).toBe(true);
    expect(draftBlockers.showConfirmations).toBe(false);
    expect(draftBlockers.hint).toBe('Fix 2 things first.');

    const submitted = getReviewActions({
      status: 'submitted',
      blockerCount: 0,
      assertions: { noClientInfo: true, acceptedTerms: true },
      neverListPublicly: false,
      canManage: true,
      busy: false,
    });
    expect(submitted.secondaryLabel).toBe('Withdraw');
    expect(submitted.primaryLabel).toBe('View review notes');
    expect(submitted.confirmationsLocked).toBe(true);
    expect(submitted.hint).toBe('Withdrawing keeps it in your organization as a draft.');

    const inReview = getReviewActions({
      status: 'in_review',
      blockerCount: 0,
      assertions: { noClientInfo: true, acceptedTerms: true },
      neverListPublicly: false,
      canManage: true,
      busy: false,
    });
    expect(inReview.secondaryLabel).toBe('Withdraw');
    expect(inReview.primaryLabel).toBe('View review notes');
    expect(inReview.hint).toBe('Withdrawing keeps it in your organization as a draft.');

    const listed = getReviewActions({
      status: 'listed',
      blockerCount: 0,
      assertions: { noClientInfo: true, acceptedTerms: true },
      neverListPublicly: false,
      canManage: true,
      busy: false,
    });
    expect(listed.secondaryLabel).toBe('Withdraw');
    expect(listed.primaryLabel).toBe('View review notes');
    expect(listed.hint).toContain('Nonprofits that already added it keep their copy.');
  });
});
