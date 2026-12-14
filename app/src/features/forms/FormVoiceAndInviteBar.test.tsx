import { fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  FormInviteLinksFooter,
  FormLanguageBar,
  VoiceFieldDictationButton,
} from './FormVoiceAndInviteBar';

describe('FormVoiceAndInviteBar', () => {
  afterEach(() => {
    const win = window as unknown as { SpeechRecognition?: unknown };
    delete win.SpeechRecognition;
  });

  it('switches language pills in FormLanguageBar with aria-pressed state', () => {
    const onSelectLocale = vi.fn();
    render(<FormLanguageBar locale="en" onSelectLocale={onSelectLocale} accent="#7c3aed" />);

    const nav = screen.getByTestId('form-language-bar');
    expect(nav).toBeTruthy();
    const esBtn = screen.getByRole('button', { name: 'Español' });
    expect(esBtn.getAttribute('aria-pressed')).toBe('false');
    fireEvent.click(esBtn);
    expect(onSelectLocale).toHaveBeenCalledWith('es');
  });

  it('renders localized iMessage, copy-invite, and volunteer links in FormInviteLinksFooter', () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.assign(navigator, { clipboard: { writeText } });

    render(
      <FormInviteLinksFooter
        formId="form-pantry"
        formTitle="Pantry Intake"
        nonprofitId="org-harbor"
        locale="es"
      />,
    );

    const imsg = screen.getByTestId('form-invite-imessage-link');
    expect(imsg.getAttribute('href')).toContain('imessage:+14156954023');

    const vol = screen.getByTestId('form-invite-volunteer-link');
    expect(vol.getAttribute('href')).toContain('/volunteer/org-harbor?lang=es');

    const copyBtn = screen.getByTestId('form-invite-copy-btn');
    fireEvent.click(copyBtn);
    expect(writeText).toHaveBeenCalled();
    expect(screen.getByText('Copiado!')).toBeTruthy();
  });

  it('hides VoiceFieldDictationButton when SpeechRecognition is absent and captures spoken text when available', () => {
    const onTranscript = vi.fn();
    const { unmount } = render(
      <VoiceFieldDictationButton
        locale="en"
        fieldLabel="Dietary restrictions"
        onTranscript={onTranscript}
      />,
    );
    expect(screen.queryByRole('button')).toBeNull();
    unmount();

    class FakeSpeechRecognition {
      lang = '';
      interimResults = false;
      maxAlternatives = 1;
      onresult: ((e: { results: Array<Array<{ transcript: string }>> }) => void) | null = null;
      onerror: (() => void) | null = null;
      onend: (() => void) | null = null;
      start() {
        this.onresult?.({ results: [[{ transcript: ' Vegetarian and nut-free ' }]] });
        this.onend?.();
      }
    }
    (window as unknown as { SpeechRecognition?: unknown }).SpeechRecognition =
      FakeSpeechRecognition;

    render(
      <VoiceFieldDictationButton
        locale="en"
        fieldLabel="Dietary restrictions"
        onTranscript={onTranscript}
      />,
    );
    const micBtn = screen.getByRole('button', { name: /Voice input: Dietary restrictions/i });
    fireEvent.click(micBtn);
    expect(onTranscript).toHaveBeenCalledWith('Vegetarian and nut-free');
  });
});
