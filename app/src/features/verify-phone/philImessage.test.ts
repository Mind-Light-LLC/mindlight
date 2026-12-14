import { describe, expect, it, vi } from 'vitest';
import { api } from '@api';
import {
  formatImessagePhoneDisplay,
  formatImessagePhoneInput,
  imessageElsewhereNote,
  imessageHref,
  isApplePlatform,
  RESEND_COOLDOWN_SECONDS,
  sendPublicImessagePhoneCode,
} from './philImessage';

vi.mock('@api', () => ({
  api: {
    invoke: vi.fn(),
  },
}));

describe('Text Phil over iMessage', () => {
  it('builds an imessage: link, never sms:', () => {
    expect(imessageHref(' +14155550100 ')).toBe('imessage:+14155550100');
    expect(imessageHref('phil@mindlight.studio')).toBe('imessage:phil@mindlight.studio');
    expect(imessageHref('+14155550100').startsWith('sms:')).toBe(false);
  });

  it('knows where Messages exists', () => {
    const ua = (userAgent: string, platform = '') => ({ userAgent, platform });
    expect(isApplePlatform(ua('Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X)'))).toBe(
      true,
    );
    expect(isApplePlatform(ua('Mozilla/5.0 (Macintosh; Intel Mac OS X 14_0)'))).toBe(true);
    expect(isApplePlatform(ua('Mozilla/5.0 (Windows NT 10.0; Win64; x64)', 'Win32'))).toBe(false);
    expect(isApplePlatform(ua('Mozilla/5.0 (Linux; Android 14)', 'Linux armv8l'))).toBe(false);
  });

  it('tells a non-Apple reader where to text, with no 628 number and no SMS offered', () => {
    const note = imessageElsewhereNote();
    expect(note).toContain('iMessage');
    expect(note).not.toContain('628');
    expect(note.toLowerCase()).not.toContain('sms');
  });

  it('formats US phone numbers live as the user types and handles backspacing cleanly', () => {
    expect(formatImessagePhoneInput('')).toBe('');
    expect(formatImessagePhoneInput('+1 (')).toBe('');
    expect(formatImessagePhoneInput('5')).toBe('+1 (5');
    expect(formatImessagePhoneInput('+1 (51')).toBe('+1 (51');
    expect(formatImessagePhoneInput('+1 (510')).toBe('+1 (510');
    expect(formatImessagePhoneInput('+1 (5105')).toBe('+1 (510) 5');
    expect(formatImessagePhoneInput('+1 (510) 579')).toBe('+1 (510) 579');
    expect(formatImessagePhoneInput('+1 (510) 5799')).toBe('+1 (510) 579-9');
    expect(formatImessagePhoneInput('+1 (510) 579-9028')).toBe('+1 (510) 579-9028');
    expect(formatImessagePhoneInput('5105799028')).toBe('+1 (510) 579-9028');
    expect(formatImessagePhoneInput('+15105799028')).toBe('+1 (510) 579-9028');
    expect(formatImessagePhoneDisplay('+15105799028')).toBe('+1 (510) 579-9028');
    expect(formatImessagePhoneDisplay('5105799028')).toBe('+1 (510) 579-9028');
    expect(RESEND_COOLDOWN_SECONDS).toBe(50);
  });

  it('reports delivery channel and retryAfterSeconds from verify-phone send', async () => {
    vi.mocked(api.invoke).mockResolvedValueOnce({
      data: { sent: true, channel: 'imessage', retryAfterSeconds: 50 },
      error: null,
    });
    const res = await sendPublicImessagePhoneCode('(510) 579-9028');
    expect(res).toEqual({
      sent: true,
      phone: '+15105799028',
      channel: 'imessage',
      retryAfterSeconds: 50,
    });
  });
});
