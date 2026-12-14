import { describe, expect, it } from 'vitest';
import { PROGRAM_TEMPLATES } from '../../../templates';
import { readOf } from '../../data/programsPageData';
import { programsPageFixture } from '../../data/programsPageFixture';
import { TEMPLATES_LINE, templatesFace, templatesSetupModel } from './templatesFace';

describe('templatesFace', () => {
  it('waits on the page read, reports failure, and stays ready even when no programs exist yet', () => {
    const base = programsPageFixture({ programs: [] });
    expect(templatesFace({ reads: { ...base.reads, programs: readOf(true, null) } })).toEqual({
      state: 'loading',
    });
    expect(templatesFace({ reads: { ...base.reads, programs: readOf(false, 'Down') } })).toEqual({
      state: 'failed',
      sentence: 'Could not load your programs.',
    });
    expect(templatesFace(base, '1x1')).toEqual({
      state: 'ready',
      figure: { value: PROGRAM_TEMPLATES.length, unit: 'templates' },
      line: TEMPLATES_LINE,
      rows: [],
      hiddenCount: 0,
    });
  });

  it('lists sample shapes as the card grows and handles an empty or single-item override', () => {
    expect(templatesFace(programsPageFixture(), 'wide')).toMatchObject({
      state: 'ready',
      rows: [
        { templateId: 'food-pantry', name: 'Food Pantry', detail: 'Weekly, food security' },
        {
          templateId: 'community-kitchen',
          name: 'Community Kitchen',
          detail: 'Daily, food security',
        },
      ],
      hiddenCount: PROGRAM_TEMPLATES.length - 2,
    });
    expect(templatesFace({ ...programsPageFixture(), templates: [] })).toEqual({
      state: 'empty',
      sentence: 'No templates available.',
    });
    expect(
      templatesFace({ ...programsPageFixture(), templates: [PROGRAM_TEMPLATES[0]] }),
    ).toMatchObject({ figure: { value: 1, unit: 'template' } });
  });
});

describe('templatesSetupModel', () => {
  it('builds SetupModel with steps at full visibility and omits steps at summary', () => {
    const run = () => undefined;
    const full = templatesSetupModel(programsPageFixture(), { visibility: 'full' }, run);
    expect(full.title).toBe(`${PROGRAM_TEMPLATES.length} templates`);
    expect(full.message).toBe(TEMPLATES_LINE);
    expect(full.start).toEqual({ label: 'Start a program', run });
    expect(full.steps).toHaveLength(3);

    const summary = templatesSetupModel(programsPageFixture(), { visibility: 'summary' }, run);
    expect(summary.title).toBe(`${PROGRAM_TEMPLATES.length} templates`);
    expect(summary.steps).toBeUndefined();
  });
});
