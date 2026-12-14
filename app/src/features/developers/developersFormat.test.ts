import { describe, expect, it } from 'vitest';
import {
  READ_SCOPE,
  STAGE_SCOPE,
  errorText,
  formatDateTime,
  formatDay,
  formatNumber,
  formatPercent,
  scopeLabel,
  statusTone,
} from './developersFormat';

describe('developersFormat', () => {
  it('formats scopes, numbers, percentages, status tones, and error text', () => {
    expect(scopeLabel([READ_SCOPE, STAGE_SCOPE])).toBe('Read and propose changes');
    expect(scopeLabel([READ_SCOPE])).toBe('Read');
    expect(scopeLabel([])).toBe('No scopes');

    expect(formatDateTime(null)).toBe('Never');
    expect(formatDateTime('not-a-date')).toBe('Unknown');
    expect(formatDay('bad-day')).toBe('bad-day');
    expect(formatDay('2026-11-28')).toContain('28');

    expect(formatNumber(1200)).toContain('200');
    expect(formatPercent(0, 0)).toBe('0%');
    expect(formatPercent(1, 20)).toBe('5.0%');
    expect(formatPercent(1, 2)).toBe('50%');

    expect(statusTone(200)).toBe('ok');
    expect(statusTone(404)).toBe('warn');
    expect(statusTone(503)).toBe('bad');

    expect(errorText(new Error('Boom'), 'Fallback')).toBe('Boom');
    expect(errorText('nope', 'Fallback')).toBe('Fallback');
  });
});
