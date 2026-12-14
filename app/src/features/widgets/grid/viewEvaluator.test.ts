import { describe, expect, it } from 'vitest';
import {
  datasetCardGroup,
  evaluateViewDescriptor,
  type EvaluatedMarkModel,
  type EvaluatedViewModel,
} from './viewEvaluator';
import { VIEW_MARK_KINDS, type ViewDatasetKind } from './viewNormalize';

describe('viewEvaluator', () => {
  it('evaluates all 9 marks with Phil-only grounded footers', () => {
    expect(datasetCardGroup('donations_ledger')).toBe('donor-detail');
    for (const mark of VIEW_MARK_KINDS) {
      const dataset: ViewDatasetKind =
        mark === 'battery'
          ? 'finance_cash_flow'
          : mark === 'meters'
            ? 'pantry_inventory'
            : 'grants_portfolio';
      const res: EvaluatedViewModel = evaluateViewDescriptor(
        { title: `Test ${mark}`, mark, dataset, detailLevel: 'summary' },
        'full',
        {},
      );
      const m: EvaluatedMarkModel = res.markModel;
      expect([res.empty, m.mark, res.groundedFooter.toLowerCase().includes('gemma')]).toEqual([
        true,
        'table',
        false,
      ]);
    }
  });
});
