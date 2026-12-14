import { describe, expect, it } from 'vitest';
import { CARD_PAGES } from './gridTypes';
import { VIEW_DATASET_KINDS } from './viewNormalize';
import {
  DATASET_ALLOWED_MARKS,
  allowedMarksForDataset,
  datasetValueContract,
  isMarkCompatibleWithDataset,
  resolveWidgetValueContract,
  validateViewDescriptorValue,
} from './widgetValueContract';

describe('WidgetValueContract cross-workspace gate', () => {
  it('binds every ViewDatasetKind to ingestion paths, a success metric, a benchmark, and a product job deliverable', () => {
    for (const dataset of VIEW_DATASET_KINDS) {
      const contract = datasetValueContract(dataset);
      expect(contract.dataBinding.datasets).toContain(dataset);
      expect(contract.dataBinding.ingestionPaths.length).toBeGreaterThan(0);
      expect(contract.dataBinding.freshnessField.trim().length).toBeGreaterThan(0);
      expect(contract.outcomeMetric.question.trim().length).toBeGreaterThan(0);
      expect(contract.outcomeMetric.formula.trim().length).toBeGreaterThan(0);
      expect(contract.outcomeMetric.benchmark.label.trim().length).toBeGreaterThan(0);
      expect(contract.outcomeMetric.benchmark.editableByOrg).toBe(true);
      expect(contract.deliverable.label.trim().length).toBeGreaterThan(0);
      expect(contract.deliverable.jobId).toMatch(/^[A-Z]{2,3}-\d{2}$/);
      expect(DATASET_ALLOWED_MARKS[dataset].length).toBeGreaterThanOrEqual(2);
    }
  });

  it('resolves a complete value contract for every workspace tab', () => {
    for (const page of CARD_PAGES) {
      const contract = resolveWidgetValueContract(page);
      expect(contract.dataBinding.datasets.length).toBeGreaterThan(0);
      expect(contract.outcomeMetric.question.trim().length).toBeGreaterThan(0);
      expect(contract.deliverable.jobId).toMatch(/^[A-Z]{2,3}-\d{2}$/);
    }
  });

  it('rejects nonsensical dataset-to-mark pairings and blank titles', () => {
    expect(isMarkCompatibleWithDataset('donor_stewardship', 'battery')).toBe(false);
    expect(isMarkCompatibleWithDataset('finance_cash_flow', 'battery')).toBe(true);
    expect(allowedMarksForDataset('grants_portfolio')).toContain('gantt');

    const badMark = validateViewDescriptorValue({
      title: 'Donor runway',
      dataset: 'donor_stewardship',
      mark: 'battery',
      detailLevel: 'summary',
    });
    expect(badMark.ok).toBe(false);

    const blankTitle = validateViewDescriptorValue({
      title: '   ',
      dataset: 'grants_portfolio',
      mark: 'gantt',
      detailLevel: 'summary',
    });
    expect(blankTitle.ok).toBe(false);

    const valid = validateViewDescriptorValue({
      title: 'Grant deadlines',
      dataset: 'grants_portfolio',
      mark: 'gantt',
      detailLevel: 'summary',
    });
    expect(valid.ok).toBe(true);
  });
});
