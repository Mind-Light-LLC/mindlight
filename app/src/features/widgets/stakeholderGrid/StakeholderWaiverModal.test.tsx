import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { StakeholderWaiverModal } from './StakeholderWaiverModal';

describe('StakeholderWaiverModal', () => {
  it('renders English and Espanol volunteer release templates and fires language and close callbacks', () => {
    const onChangeLang = vi.fn();
    const onClose = vi.fn();
    const { rerender } = render(
      <StakeholderWaiverModal
        shiftId="shift-1"
        orgName="Oak Street Community Services"
        waiverLang="en"
        onChangeLang={onChangeLang}
        onSubmit={vi.fn()}
        onClose={onClose}
      />,
    );

    expect(screen.getByText(/Volunteer Release/i)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Espanol' }));
    expect(onChangeLang).toHaveBeenCalledWith('es');

    rerender(
      <StakeholderWaiverModal
        shiftId="shift-1"
        orgName="Oak Street Community Services"
        waiverLang="es"
        onChangeLang={onChangeLang}
        onSubmit={vi.fn()}
        onClose={onClose}
      />,
    );
    expect(screen.getByText(/Exencion de Voluntariado/i)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});
