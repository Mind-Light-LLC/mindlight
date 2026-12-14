import { describe, expect, it } from 'vitest';
import {
  buildSplitInserts,
  describeGroupPrograms,
  groupPayrollPeriods,
  isCompleteSplit,
  parseEmployeeRef,
  sumAllocationPct,
  validatePeriodDraft,
  type PeriodDraft,
} from './payrollPeriodModel';

describe('payrollPeriodModel', () => {
  it('sums allocation pct and treats 100 as complete', () => {
    expect(
      sumAllocationPct([{ allocation_pct: 70 }, { allocation_pct: 20 }, { allocation_pct: 10 }]),
    ).toBe(100);
    expect(isCompleteSplit(100)).toBe(true);
    expect(isCompleteSplit(99.5)).toBe(false);
  });

  it('parses employee_ref into human First Last displayName and strips Emp # prefix from role', () => {
    expect(parseEmployeeRef('Muniz, Brandy (Emp #862 - Executive Director)')).toEqual({
      displayName: 'Brandy Muniz',
      roleLabel: 'Executive Director',
    });
    expect(parseEmployeeRef('Smith, Jane (Emp #102)')).toEqual({
      displayName: 'Jane Smith',
      roleLabel: null,
    });
    expect(parseEmployeeRef('Alex Rivera (Finance Lead)')).toEqual({
      displayName: 'Alex Rivera',
      roleLabel: 'Finance Lead',
    });
    expect(parseEmployeeRef('')).toEqual({ displayName: null, roleLabel: null });
  });

  it('describes program pills and support pills cleanly without raw accounting split lines', () => {
    const [group] = groupPayrollPeriods([
      {
        id: '1',
        period_start: '2026-01-01',
        period_end: '2026-12-31',
        employee_ref: 'Muniz, Brandy (Emp #862 - Executive Director)',
        function_type: 'program',
        program_id: 'p1',
        allocation_pct: 50,
        gross_amount: 50201,
      },
      {
        id: '2',
        period_start: '2026-01-01',
        period_end: '2026-12-31',
        employee_ref: 'Muniz, Brandy (Emp #862 - Executive Director)',
        function_type: 'program',
        program_id: 'p2',
        allocation_pct: 30,
        gross_amount: 30120.6,
      },
      {
        id: '3',
        period_start: '2026-01-01',
        period_end: '2026-12-31',
        employee_ref: 'Muniz, Brandy (Emp #862 - Executive Director)',
        function_type: 'management',
        allocation_pct: 10,
        gross_amount: 10040.2,
      },
      {
        id: '4',
        period_start: '2026-01-01',
        period_end: '2026-12-31',
        employee_ref: 'Muniz, Brandy (Emp #862 - Executive Director)',
        function_type: 'fundraising',
        allocation_pct: 10,
        gross_amount: 10040.2,
      },
    ]);

    expect(
      describeGroupPrograms(group, {
        p1: 'FSC College Corner',
        p2: 'FSC Intensive Services',
      }),
    ).toEqual({
      programPills: ['FSC College Corner', 'FSC Intensive Services'],
      supportPills: ['+ Admin / Fundraising'],
    });
  });

  it('groups rows by period and employee_ref', () => {
    const groups = groupPayrollPeriods([
      {
        id: 'a',
        period_start: '2026-07-01',
        period_end: '2026-07-15',
        function_type: 'program',
        allocation_pct: 70,
        gross_amount: 700,
      },
      {
        id: 'b',
        period_start: '2026-07-01',
        period_end: '2026-07-15',
        function_type: 'management',
        allocation_pct: 30,
        gross_amount: 300,
      },
      {
        id: 'c',
        period_start: '2026-06-01',
        period_end: '2026-06-15',
        employee_ref: 'crew-a',
        function_type: 'program',
        allocation_pct: 100,
        gross_amount: 500,
      },
    ]);
    expect(groups).toHaveLength(2);
    expect(groups[0].period_start).toBe('2026-07-01');
    expect(groups[0].isComplete).toBe(true);
    expect(groups[0].totalGross).toBe(1000);
    expect(groups[1].employee_ref).toBe('crew-a');
  });

  it('rejects drafts whose splits do not sum to 100', () => {
    const draft: PeriodDraft = {
      period_start: '2026-07-01',
      period_end: '2026-07-15',
      employee_ref: '',
      total_gross: 1000,
      lines: [
        { key: '1', function_type: 'program', program_id: 'p1', allocation_pct: 50 },
        { key: '2', function_type: 'management', program_id: null, allocation_pct: 20 },
      ],
    };
    expect(validatePeriodDraft(draft)).toBe('pct_not_100');
  });

  it('requires a program on program function lines', () => {
    const draft: PeriodDraft = {
      period_start: '2026-07-01',
      period_end: '2026-07-15',
      employee_ref: '',
      total_gross: 1000,
      lines: [{ key: '1', function_type: 'program', program_id: null, allocation_pct: 100 }],
    };
    expect(validatePeriodDraft(draft)).toBe('program_required');
  });

  it('builds dollar shares from total gross and pct', () => {
    const inserts = buildSplitInserts({
      period_start: '2026-07-01',
      period_end: '2026-07-15',
      employee_ref: '',
      total_gross: 1000,
      lines: [
        { key: '1', function_type: 'program', program_id: 'p1', allocation_pct: 70 },
        { key: '2', function_type: 'management', program_id: null, allocation_pct: 30 },
      ],
    });
    expect(inserts[0].gross_amount).toBe(700);
    expect(inserts[1].gross_amount).toBe(300);
    expect(inserts[1].program_id).toBeNull();
  });
});
