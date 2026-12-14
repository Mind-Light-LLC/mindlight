import { describe, expect, it } from 'vitest';
import {
  buildFormInviteLinks,
  decodeHashPrefill,
  FORM_LANGUAGE_OPTIONS,
  getFormUiStrings,
  inferFieldAutoComplete,
  resolveFormLocale,
} from './formAccessibilityAndLocale';

describe('formAccessibilityAndLocale', () => {
  it('resolves all 7 supported locales including Tagalog aliases and falls back to English', () => {
    expect(FORM_LANGUAGE_OPTIONS).toHaveLength(7);
    expect(resolveFormLocale('es-MX', 'en-US')).toBe('es');
    expect(resolveFormLocale(null, 'fil-PH')).toBe('tl');
    expect(resolveFormLocale('ar-SA')).toBe('ar');
    expect(resolveFormLocale('de-DE')).toBe('en');

    const esUi = getFormUiStrings('es');
    expect(esUi.sendButton).toBe('Enviar');
    expect(esUi.missingRequiredSummary(1)).toContain('1 pregunta obligatoria');
    expect(esUi.missingRequiredSummary(3)).toContain('3 preguntas obligatorias');
  });

  it('decodes base64url #prefill payloads safely and ignores malformed hashes', () => {
    const payload = JSON.stringify({
      full_name: 'Elena Vance',
      dietary: ['Vegetarian', 'Nut-free', 42],
      ignoredObj: { nested: true },
    });
    const b64url = btoa(payload).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
    const decoded = decodeHashPrefill(`#prefill=${b64url}`);
    expect(decoded).toEqual({
      full_name: 'Elena Vance',
      dietary: ['Vegetarian', 'Nut-free'],
    });
    expect(decodeHashPrefill('#prefill=%%%not-valid-base64%%%')).toEqual({});
    expect(decodeHashPrefill('')).toEqual({});
  });

  it('infers WCAG autoComplete and inputMode attributes and builds localized invite links', () => {
    expect(inferFieldAutoComplete('email', 'contact_email', 'Work Email')).toEqual({
      autoComplete: 'email',
      inputMode: 'email',
    });
    expect(inferFieldAutoComplete('phone', 'mobile', 'Phone')).toEqual({
      autoComplete: 'tel',
      inputMode: 'tel',
    });
    expect(inferFieldAutoComplete('short_text', 'full_name', 'Your Name')).toEqual({
      autoComplete: 'name',
    });
    expect(inferFieldAutoComplete('short_text', 'zip_code', 'ZIP')).toEqual({
      autoComplete: 'postal-code',
      inputMode: 'numeric',
    });

    const links = buildFormInviteLinks({
      formId: 'form-123',
      formTitle: 'Saturday Pantry Sign-Up',
      nonprofitId: 'org-harbor',
      locale: 'es',
      origin: 'https://mindlight.studio/',
    });
    expect(links.shareFormUrl).toBe('https://mindlight.studio/f/form-123?lang=es');
    expect(links.volunteerUrl).toBe('https://mindlight.studio/volunteer/org-harbor?lang=es');
    expect(links.imessageHref).toContain('imessage:+14156954023?body=');
  });
});
