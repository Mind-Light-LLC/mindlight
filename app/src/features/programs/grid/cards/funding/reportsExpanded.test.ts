import { describe, expect, it } from 'vitest';
import { programsPageFixture } from '../../data/programsPageFixture';
import { pickReportProgram } from './reportsExpanded';

describe('reportsExpanded', () => {
  it('picks the first program when no program id is selected', () => {
    const data = programsPageFixture();
    expect(pickReportProgram(data, '')?.id).toBe(data.programs[0]?.id);
  });
});
