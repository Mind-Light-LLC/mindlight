import { describe, expect, it } from 'vitest';
import { resolveProgramStaffing } from '../../utils/programStaff';
import { readOf } from './programsPageData';
import { programsPageFixture } from './programsPageFixture';

describe('programsPageFixture', () => {
  it('is a whole page with every read ready and nothing live to open', () => {
    const page = programsPageFixture();
    expect(Object.values(page.reads).map((read) => read.state)).toEqual(['ready', 'ready', 'ready']);
    expect(page.activeEnrollment).toBeNull();
    expect(page.bodies).toBeNull();
    expect(page.programs.filter((program) => !page.financials[program.id])).toEqual([]);
    expect(page.financials['prog-reading'].health).toBe('risk');
    expect(page.fieldReports).toMatchObject({ count: 2, photographedCount: 1 });
  });

  it('holds a named lead, a program with none, a seat with no profile and a lead who left', () => {
    const page = programsPageFixture();
    const leads = page.programs.map(
      (program) => resolveProgramStaffing(program, page.roster).lead?.name ?? null,
    );
    expect(leads).toEqual(['Ana Ruiz', null, 'Housing Coordinator', null]);
  });

  it('takes overrides and hands out a fresh copy every call', () => {
    const base = programsPageFixture();
    const failed = readOf(false, 'Network down');
    const page = programsPageFixture({
      activeEnrollment: { total: 3, byProgram: { 'prog-pantry': 3 } },
      reads: { ...base.reads, programs: failed },
    });
    expect(page.activeEnrollment?.total).toBe(3);
    expect(page.reads.programs).toBe(failed);
    base.programs.pop();
    base.mappedProgramIds.clear();
    expect(programsPageFixture().programs).toHaveLength(4);
    expect(programsPageFixture().mappedProgramIds.has('prog-pantry')).toBe(true);
  });
});
