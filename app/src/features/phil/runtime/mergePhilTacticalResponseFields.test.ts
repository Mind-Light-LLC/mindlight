import { describe, expect, it } from 'vitest';

import { mergePhilTacticalResponseFields } from './mergePhilTacticalResponseFields';

describe('mergePhilTacticalResponseFields', () => {
  it('prefers response arrays when both sides are arrays', () => {
    const r = mergePhilTacticalResponseFields(
      {
        toolTrace: [{ a: 1 }],
        researchTrace: [],
        phaseSummary: [{ p: 1 }],
        workflowTrace: [{ w: 1 }],
      },
      {
        toolTrace: [{ b: 2 }],
        researchTrace: [{ r: 9 }],
        phaseSummary: [{ alt: true }],
        workflowTrace: [{ w: 2 }],
      },
    );
    expect(r.toolTrace).toEqual([{ a: 1 }]);
    expect(r.researchTrace).toEqual([]);
    expect(r.phaseSummary).toEqual([{ p: 1 }]);
    expect(r.workflowTrace).toEqual([{ w: 1 }]);
  });

  it('falls back to data when response field is missing', () => {
    const r = mergePhilTacticalResponseFields(
      {},
      { toolTrace: [1, 2], phaseSummary: ['x'], workflowTrace: ['w'], researchTrace: ['rs'] },
    );
    expect(r.toolTrace).toEqual([1, 2]);
    expect(r.phaseSummary).toEqual(['x']);
    expect(r.workflowTrace).toEqual(['w']);
    expect(r.researchTrace).toEqual(['rs']);
  });

  it('ignores non-array primitives and uses empty arrays', () => {
    const r = mergePhilTacticalResponseFields({ toolTrace: 'bad' as unknown }, {});
    expect(r.toolTrace).toEqual([]);
  });
});
