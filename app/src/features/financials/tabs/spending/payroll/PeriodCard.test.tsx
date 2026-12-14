import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { PeriodCard } from './PeriodCard';
import { groupPayrollPeriods } from './payrollPeriodModel';

describe('PeriodCard', () => {
  it('renders staff displayName, role, program pills, and bold dollar figure instead of raw split rows', () => {
    const [group] = groupPayrollPeriods([
      {
        id: 'r1',
        period_start: '2026-01-01',
        period_end: '2026-12-31',
        employee_ref: 'Muniz, Brandy (Emp #862 - Executive Director)',
        function_type: 'program',
        program_id: 'p1',
        allocation_pct: 60,
        gross_amount: 60241.2,
      },
      {
        id: 'r2',
        period_start: '2026-01-01',
        period_end: '2026-12-31',
        employee_ref: 'Muniz, Brandy (Emp #862 - Executive Director)',
        function_type: 'program',
        program_id: 'p2',
        allocation_pct: 20,
        gross_amount: 20080.4,
      },
      {
        id: 'r3',
        period_start: '2026-01-01',
        period_end: '2026-12-31',
        employee_ref: 'Muniz, Brandy (Emp #862 - Executive Director)',
        function_type: 'management',
        allocation_pct: 10,
        gross_amount: 10040.2,
      },
      {
        id: 'r4',
        period_start: '2026-01-01',
        period_end: '2026-12-31',
        employee_ref: 'Muniz, Brandy (Emp #862 - Executive Director)',
        function_type: 'fundraising',
        allocation_pct: 10,
        gross_amount: 10040.2,
      },
    ]);

    const onEdit = vi.fn();
    render(
      <PeriodCard
        group={group}
        programNames={{ p1: 'FSC College Corner', p2: 'FSC Intensive Services' }}
        onEdit={onEdit}
      />,
    );

    expect(screen.getByText('Brandy Muniz')).toBeInTheDocument();
    expect(screen.getByText('Executive Director')).toBeInTheDocument();
    expect(screen.getByText('FSC College Corner')).toBeInTheDocument();
    expect(screen.getByText('FSC Intensive Services')).toBeInTheDocument();
    expect(screen.getByText('+ Admin / Fundraising')).toBeInTheDocument();
    expect(screen.getByText('$100,402')).toBeInTheDocument();
    expect(screen.queryByText(/2026-01-01/)).toBeNull();
    expect(screen.queryByText(/100% split/)).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: 'Edit Brandy Muniz' }));
    expect(onEdit).toHaveBeenCalledWith(group);
  });

  it('shows Management pill when no programs exist and flags incomplete splits', () => {
    const [group] = groupPayrollPeriods([
      {
        id: 'm1',
        period_start: '2026-10-01',
        period_end: '2026-10-15',
        function_type: 'management',
        allocation_pct: 80,
        gross_amount: 4000,
      },
    ]);

    render(<PeriodCard group={group} programNames={{}} onEdit={vi.fn()} />);
    expect(screen.getByText('2026-10-01 to 2026-10-15')).toBeInTheDocument();
    expect(screen.getByText('Management')).toBeInTheDocument();
    expect(screen.getByText('80% · incomplete')).toBeInTheDocument();
  });
});
