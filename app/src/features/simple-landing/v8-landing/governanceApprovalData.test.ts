import { describe, expect, it } from 'vitest';
import { GOVERNANCE_QUEUE_ITEMS } from './governanceApprovalData';

describe('governanceApprovalData', () => {
  it('defines 4 distinct staged approvals with receipts', () => {
    expect(GOVERNANCE_QUEUE_ITEMS).toHaveLength(4);
    expect(GOVERNANCE_QUEUE_ITEMS.map((item) => item.receiptId)).toEqual([
      '#4812',
      '#4813',
      '#4814',
      '#4815',
    ]);
  });
});
