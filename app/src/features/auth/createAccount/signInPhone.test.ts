import { describe, expect, it } from 'vitest';
import { formatSignInPhoneInput, toSignInPhone } from './signInPhone';

describe('toSignInPhone', () => {
  it('reads a bare ten digit number as a US mobile', () => {
    expect(toSignInPhone('(510) 555-0134')).toBe('+15105550134');
    expect(toSignInPhone('510.555.0134')).toBe('+15105550134');
  });

  it('accepts a leading 1 with or without the plus sign', () => {
    expect(toSignInPhone('1 510 555 0134')).toBe('+15105550134');
    expect(toSignInPhone('+1 (510) 555-0134')).toBe('+15105550134');
  });

  it('keeps another country only when its code is typed with a plus sign', () => {
    expect(toSignInPhone('+44 20 7946 0958')).toBe('+442079460958');
    expect(toSignInPhone('44 20 7946 0958')).toBe('');
  });

  it('returns nothing for input that cannot be a phone number', () => {
    expect(toSignInPhone('')).toBe('');
    expect(toSignInPhone('555-0134')).toBe('');
    expect(toSignInPhone('+1234')).toBe('');
    expect(toSignInPhone('+1234567890123456')).toBe('');
  });
});

describe('formatSignInPhoneInput', () => {
  it('formats a US number as it is typed', () => {
    expect(formatSignInPhoneInput('510')).toBe('(510');
    expect(formatSignInPhoneInput('5105550')).toBe('(510) 555-0');
    expect(formatSignInPhoneInput('5105550134')).toBe('(510) 555-0134');
  });

  it('keeps the country code a person typed', () => {
    expect(formatSignInPhoneInput('+')).toBe('+');
    expect(formatSignInPhoneInput('+1')).toBe('+1');
    expect(formatSignInPhoneInput('+15105550134')).toBe('+1 (510) 555-0134');
    expect(formatSignInPhoneInput('+442079460958')).toBe('+442079460958');
  });

  it('round-trips into the shape the sign-in service expects', () => {
    expect(toSignInPhone(formatSignInPhoneInput('5105550134'))).toBe('+15105550134');
    expect(toSignInPhone(formatSignInPhoneInput('+15105550134'))).toBe('+15105550134');
  });
});
