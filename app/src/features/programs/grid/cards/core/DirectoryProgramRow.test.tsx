import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { programsPageFixture } from '../../data/programsPageFixture';
import { DirectoryProgramRow } from './DirectoryProgramRow';

describe('DirectoryProgramRow', () => {
  it('renders program metadata, status pills, capacity target controls, and room actions', () => {
    const data = programsPageFixture();
    const program = data.programs[0];
    const onTargetInputChange = vi.fn();
    const onToggleStatus = vi.fn();
    const onSaveCapacity = vi.fn();
    const onOpenRoom = vi.fn();
    const open = vi.fn();

    render(
      <DirectoryProgramRow
        program={program}
        data={data}
        canManage={true}
        busyKey={null}
        targetInput="120"
        onTargetInputChange={onTargetInputChange}
        onToggleStatus={onToggleStatus}
        onSaveCapacity={onSaveCapacity}
        onOpenRoom={onOpenRoom}
        open={open}
      />,
    );

    expect(screen.getByText(program.name)).toBeInTheDocument();
    fireEvent.click(screen.getByTestId(`open-room-${program.id}`));
    expect(onOpenRoom).toHaveBeenCalledWith(program.id);

    fireEvent.change(screen.getByLabelText(`Capacity target for ${program.name}`), {
      target: { value: '150' },
    });
    expect(onTargetInputChange).toHaveBeenCalledWith(program.id, '150');

    fireEvent.click(screen.getByRole('button', { name: 'Save Target' }));
    expect(onSaveCapacity).toHaveBeenCalledWith(program);

    fireEvent.click(screen.getByRole('button', { name: 'Paused' }));
    expect(onToggleStatus).toHaveBeenCalledWith(program, 'paused');

    fireEvent.click(screen.getByRole('button', { name: 'Open roster' }));
    expect(open).toHaveBeenCalledWith('enrolled');
  });
});
