import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { PhilVolunteerWaiverModal } from './PhilVolunteerWaiverModal';
import type { VolunteerOnboardingSubmission } from '../contracts/philDataStandard';

const FIXED = new Date('2026-03-04T10:00:00.000Z');

function setup() {
  const onSubmit = vi.fn<(s: VolunteerOnboardingSubmission) => void>();
  render(
    <PhilVolunteerWaiverModal
      shiftId="shift-1"
      orgName="Helping Hands"
      waiverTemplateText="Org waiver body"
      waiverTemplateVersion="v2"
      onSubmit={onSubmit}
      now={() => FIXED}
    />,
  );
  return onSubmit;
}

function fillContact() {
  fireEvent.change(screen.getByLabelText(/emergency contact name/i), { target: { value: 'Ana' } });
  fireEvent.change(screen.getByLabelText(/emergency contact phone/i), {
    target: { value: '555-0100' },
  });
}

const ack = () => fireEvent.click(screen.getByLabelText(/AB 506/i));

describe('PhilVolunteerWaiverModal', () => {
  it('attributes the waiver to the nonprofit and shows its text', () => {
    setup();
    expect(screen.getByText(/provided by Helping Hands, not by Mind Light/i)).toBeInTheDocument();
    expect(screen.getByText('Org waiver body')).toBeInTheDocument();
    expect(screen.getByText(/Date: 2026-03-04/)).toBeInTheDocument();
  });

  it('submits an adult with signature', async () => {
    const onSubmit = setup();
    const user = userEvent.setup();
    await user.click(screen.getByRole('combobox', { name: /t-shirt size/i }));
    await user.click(screen.getByRole('option', { name: 'XL' }));
    fillContact();
    fireEvent.change(screen.getByLabelText(/electronic signature/i), { target: { value: 'Sam' } });
    ack();
    fireEvent.click(screen.getByLabelText(/allow photos/i));
    fireEvent.click(screen.getByRole('button', { name: 'Sign and Submit' }));
    expect(onSubmit).toHaveBeenCalledTimes(1);
    const sub = onSubmit.mock.calls[0][0];
    expect(sub.tshirtSize).toBe('XL');
    expect(sub.isMinor).toBe(false);
    expect(sub.waiverSignedAtIso).toBe(FIXED.toISOString());
    expect(sub.photoReleaseOptIn).toBe(true);
    expect(sub.ab506Status).toBe('pending_live_scan');
  });

  it('routes under 18 to guardian e-sign with no self signature', () => {
    const onSubmit = setup();
    fireEvent.click(screen.getByLabelText('Under 18'));
    expect(screen.queryByLabelText(/electronic signature/i)).toBeNull();
    expect(screen.getByRole('note')).toHaveTextContent(/under 18/i);
    fillContact();
    ack();
    fireEvent.change(screen.getByLabelText(/guardian email/i), { target: { value: 'p@x.org' } });
    fireEvent.click(screen.getByRole('button', { name: 'Send Guardian E-Sign Link' }));
    const sub = onSubmit.mock.calls[0][0];
    expect(sub.isMinor).toBe(true);
    expect(sub.guardianEmail).toBe('p@x.org');
    expect(sub.waiverSignedAtIso).toBeUndefined();
  });

  it('shows validation errors inline and blocks submit', () => {
    const onSubmit = setup();
    fireEvent.click(screen.getByLabelText('Under 18'));
    fireEvent.click(screen.getByRole('button', { name: 'Send Guardian E-Sign Link' }));
    const alert = screen.getByRole('alert');
    expect(alert).toHaveTextContent(/emergencyContactName is required/);
    expect(alert).toHaveTextContent(/guardianEmail is required for minors/);
    expect(alert).toHaveTextContent(/AB 506/);
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it('requires notes when meal preference is other and a signature for adults', async () => {
    const onSubmit = setup();
    const user = userEvent.setup();
    await user.click(screen.getByRole('combobox', { name: /meal preference/i }));
    await user.click(screen.getByRole('option', { name: /other/i }));
    fillContact();
    ack();
    fireEvent.click(screen.getByRole('button', { name: 'Sign and Submit' }));
    const alert = screen.getByRole('alert');
    expect(alert).toHaveTextContent(/dietaryNotes is required/);
    expect(alert).toHaveTextContent(/sign electronically/);
    expect(onSubmit).not.toHaveBeenCalled();
  });
});
