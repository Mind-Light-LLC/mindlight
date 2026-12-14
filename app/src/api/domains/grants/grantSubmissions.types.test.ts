import { describe, expect, it } from 'vitest';
import { readSubmission, readSubmissions } from './grantSubmissions.types';

/**
 * The submission normalizer never throws, tolerates snake_case or camelCase keys,
 * coerces an unknown method to 'other', drops a row missing application_id or
 * package_hash, normalizes blank confirmation_number / actor_id to null, and
 * coerces a non-finite order_index to 0.
 */

describe('readSubmission', () => {
  it('normalizes a happy-path snake_case row', () => {
    const row = readSubmission({
      id: 's1',
      application_id: 'app1',
      method: 'portal',
      submitted_at: '2026-07-04T00:00:00Z',
      confirmation_number: 'CONF-9',
      package_hash: 'abcd1234',
      actor_id: 'user1',
      order_index: 2,
      created_at: '2026-07-04T00:00:01Z',
    });
    expect(row).toEqual({
      id: 's1',
      applicationId: 'app1',
      method: 'portal',
      submittedAt: '2026-07-04T00:00:00Z',
      confirmationNumber: 'CONF-9',
      packageHash: 'abcd1234',
      actorId: 'user1',
      orderIndex: 2,
      createdAt: '2026-07-04T00:00:01Z',
    });
  });

  it('accepts camelCase keys', () => {
    const row = readSubmission({
      applicationId: 'app1',
      packageHash: 'hash',
      method: 'email',
      confirmationNumber: 'C-1',
      actorId: 'u1',
      orderIndex: 5,
    });
    expect(row?.applicationId).toBe('app1');
    expect(row?.method).toBe('email');
    expect(row?.confirmationNumber).toBe('C-1');
    expect(row?.actorId).toBe('u1');
    expect(row?.orderIndex).toBe(5);
  });

  it('coerces an unknown method to other', () => {
    const row = readSubmission({ application_id: 'a', package_hash: 'h', method: 'fax' });
    expect(row?.method).toBe('other');
  });

  it('drops a row missing application_id', () => {
    expect(readSubmission({ package_hash: 'h', method: 'mail' })).toBeNull();
  });

  it('drops a row missing package_hash', () => {
    expect(readSubmission({ application_id: 'a', method: 'mail' })).toBeNull();
  });

  it('normalizes a blank confirmation_number and blank actor_id to null', () => {
    const row = readSubmission({
      application_id: 'a',
      package_hash: 'h',
      confirmation_number: '   ',
      actor_id: '',
    });
    expect(row?.confirmationNumber).toBeNull();
    expect(row?.actorId).toBeNull();
  });

  it('coerces a non-finite order_index to 0', () => {
    const row = readSubmission({
      application_id: 'a',
      package_hash: 'h',
      order_index: Number.NaN,
    });
    expect(row?.orderIndex).toBe(0);
  });

  it('returns null for non-object and array inputs', () => {
    expect(readSubmission(null)).toBeNull();
    expect(readSubmission('str')).toBeNull();
    expect(readSubmission([{ application_id: 'a', package_hash: 'h' }])).toBeNull();
  });
});

describe('readSubmissions', () => {
  it('returns [] on a non-array input', () => {
    expect(readSubmissions(null)).toEqual([]);
    expect(readSubmissions({})).toEqual([]);
  });

  it('drops rejected entries and keeps valid ones', () => {
    const rows = readSubmissions([
      { application_id: 'a', package_hash: 'h', method: 'portal' },
      { application_id: 'a' }, // no package_hash → dropped
      null,
    ]);
    expect(rows).toHaveLength(1);
    expect(rows[0].method).toBe('portal');
  });
});
