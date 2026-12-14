import { describe, expect, it } from 'vitest';
import {
  FINANCES_APPROVAL_KINDS,
  FINANCES_BLOCK_KINDS,
  financesKindRequiresApproval,
  formatMinor,
  isFinancesBlockKind,
  restrictionLabel,
} from './financesBlockTypes';

describe('financesBlockTypes', () => {
  it('closes the kind set and gates the three approval kinds', () => {
    expect(FINANCES_BLOCK_KINDS).toHaveLength(4);
    expect(FINANCES_APPROVAL_KINDS).toEqual([
      'finances.restriction_release',
      'finances.journal_preview',
      'finances.acknowledgment_batch',
    ]);
    expect(financesKindRequiresApproval('finances.gift_match')).toBe(false);
    expect(financesKindRequiresApproval('finances.journal_preview')).toBe(true);
  });

  it('recognises only its own kinds', () => {
    expect(isFinancesBlockKind('finances.gift_match')).toBe(true);
    expect(isFinancesBlockKind('prose')).toBe(false);
    expect(isFinancesBlockKind(undefined)).toBe(false);
  });

  it('formats minor units and never turns unknown into zero', () => {
    expect(formatMinor(12_345_678, 'USD')).toBe('$123,456.78');
    expect(formatMinor(-505, 'USD')).toBe('-$5.05');
    expect(formatMinor(1_000, 'EUR')).toBe('10.00 EUR');
    expect(formatMinor(null, 'USD')).toBe('Unknown');
  });

  it('labels restrictions in words, not enum values', () => {
    expect(restrictionLabel('temporarily_restricted')).toBe('Restricted, temporary');
    expect(restrictionLabel('unrestricted')).toBe('Unrestricted');
  });
});
