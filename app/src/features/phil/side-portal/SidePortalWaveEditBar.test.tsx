import React from 'react';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { SidePortalWaveEditBar } from './SidePortalWaveEditBar';

describe('SidePortalWaveEditBar', () => {
  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it('submits typed edit instructions and clears the input', () => {
    const onApply = vi.fn();
    render(<SidePortalWaveEditBar isStreaming={false} onApplyInstruction={onApply} />);

    const input = screen.getByTestId('side-portal-wave-input') as HTMLInputElement;
    fireEvent.change(input, { target: { value: 'Add our pantry outcomes' } });
    fireEvent.click(screen.getByTestId('side-portal-wave-apply'));

    expect(onApply).toHaveBeenCalledWith('Add our pantry outcomes');
    expect(input.value).toBe('');
  });
});
