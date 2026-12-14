import { beforeEach, describe, expect, it } from 'vitest';
import {
  dashboardPathFor,
  isConfirmedNonprofitId,
  markConfirmedNonprofitId,
  resetConfirmedNonprofitIdsForTests,
} from './dashboardPathFor';

describe('dashboardPathFor', () => {
  const uuid = '6f1c2b3a-4d5e-4f60-8a9b-0c1d2e3f4a5b';

  it('prefers public_id on a loaded nonprofit record over the text id', () => {
    expect(dashboardPathFor({ id: 'org-slug', public_id: uuid })).toBe(`/dashboard/${uuid}`);
  });

  it('prefers camelCase publicId when present', () => {
    expect(dashboardPathFor({ nonprofitId: 'org-slug', publicId: uuid })).toBe(
      `/dashboard/${uuid}`,
    );
  });

  it('falls back to the text id when public_id is null or absent', () => {
    expect(dashboardPathFor({ id: 'org-slug', public_id: null })).toBe('/dashboard/org-slug');
    expect(dashboardPathFor({ id: 'org-slug' })).toBe('/dashboard/org-slug');
    expect(dashboardPathFor({ nonprofitId: 'org-slug' })).toBe('/dashboard/org-slug');
  });

  it('accepts a bare string id', () => {
    expect(dashboardPathFor('org-slug')).toBe('/dashboard/org-slug');
    expect(dashboardPathFor(uuid)).toBe(`/dashboard/${uuid}`);
  });

  it('returns bare /dashboard when given null, undefined, or empty strings', () => {
    expect(dashboardPathFor(null)).toBe('/dashboard');
    expect(dashboardPathFor(undefined)).toBe('/dashboard');
    expect(dashboardPathFor('')).toBe('/dashboard');
    expect(dashboardPathFor('   ')).toBe('/dashboard');
    expect(dashboardPathFor({ id: null, public_id: '  ' })).toBe('/dashboard');
  });
});

describe('confirmed nonprofit primary keys', () => {
  const primaryUuid = 'aa8145c3-81e8-4457-b148-d1b5ca55a65e';

  beforeEach(() => {
    resetConfirmedNonprofitIdsForTests();
  });

  it('tracks trimmed confirmed nonprofit ids and ignores null or blank values', () => {
    expect(isConfirmedNonprofitId(primaryUuid)).toBe(false);
    expect(isConfirmedNonprofitId(null)).toBe(false);
    expect(isConfirmedNonprofitId('')).toBe(false);
    expect(isConfirmedNonprofitId('   ')).toBe(false);

    markConfirmedNonprofitId(null);
    markConfirmedNonprofitId('   ');
    markConfirmedNonprofitId(`  ${primaryUuid}  `);

    expect(isConfirmedNonprofitId(primaryUuid)).toBe(true);
    expect(isConfirmedNonprofitId(` ${primaryUuid} `)).toBe(true);
  });

  it('clears confirmed ids when resetConfirmedNonprofitIdsForTests is called', () => {
    markConfirmedNonprofitId(primaryUuid);
    expect(isConfirmedNonprofitId(primaryUuid)).toBe(true);
    resetConfirmedNonprofitIdsForTests();
    expect(isConfirmedNonprofitId(primaryUuid)).toBe(false);
  });
});
