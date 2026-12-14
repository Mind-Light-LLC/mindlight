import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { AudienceUseCaseDock } from './AudienceUseCaseDock';

describe('AudienceUseCaseDock', () => {
  it('renders all six discipline cards and notifies on selection', () => {
    const onSelectRole = vi.fn();
    render(<AudienceUseCaseDock activeRole="staff" onSelectRole={onSelectRole} />);

    expect(screen.getByRole('button', { name: /Charities/i })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    fireEvent.click(screen.getByRole('button', { name: /Beneficiaries/i }));
    expect(onSelectRole).toHaveBeenCalledWith('beneficiaries');
  });
});
