import { describe, expect, it } from 'vitest';
import {
  bool,
  collectBags,
  formatCoalesceWindow,
  formatHashPrefix,
  formatPredicate,
  formatResidentInitials,
  formatShortDate,
  formatUsd,
  num,
  sanitizeIncomeBand,
  str,
} from './reviewAppFormatters';

describe('reviewAppFormatters', () => {
  it('collects nested payload/args/metadata bags and reads typed fields safely', () => {
    const bags = collectBags(
      {
        payload: { count: '4', flag: true, label: '  Primary  ' },
        taskAction: { args: { fallback: 'secondary' } },
      },
      { routeNote: 'approver-route' },
    );

    expect(str(bags, 'label')).toBe('Primary');
    expect(str(bags, 'fallback')).toBe('secondary');
    expect(str(bags, 'routeNote')).toBe('approver-route');
    expect(bool(bags, 'flag')).toBe(true);
    expect(num(bags, 'count')).toBe(4);
  });

  it('formats resident initials without leaking digits or full surnames', () => {
    expect(formatResidentInitials([{ residentName: 'Devon Kim 99412' }])).toBe('Devon K.');
    expect(formatResidentInitials([{ firstName: 'Amina' }])).toBe('Amina');
    expect(formatResidentInitials([{}])).toBe('Resident applicant');
  });

  it('sanitizes income bands, hashes, dates, USD amounts, predicates, and coalesce windows', () => {
    expect(sanitizeIncomeBand('30% to 50% AMI ($41,200.00)')).toBe('30% to 50% AMI ()');
    expect(sanitizeIncomeBand(null)).toBe('Pending band calculation');
    expect(formatHashPrefix('sha256:ABCDEF0123456789')).toBe('abcdef0123');
    expect(formatHashPrefix('not-hex!')).toBeNull();
    expect(formatShortDate('2027-01-15')).toBe('Jan 15, 2027');
    expect(formatUsd([{ amountCents: 87550 }])).toBe('$875.50');
    expect(formatUsd([{ amount: 120 }])).toBe('$120.00');
    expect(formatPredicate([{ predicate: { field: 'amount', op: '>=', value: 5000 } }])).toBe(
      'amount >= 5000',
    );
    expect(formatCoalesceWindow([{ coalesceMinutes: 0 }])).toBe('Immediate');
    expect(formatCoalesceWindow([{ coalesceSeconds: 45 }])).toBe('45 sec');
  });
});
