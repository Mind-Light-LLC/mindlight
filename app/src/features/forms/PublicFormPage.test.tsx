import React from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { parseFormDescriptor } from '@/lib/formDescriptorV1';

const getPublishedMock = vi.fn();
const submitMock = vi.fn();

vi.mock('@api', () => ({
  programFormsApi: {
    getPublished: (...args: unknown[]) => getPublishedMock(...args),
    submit: (...args: unknown[]) => submitMock(...args),
  },
}));

import PublicFormPage from './PublicFormPage';

function encodePrefill(obj: Record<string, string>): string {
  const bytes = new TextEncoder().encode(JSON.stringify(obj));
  let bin = '';
  for (let i = 0; i < bytes.length; i += 1) bin += String.fromCharCode(bytes[i]);
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

describe('PublicFormPage multilingual, voice-prefill, accessibility, and invite links', () => {
  const { descriptor } = parseFormDescriptor({
    title: 'Community Pantry Intake',
    description: 'Weekly produce support',
    fields: [
      { key: 'full_name', label: 'Full name', type: 'short_text', required: true },
      { key: 'household_photo', label: 'Optional voucher photo', type: 'photo', required: false },
      { key: 'delivery_needed', label: 'Need home delivery?', type: 'yes_no', required: true },
    ],
  });

  beforeEach(() => {
    getPublishedMock.mockReset();
    submitMock.mockReset();
    getPublishedMock.mockResolvedValue({
      data: {
        id: 'form-1',
        nonprofit_id: 'harbor-pantry',
        program_id: 'prog-1',
        title: 'Community Pantry Intake',
        description: 'Weekly produce support',
        form_type: 'intake',
        is_active: true,
        allow_anonymous: true,
        collect_email: false,
        confirmation_message: null,
        response_count: 2,
        descriptor,
        descriptorIssues: [],
      },
      error: null,
    });
    submitMock.mockResolvedValue({ data: { ok: true }, error: null });
  });

  it('hydrates editable #prefill answers, switches languages (including RTL Arabic), enforces <fieldset> VoiceOver groups, and renders invite links below', async () => {
    const prefillB64 = encodePrefill({ full_name: 'Elena Soto' });

    render(
      <MemoryRouter initialEntries={[`/f/form-1?lang=es&rt=signed-rcpt-1#prefill=${prefillB64}`]}>
        <Routes>
          <Route path="/f/:formId" element={<PublicFormPage />} />
        </Routes>
      </MemoryRouter>,
    );

    await waitFor(() => {
      expect(screen.getByTestId('form-prefill-banner').textContent).toContain('Phil');
    });

    const nameInput = screen.getByLabelText(/Full name/) as HTMLInputElement;
    expect(nameInput.value).toBe('Elena Soto');
    expect(nameInput.getAttribute('autocomplete')).toBe('name');

    // Choice group uses semantic <fieldset> + 44px touch target buttons
    const yesBtn = screen.getByRole('button', { name: 'Si' });
    expect(yesBtn.closest('fieldset')).toBeTruthy();
    expect((yesBtn as HTMLButtonElement).style.minHeight).toBe('44px');

    // Invite links below are visible on the form
    expect(screen.getByTestId('form-invite-links-footer')).toBeTruthy();
    expect(screen.getByTestId('form-invite-imessage-link').getAttribute('href')).toContain(
      'imessage:+14156954023',
    );
    expect(screen.getByTestId('form-invite-volunteer-link').getAttribute('href')).toContain(
      '/volunteer/harbor-pantry?lang=es',
    );

    // Switch to Arabic and verify dir="rtl"
    fireEvent.click(screen.getByRole('button', { name: 'العربية' }));
    expect(screen.getByRole('main').getAttribute('dir')).toBe('rtl');

    // Switch back to Spanish, choose Yes ("Si"), and submit with receiptToken forwarded
    fireEvent.click(screen.getByRole('button', { name: 'Español' }));
    fireEvent.click(screen.getByRole('button', { name: 'Si' }));
    fireEvent.click(screen.getByRole('button', { name: 'Enviar' }));

    await waitFor(() => {
      expect(submitMock).toHaveBeenCalledTimes(1);
    });
    expect(submitMock.mock.calls[0][1]).toEqual({
      full_name: 'Elena Soto',
      delivery_needed: 'Yes',
    });
    expect(submitMock.mock.calls[0][2]).toEqual({ receiptToken: 'signed-rcpt-1' });

    await waitFor(() => {
      expect(screen.getByText('Enviado. Gracias.')).toBeTruthy();
    });
    expect(screen.getByTestId('form-invite-links-footer')).toBeTruthy();
  });
});
