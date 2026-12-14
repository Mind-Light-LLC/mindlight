import { describe, expect, it } from 'vitest';
import {
  AFFILIATION_KIND_LABELS,
  CREDIT_REASON_LABELS,
  formatCurrencyOrNotRecorded,
  formatDateOrNotRecorded,
  formatLocationOrNotRecorded,
  formatTextOrNotRecorded,
  INSTALLMENT_STATUS_LABELS,
  NOT_RECORDED,
  ORGANIZATION_KIND_LABELS,
  PLEDGE_STATUS_LABELS,
  RESTRICTION_TYPE_LABELS,
} from './crmUniversalFormat';

describe('crmUniversalFormat', () => {
  it('formats missing values honestly as Not recorded instead of zero or blank', () => {
    expect(formatCurrencyOrNotRecorded(null)).toBe(NOT_RECORDED);
    expect(formatCurrencyOrNotRecorded(undefined)).toBe(NOT_RECORDED);
    expect(formatCurrencyOrNotRecorded(Number.NaN)).toBe(NOT_RECORDED);
    expect(formatCurrencyOrNotRecorded(2500.5)).toBe('$2,500.50');

    expect(formatDateOrNotRecorded(null)).toBe(NOT_RECORDED);
    expect(formatDateOrNotRecorded('not-a-date')).toBe(NOT_RECORDED);
    expect(formatDateOrNotRecorded('2026-06-15T00:00:00Z')).toBe('Jun 15, 2026');

    expect(formatTextOrNotRecorded('')).toBe(NOT_RECORDED);
    expect(formatTextOrNotRecorded('  94-1234567  ')).toBe('94-1234567');

    expect(formatLocationOrNotRecorded(null, null)).toBe(NOT_RECORDED);
    expect(formatLocationOrNotRecorded('Oakland', 'CA')).toBe('Oakland, CA');
  });

  it('maps every enum to plain sentence-case nonprofit copy with no snake_case', () => {
    const allLabels = [
      ...Object.values(ORGANIZATION_KIND_LABELS),
      ...Object.values(AFFILIATION_KIND_LABELS),
      ...Object.values(CREDIT_REASON_LABELS),
      ...Object.values(PLEDGE_STATUS_LABELS),
      ...Object.values(INSTALLMENT_STATUS_LABELS),
      ...Object.values(RESTRICTION_TYPE_LABELS),
    ];
    for (const label of allLabels) {
      expect(label).not.toContain('_');
      expect(label.length).toBeGreaterThan(2);
    }
  });
});
