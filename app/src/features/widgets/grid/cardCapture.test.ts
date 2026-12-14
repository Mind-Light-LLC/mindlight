import { describe, expect, it } from 'vitest';
import { datasetCaptureAction, resolveCardCapture } from './cardCapture';
import { CARD_PAGES } from './gridTypes';
import { VIEW_DATASET_KINDS } from './viewNormalize';

describe('cardCapture universal workspace contract', () => {
  it('resolves a non-empty default capture action for every workspace page', () => {
    for (const page of CARD_PAGES) {
      const action = resolveCardCapture({ page });
      expect(action.label.trim().length).toBeGreaterThan(0);
      expect(action.kind).toBe('inline-form');
    }
  });

  it('prefers explicit capture overrides including read-only-derived source links', () => {
    const derived = resolveCardCapture(
      { page: 'programs' },
      { label: 'Derived from budgets', kind: 'read-only-derived', derivedFromKeys: ['budgets'] },
    );
    expect(derived.kind).toBe('read-only-derived');
    expect(derived.derivedFromKeys).toEqual(['budgets']);
  });

  it('maps every custom Phil ViewDatasetKind to a canonical capture action', () => {
    for (const dataset of VIEW_DATASET_KINDS) {
      const action = datasetCaptureAction(dataset);
      expect(action.label.trim().length).toBeGreaterThan(0);
    }
  });
});
