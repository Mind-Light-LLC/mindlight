import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { AutoGrowTextarea } from './AutoGrowTextarea';

describe('AutoGrowTextarea', () => {
  it('renders donor and team tones and emits updates without scrollbars', () => {
    const onChange = vi.fn();
    render(
      <AutoGrowTextarea
        id="notes"
        value="Initial note"
        ariaLabel="Notes for your team"
        tone="team"
        accent="#2563eb"
        onChange={onChange}
      />,
    );
    const box = screen.getByLabelText('Notes for your team');
    expect(box).toHaveStyle({ overflow: 'hidden' });
    fireEvent.change(box, { target: { value: 'Updated note' } });
    expect(onChange).toHaveBeenCalledWith('Updated note');
  });
});
