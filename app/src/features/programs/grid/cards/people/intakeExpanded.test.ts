import { describe, expect, it } from 'vitest';
import { INTAKE_PREFIX, PROPOSAL_PREFIX, buildPendingIntakes } from './intakeExpanded';

describe('intakeExpanded', () => {
  it('exports prefixes and builds an empty pending intake list cleanly', () => {
    expect(INTAKE_PREFIX).toBe('intake:');
    expect(PROPOSAL_PREFIX).toBe('proposal:');
    expect(buildPendingIntakes([], [])).toEqual([]);
  });
});
