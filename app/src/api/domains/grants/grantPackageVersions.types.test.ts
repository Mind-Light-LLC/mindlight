import { describe, expect, it } from 'vitest';
import { readPackageVersion, readPackageVersions } from './grantPackageVersions.types';

/**
 * The package-version normalizer never throws, tolerates snake_case or camelCase
 * keys, drops a row missing application_id / package_hash or with a non-finite /
 * negative / non-integer version, coerces malformed answers_snapshot /
 * approval_summary to null, normalizes a blank locked_by to null, and coerces a
 * non-finite order_index to 0.
 */

describe('readPackageVersion', () => {
  it('normalizes a happy-path snake_case row', () => {
    const row = readPackageVersion({
      id: 'v1',
      application_id: 'app1',
      version: 2,
      package_hash: 'abcd1234',
      locked_by: 'user1',
      locked_at: '2026-07-04T00:00:00Z',
      answers_snapshot: { q1: 'a' },
      approval_summary: { readiness: 'approved' },
      order_index: 3,
      created_at: '2026-07-04T00:00:01Z',
    });
    expect(row).toEqual({
      id: 'v1',
      applicationId: 'app1',
      version: 2,
      packageHash: 'abcd1234',
      lockedBy: 'user1',
      lockedAt: '2026-07-04T00:00:00Z',
      answersSnapshot: { q1: 'a' },
      approvalSummary: { readiness: 'approved' },
      orderIndex: 3,
      createdAt: '2026-07-04T00:00:01Z',
    });
  });

  it('accepts camelCase keys', () => {
    const row = readPackageVersion({
      applicationId: 'app1',
      version: 1,
      packageHash: 'hash',
      lockedBy: 'u',
      lockedAt: 't',
    });
    expect(row?.applicationId).toBe('app1');
    expect(row?.packageHash).toBe('hash');
    expect(row?.lockedBy).toBe('u');
  });

  it('drops a row missing application_id', () => {
    expect(readPackageVersion({ version: 1, package_hash: 'h' })).toBeNull();
  });

  it('drops a row missing package_hash', () => {
    expect(readPackageVersion({ application_id: 'app1', version: 1 })).toBeNull();
  });

  it('drops a row whose version is not a finite non-negative integer', () => {
    expect(
      readPackageVersion({ application_id: 'app1', package_hash: 'h', version: -1 }),
    ).toBeNull();
    expect(
      readPackageVersion({ application_id: 'app1', package_hash: 'h', version: 1.5 }),
    ).toBeNull();
    expect(
      readPackageVersion({ application_id: 'app1', package_hash: 'h', version: Number.NaN }),
    ).toBeNull();
    expect(readPackageVersion({ application_id: 'app1', package_hash: 'h' })).toBeNull();
  });

  it('coerces malformed answers_snapshot / approval_summary to null', () => {
    const row = readPackageVersion({
      application_id: 'app1',
      version: 1,
      package_hash: 'h',
      answers_snapshot: ['not', 'an', 'object'],
      approval_summary: 'nope',
    });
    expect(row?.answersSnapshot).toBeNull();
    expect(row?.approvalSummary).toBeNull();
  });

  it('coerces a blank locked_by to null', () => {
    const row = readPackageVersion({
      application_id: 'app1',
      version: 1,
      package_hash: 'h',
      locked_by: '   ',
    });
    expect(row?.lockedBy).toBeNull();
  });

  it('coerces a non-finite order_index to 0', () => {
    const row = readPackageVersion({
      application_id: 'app1',
      version: 1,
      package_hash: 'h',
      order_index: Number.NaN,
    });
    expect(row?.orderIndex).toBe(0);
  });

  it('drops a non-object entry and never throws', () => {
    expect(readPackageVersion(null)).toBeNull();
    expect(readPackageVersion('x')).toBeNull();
    expect(readPackageVersion(42)).toBeNull();
    expect(readPackageVersion([])).toBeNull();
  });
});

describe('readPackageVersions', () => {
  it('drops rejected entries and returns the survivors', () => {
    const rows = readPackageVersions([
      { application_id: 'app1', version: 2, package_hash: 'h2' },
      { application_id: 'app1' }, // no package_hash / version → dropped
      { application_id: 'app1', version: 1, package_hash: 'h1' },
    ]);
    expect(rows).toHaveLength(2);
    expect(rows[0].version).toBe(2);
  });

  it('returns [] for non-array input', () => {
    expect(readPackageVersions(null)).toEqual([]);
    expect(readPackageVersions({})).toEqual([]);
    expect(readPackageVersions('nope')).toEqual([]);
  });
});
