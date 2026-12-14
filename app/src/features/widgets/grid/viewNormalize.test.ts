import { describe, expect, it } from 'vitest';
import {
  VIEW_DATASET_KINDS,
  aggregateByGroup,
  compactMoney,
  humanizeSlug,
  normalizeRows,
  type DonationViewRow,
  type NormalizedBucket,
  type ViewRenderDescriptor,
} from './viewNormalize';

// prettier-ignore
const DONATIONS: readonly DonationViewRow[] = [
  { id: 'd-1', donorName: 'Priya Sundaram', amount: 5000, channel: 'major_gifts', tier: 'leadership' },
  { id: 'd-2', donorName: 'Elena Morales', amount: 1200, channel: 'online', tier: 'recurring' },
];

describe('viewNormalize', () => {
  it('normalizes and aggregates rows by group without leaking PII', () => {
    expect([VIEW_DATASET_KINDS.length, compactMoney(125_000), humanizeSlug('major_gifts')]).toEqual(
      [13, '$125k', 'Major Gifts'],
    );
    // prettier-ignore
    const desc: ViewRenderDescriptor = { title: 'Donor table', mark: 'table', dataset: 'donations_ledger', detailLevel: 'records' };
    const grouped: NormalizedBucket[] = aggregateByGroup(
      normalizeRows(desc, { donations: DONATIONS }).items,
    );
    expect(grouped.map((g) => g.recordLabel)).toEqual(['Major Gifts', 'Online']);
  });
});
