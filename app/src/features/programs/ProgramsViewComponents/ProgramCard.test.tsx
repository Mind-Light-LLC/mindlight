import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { ProgramCard } from './ProgramCard';

describe('ProgramCard', () => {
  beforeEach(() => vi.clearAllMocks());

  it('renders only campaigns linked to the current program', () => {
    render(
      <ProgramCard
        program={{
          id: 'program-1',
          name: 'Youth Program',
          status: 'active',
          budget: 10000,
        }}
        campaigns={[
          {
            id: 'campaign-1',
            name: 'Backpack Drive',
            status: 'active',
            raised: 500,
            goal: 1000,
            program_id: 'program-1',
          },
          {
            id: 'campaign-2',
            name: 'Housing Fund',
            status: 'draft',
            raised: 250,
            goal: 2000,
            linked_program_id: 'program-2',
          },
        ]}
        canManage={false}
        onEdit={() => {}}
        onArchive={() => {}}
        onDelete={() => {}}
      />,
    );

    expect(screen.getByText('Linked Campaigns')).toBeTruthy();
    expect(screen.getByText('Backpack Drive')).toBeTruthy();
    expect(screen.queryByText('Housing Fund')).toBeNull();
    expect(screen.getByText('$500 / $1,000')).toBeTruthy();
  });

  it('distinguishes missing campaign money and status from recorded zero', () => {
    render(
      <ProgramCard
        program={{ id: 'program-1', name: 'Food Access' }}
        campaigns={[
          {
            id: 'campaign-1',
            name: 'Food Drive',
            raised: null,
            goal: 0,
            status: null,
            program_id: 'program-1',
          },
        ]}
      />,
    );

    expect(screen.getByText('Not recorded / $0')).toBeInTheDocument();
    expect(screen.getByText('Status not recorded')).toBeInTheDocument();
  });

  it('paints the name and description with theme-aware ink, not a static hex', () => {
    const { container } = render(
      <ProgramCard
        program={{
          id: 'program-1',
          name: 'Youth Program',
          status: 'active',
          description: 'After-school mentorship and tutoring.',
        }}
        canManage={false}
        onEdit={() => {}}
        onArchive={() => {}}
        onDelete={() => {}}
      />,
    );

    const heading = container.querySelector('h3');
    expect(heading?.getAttribute('style')).toContain('--ml-color-text-primary');

    const desc = screen.getByText('After-school mentorship and tutoring.');
    expect(desc.getAttribute('style')).toContain('--ml-color-text-primary');
  });

  it('clamps a long description instead of slicing it out of the DOM', () => {
    const long = `Intensive after-school mentorship, tutoring, and college-prep cohort sessions for grades 6-12, running weekly across ${'Boyle Heights '.repeat(6)}.`;
    render(
      <ProgramCard
        program={{ id: 'program-1', name: 'Youth Program', status: 'active', description: long }}
        canManage={false}
        onEdit={() => {}}
        onArchive={() => {}}
        onDelete={() => {}}
      />,
    );

    const desc = screen.getByText(long);
    expect(desc.getAttribute('style')).toContain('-webkit-line-clamp: 3');
  });

  it('manages the program directly from the card with Edit program, Pause/Resume, and two-step Delete', () => {
    const onEdit = vi.fn();
    const onArchive = vi.fn();
    const onDelete = vi.fn();
    const program = {
      id: 'program-1',
      name: 'Mentoring',
      status: 'active',
      places_filled: 48,
      capacity: 60,
      weekly_note: 'This week: 2 new matches to confirm.',
    };

    const { rerender } = render(
      <ProgramCard
        program={program}
        canManage={true}
        onEdit={onEdit}
        onArchive={onArchive}
        onDelete={onDelete}
      />,
    );

    expect(screen.getByText('LIVE')).toBeInTheDocument();
    expect(screen.getByText('48 of 60 places filled')).toBeInTheDocument();
    expect(screen.getByText('This week: 2 new matches to confirm.')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Open program workspace' })).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: 'Edit program' }));
    expect(onEdit).toHaveBeenCalledWith(program);

    fireEvent.click(screen.getByRole('button', { name: 'Pause' }));
    expect(onArchive).toHaveBeenCalledWith(program);

    fireEvent.click(screen.getByRole('button', { name: 'Delete' }));
    expect(onDelete).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(screen.queryByRole('button', { name: 'Confirm delete' })).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: 'Delete' }));
    fireEvent.click(screen.getByRole('button', { name: 'Confirm delete' }));
    expect(onDelete).toHaveBeenCalledWith(program);

    rerender(
      <ProgramCard
        program={{ ...program, status: 'paused' }}
        canManage={true}
        onEdit={onEdit}
        onArchive={onArchive}
        onDelete={onDelete}
      />,
    );
    expect(screen.getByRole('button', { name: 'Resume' })).toBeInTheDocument();
  });

  it('opens the program roster in place when onOpenRoster is provided and hides write controls when canManage is false', () => {
    const onOpenRoster = vi.fn();
    render(
      <ProgramCard
        program={{ id: 'program-1', name: 'Youth Program' }}
        canManage={false}
        onEdit={vi.fn()}
        onArchive={vi.fn()}
        onDelete={vi.fn()}
        onOpenRoster={onOpenRoster}
      />,
    );

    expect(screen.queryByRole('button', { name: 'Edit program' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Pause' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Delete' })).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: 'Open roster' }));
    expect(onOpenRoster).toHaveBeenCalledWith('program-1');
  });

  it('states when place counts and the weekly update are missing', () => {
    render(<ProgramCard program={{ id: 'program-3', name: 'Mentoring' }} />);

    expect(screen.getByText('Place counts not recorded')).toBeInTheDocument();
    expect(screen.getByText('No weekly update recorded.')).toBeInTheDocument();
    expect(screen.queryByText(/48 of 60 places filled/)).not.toBeInTheDocument();
  });

  it('does not label a missing status live or treat a zero budget as unset', () => {
    render(<ProgramCard program={{ id: 'program-4', name: 'Food Access', budget: 0 }} />);

    expect(screen.getByText('STATUS UNKNOWN')).toBeInTheDocument();
    expect(screen.queryByText('LIVE')).not.toBeInTheDocument();
    expect(screen.getByText('$0')).toBeInTheDocument();
  });
});
