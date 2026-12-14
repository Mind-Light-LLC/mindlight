import { describe, expect, it } from 'vitest';
import {
  defaultAnalysisLayout,
  isDefaultAnalysisLayout,
  moveAnalysisPanel,
  normalizeAnalysisLayout,
  orderedAnalysisPanels,
  resetAnalysisLayout,
  setAnalysisPanelVisible,
  type FinanceAnalysisScope,
} from './optionalAnalysisModel';

const scope: FinanceAnalysisScope = {
  page: 'money-in',
  corePanelIds: ['recorded-revenue', 'source-connections'],
  panels: [
    {
      id: 'source-mix',
      page: 'money-in',
      label: 'Revenue source mix',
      description: 'Compare recorded sources.',
      defaultVisible: true,
    },
    {
      id: 'monthly-trend',
      page: 'money-in',
      label: 'Monthly trend',
      description: 'Review change over time.',
      defaultVisible: false,
    },
  ],
};

describe('optionalAnalysisModel', () => {
  it('builds and restores the declared default without adding core panels', () => {
    const expected = {
      version: 1,
      orderedIds: ['source-mix', 'monthly-trend'],
      visibleIds: ['source-mix'],
    };

    expect(defaultAnalysisLayout(scope)).toEqual(expected);
    expect(resetAnalysisLayout(scope)).toEqual(expected);
    expect(isDefaultAnalysisLayout(scope, expected)).toBe(true);
    expect(expected.orderedIds).not.toContain('recorded-revenue');
  });

  it('reorders optional panels and keeps visible ids in display order', () => {
    const shown = setAnalysisPanelVisible(
      scope,
      defaultAnalysisLayout(scope),
      'monthly-trend',
      true,
    );
    const moved = moveAnalysisPanel(scope, shown, 'monthly-trend', 'up');

    expect(moved.orderedIds).toEqual(['monthly-trend', 'source-mix']);
    expect(moved.visibleIds).toEqual(['monthly-trend', 'source-mix']);
    expect(orderedAnalysisPanels(scope, moved).map((panel) => panel.id)).toEqual([
      'monthly-trend',
      'source-mix',
    ]);
  });

  it('hides and shows only registered optional panels', () => {
    const hidden = setAnalysisPanelVisible(
      scope,
      defaultAnalysisLayout(scope),
      'source-mix',
      false,
    );
    expect(hidden.visibleIds).toEqual([]);

    const coreAttempt = setAnalysisPanelVisible(scope, hidden, 'recorded-revenue', false);
    expect(coreAttempt).toEqual(hidden);
  });

  it.each([
    ['unknown id', ['source-mix', 'unknown'], ['source-mix']],
    ['duplicate id', ['source-mix', 'source-mix'], ['source-mix']],
    ['core id', ['source-mix', 'recorded-revenue'], ['source-mix']],
    ['invalid visible id', ['source-mix', 'monthly-trend'], ['source-connections']],
  ])('falls back when a preference contains an %s', (_case, orderedIds, visibleIds) => {
    expect(
      normalizeAnalysisLayout(scope, {
        version: 1,
        orderedIds,
        visibleIds,
      }),
    ).toEqual(defaultAnalysisLayout(scope));
  });

  it('falls back to defaults for malformed or version-mismatched preferences', () => {
    const fallback = defaultAnalysisLayout(scope);
    expect(normalizeAnalysisLayout(scope, null)).toEqual(fallback);
    expect(normalizeAnalysisLayout(scope, { version: 2, orderedIds: [], visibleIds: [] })).toEqual(
      fallback,
    );
    expect(
      normalizeAnalysisLayout(scope, { version: 1, orderedIds: 'source-mix', visibleIds: [] }),
    ).toEqual(fallback);
  });

  it('rejects duplicate, cross-page, and core definitions at the catalog boundary', () => {
    expect(() =>
      defaultAnalysisLayout({ ...scope, panels: [scope.panels[0], scope.panels[0]] }),
    ).toThrow(/duplicated/);
    expect(() =>
      defaultAnalysisLayout({
        ...scope,
        panels: [{ ...scope.panels[0], page: 'spending' }],
      }),
    ).toThrow(/belongs to spending/);
    expect(() =>
      defaultAnalysisLayout({
        ...scope,
        panels: [{ ...scope.panels[0], id: 'recorded-revenue' }],
      }),
    ).toThrow(/cannot be registered/);
  });
});
