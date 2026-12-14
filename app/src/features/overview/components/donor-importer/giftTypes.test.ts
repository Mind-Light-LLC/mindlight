import { describe, expect, it } from 'vitest';

import { classifyGiftType } from './giftTypes';

describe('classifyGiftType', () => {
  it.each([
    ['Pledge', 'pledge'],
    ['Soft credit', 'soft_credit'],
    ['In Kind', 'in_kind'],
    ['in-kind', 'in_kind'],
    ['Non-cash', 'in_kind'],
    ['Other income', 'other_income'],
  ])('holds back %s as %s', (raw, kind) => {
    expect(classifyGiftType(raw)).toBe(kind);
  });

  it.each([
    'Gift',
    'Installment',
    'Pledge payment',
    'Matching',
    'In memory of',
    'Stock',
    'Anything new',
    '',
    null,
  ])('imports %s as a gift', (raw) => {
    expect(classifyGiftType(raw)).toBeNull();
  });
});
