import { describe, expect, it } from 'vitest';
import { isIsoCurrencyCode, isoCurrencyOptions } from './isoCurrency';
import { stateCodeFor, usStateOptions } from './usStates';
import { displayUsPhone, formatUsPhone, isValidUsPhone } from './usPhone';

describe('iso currency options', () => {
  it('lists USD by its ISO code and English name', () => {
    const usd = isoCurrencyOptions().find((option) => option.value === 'USD');
    expect(usd?.label.startsWith('USD')).toBe(true);
    expect(isIsoCurrencyCode('usd')).toBe(true);
    expect(isIsoCurrencyCode('US')).toBe(false);
    expect(isIsoCurrencyCode('Dollar')).toBe(false);
  });

  it('keeps a current non-list value visible so it can be replaced', () => {
    const options = isoCurrencyOptions('US');
    expect(options[0]).toEqual({ value: 'US', label: 'US' });
  });
});

describe('US state options', () => {
  it('resolves a code or a full name to the postal abbreviation', () => {
    expect(stateCodeFor('co')).toBe('CO');
    expect(stateCodeFor('Colorado')).toBe('CO');
    expect(stateCodeFor('District of Columbia')).toBe('DC');
    expect(stateCodeFor('US')).toBeNull();
    expect(usStateOptions('Colorado').some((option) => option.value === 'CO')).toBe(true);
  });
});

describe('US phone formatting', () => {
  it('formats as the digits arrive and accepts a leading 1', () => {
    expect(formatUsPhone('415')).toBe('(415');
    expect(formatUsPhone('4155550134')).toBe('(415) 555-0134');
    expect(formatUsPhone('1 (415) 555-0134')).toBe('(415) 555-0134');
    expect(isValidUsPhone('')).toBe(true);
    expect(isValidUsPhone('(415) 555-0134')).toBe(true);
    expect(isValidUsPhone('555-013')).toBe(false);
    expect(displayUsPhone('4155550134')).toBe('(415) 555-0134');
    expect(displayUsPhone('+44 20 7946 0958')).toBe('+44 20 7946 0958');
  });
});
