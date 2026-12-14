import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { QuickCreateProgramBar } from './QuickCreateProgramBar';

describe('QuickCreateProgramBar', () => {
  it('submits program name, selected status pill, and parsed capacity', async () => {
    const onCreateProgram = vi.fn().mockResolvedValue(undefined);
    render(
      <QuickCreateProgramBar
        busy={false}
        atProgramLimit={false}
        onCreateProgram={onCreateProgram}
      />,
    );

    fireEvent.change(screen.getByLabelText('New program name'), {
      target: { value: 'Evening Tutoring' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Planning' }));
    fireEvent.change(screen.getByLabelText('Initial target capacity'), {
      target: { value: '30' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Create Program' }));

    await waitFor(() =>
      expect(onCreateProgram).toHaveBeenCalledWith({
        name: 'Evening Tutoring',
        status: 'planning',
        capacity: 30,
      }),
    );
    expect(screen.getByLabelText('New program name')).toHaveValue('');
  });
});
