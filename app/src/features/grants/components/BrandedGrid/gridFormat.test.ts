import { describe, expect, it } from 'vitest';
import { formatDisplay, formatTotal } from './gridFormat';

describe('gridFormat currency', () => {
  it('keeps USD display for callers that do not pass a code', () => {
    expect(formatDisplay('50000', 'currency')).toBe('$50,000');
    expect(formatTotal(62000.5, 'currency')).toBe('$62,000.50');
  });

  it('disambiguates CAD instead of a bare dollar', () => {
    const cad = formatDisplay('50000', 'currency', 'CAD');
    expect(cad).toContain('50,000');
    expect(cad).toContain('CAD');
    expect(cad).not.toBe('$50,000');
  });
});
