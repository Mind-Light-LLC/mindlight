import { describe, expect, it } from 'vitest';
import { philApprovalBadgeTitle, type PhilApprovalBadgeState } from './usePhilApprovalBadge';

const state = (over: Partial<PhilApprovalBadgeState> = {}): PhilApprovalBadgeState => ({
  count: 0,
  routedToViewer: 0,
  loading: false,
  error: false,
  ...over,
});

const FALLBACK = 'Chat with Phil';

describe('philApprovalBadgeTitle', () => {
  it('says nothing extra when nothing is waiting', () => {
    expect(philApprovalBadgeTitle(state(), FALLBACK)).toBe(FALLBACK);
  });

  /**
   * A failed read must look like an unknown, not like an all-clear. Showing a
   * count of 0 after an error tells a person their queue is empty on the
   * evidence of a request that did not come back.
   */
  it('says nothing extra when the read failed', () => {
    expect(philApprovalBadgeTitle(state({ count: 5, error: true }), FALLBACK)).toBe(FALLBACK);
  });

  it('counts what is waiting without claiming any of it is yours', () => {
    expect(philApprovalBadgeTitle(state({ count: 1 }), FALLBACK)).toBe(
      'Chat with Phil (1 approval waiting)',
    );
    expect(philApprovalBadgeTitle(state({ count: 3 }), FALLBACK)).toBe(
      'Chat with Phil (3 approvals waiting)',
    );
  });

  /**
   * The two numbers stay separate on purpose. `lib/approvalRoute` exists
   * because 50 of 59 production work items are routed to nobody, and folding
   * them into a "yours" count is the false claim it was written to end.
   */
  it('names the routed subset separately from the total', () => {
    expect(philApprovalBadgeTitle(state({ count: 3, routedToViewer: 1 }), FALLBACK)).toBe(
      'Chat with Phil (3 approvals waiting, 1 for you)',
    );
  });

  it('reads naturally when every waiting item is the viewers', () => {
    expect(philApprovalBadgeTitle(state({ count: 1, routedToViewer: 1 }), FALLBACK)).toBe(
      'Chat with Phil (1 approval waiting, for you)',
    );
    expect(philApprovalBadgeTitle(state({ count: 2, routedToViewer: 2 }), FALLBACK)).toBe(
      'Chat with Phil (2 approvals waiting, all for you)',
    );
  });
});
