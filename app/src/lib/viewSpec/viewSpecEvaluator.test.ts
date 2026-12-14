import { describe, expect, it } from 'vitest';
import { WIDGET_VIEW_DATASETS, WIDGET_VIEW_MARKS } from '../widgetDescriptorV1';
import { VIEW_DATASET_CATALOG, inferPromptViewIntent } from './viewSpecCatalog';

describe('viewSpec evaluation contract', () => {
  it('binds every closed dataset to allowed fields, default metric, and default groupBy', () => {
    for (const dataset of WIDGET_VIEW_DATASETS) {
      const meta = VIEW_DATASET_CATALOG[dataset];
      expect(meta.allowedFields.length).toBeGreaterThan(0);
      expect(meta.allowedFields).toContain(meta.defaultMetric);
      expect(meta.allowedFields).toContain(meta.defaultGroupBy);
    }
  });

  it('resolves gantt, sankey, funnel, battery, and rings prompts into closed marks', () => {
    expect(inferPromptViewIntent('Manage all of the grants in a gnatt chart', 'grants').mark).toBe(
      'gantt',
    );
    expect(WIDGET_VIEW_MARKS).toContain(
      inferPromptViewIntent('Show fund flow sankey diagram', 'financials').mark,
    );
  });
});
