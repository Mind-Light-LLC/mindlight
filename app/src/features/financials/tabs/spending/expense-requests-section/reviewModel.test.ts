import { describe, expect, it } from 'vitest';
import { REQUEST_STATUSES, REVIEWABLE_STATUSES } from './helpers';

describe('expense request review vocabulary', () => {
  it('uses rejected for deny so API and Inbox stay aligned', () => {
    expect(REQUEST_STATUSES.rejected.label).toBe('Denied');
    expect(REQUEST_STATUSES).not.toHaveProperty('denied');
  });

  it('treats submitted and under_review as reviewable', () => {
    expect(REVIEWABLE_STATUSES.has('submitted')).toBe(true);
    expect(REVIEWABLE_STATUSES.has('under_review')).toBe(true);
    expect(REVIEWABLE_STATUSES.has('approved')).toBe(false);
    expect(REVIEWABLE_STATUSES.has('rejected')).toBe(false);
  });
});
