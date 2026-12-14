import { describe, expect, it } from 'vitest';
import {
  asArray,
  asCrmError,
  asRow,
  CRM_AFFILIATION_COLUMNS,
  CRM_INSTALLMENT_COLUMNS,
  CRM_MERGE_AUDIT_COLUMNS,
  CRM_ORG_COLUMNS,
  CRM_PLEDGE_COLUMNS,
  CRM_ROLLUP_COLUMNS,
  DEFAULT_CRM_QUERY_LIMIT,
  DONATION_CREDIT_COLUMNS,
  toCents,
} from './crmUniversalClient';

describe('crmUniversalClient', () => {
  it('defines bounded query defaults and explicit column projections without wildcards', () => {
    expect(DEFAULT_CRM_QUERY_LIMIT).toBe(500);
    for (const cols of [
      CRM_ORG_COLUMNS,
      CRM_AFFILIATION_COLUMNS,
      DONATION_CREDIT_COLUMNS,
      CRM_PLEDGE_COLUMNS,
      CRM_INSTALLMENT_COLUMNS,
      CRM_MERGE_AUDIT_COLUMNS,
      CRM_ROLLUP_COLUMNS,
    ]) {
      expect(cols).not.toContain('*');
      expect(cols.length).toBeGreaterThan(20);
    }
  });

  it('normalizes arrays, rows, cents, and errors safely', () => {
    expect(asArray<number>([1, 2])).toEqual([1, 2]);
    expect(asArray<number>(null)).toEqual([]);
    expect(asRow<{ id: string }>({ id: 'a' })).toEqual({ id: 'a' });
    expect(asRow<{ id: string }>(null)).toBeNull();
    expect(toCents(12.345)).toBe(1235);
    expect(toCents(Number.NaN)).toBe(0);
    expect(asCrmError(new Error('boom'))).toEqual({ message: 'boom' });
    expect(asCrmError({ message: 'db err' })).toEqual({ message: 'db err' });
    expect(asCrmError('raw')).toEqual({ message: 'raw' });
  });
});
