import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { VolunteerPhoneInviteFields } from './VolunteerPhoneInviteFields';

describe('VolunteerPhoneInviteFields', () => {
  it('propagates name, phone, shift note, and consent checkbox changes', () => {
    const onName = vi.fn();
    const onPhone = vi.fn();
    const onNote = vi.fn();
    const onConsent = vi.fn();

    render(
      <VolunteerPhoneInviteFields
        firstName=""
        phone=""
        shiftNote=""
        consentConfirmed={false}
        onChangeFirstName={onName}
        onChangePhone={onPhone}
        onChangeShiftNote={onNote}
        onChangeConsent={onConsent}
      />,
    );

    fireEvent.change(screen.getByRole('textbox', { name: 'Volunteer First Name' }), {
      target: { value: 'Alex' },
    });
    fireEvent.change(screen.getByRole('textbox', { name: 'Volunteer Mobile Number' }), {
      target: { value: '+15105550199' },
    });
    fireEvent.change(screen.getByRole('textbox', { name: 'Shift or Role Note' }), {
      target: { value: 'Food Recovery' },
    });
    fireEvent.click(
      screen.getByRole('checkbox', { name: 'Organization has permission to text this recipient' }),
    );

    expect(onName).toHaveBeenCalledWith('Alex');
    expect(onPhone).toHaveBeenCalledWith('+15105550199');
    expect(onNote).toHaveBeenCalledWith('Food Recovery');
    expect(onConsent).toHaveBeenCalledWith(true);
  });
});
