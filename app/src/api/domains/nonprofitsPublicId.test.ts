import { beforeEach, describe, expect, it, vi } from 'vitest';
import api from '@api/client';
import {
  getNonprofitByPublicId,
  isNonprofitPublicId,
  resolveDoorNonprofitId,
} from './nonprofitsPublicId';

vi.mock('@api/client', () => ({
  default: {
    list: vi.fn(),
  },
}));

const list = api.list as unknown as ReturnType<typeof vi.fn>;
const UUID = '6f1c2b3a-4d5e-4f60-8a9b-0c1d2e3f4a5b';

describe('isNonprofitPublicId', () => {
  it('accepts a uuid in either case and rejects text ids', () => {
    expect(isNonprofitPublicId(UUID)).toBe(true);
    expect(isNonprofitPublicId(UUID.toUpperCase())).toBe(true);
    expect(isNonprofitPublicId('mind-light-test-nonprofit')).toBe(false);
    expect(isNonprofitPublicId('np-test-1')).toBe(false);
    expect(isNonprofitPublicId('')).toBe(false);
    expect(isNonprofitPublicId(null)).toBe(false);
    expect(isNonprofitPublicId(undefined)).toBe(false);
  });
});

describe('getNonprofitByPublicId', () => {
  beforeEach(() => {
    list.mockReset();
  });

  it('reads id and name from nonprofits by public_id', async () => {
    list.mockResolvedValue({ data: [{ id: 'org-a', name: 'Org A' }], error: null });
    const result = await getNonprofitByPublicId(UUID.toUpperCase());
    expect(list).toHaveBeenCalledWith(
      'nonprofits',
      { public_id: UUID },
      { select: 'id, name', limit: 1 },
    );
    expect(result).toEqual({ data: { id: 'org-a', name: 'Org A' }, error: null });
  });

  it('returns no data and no error when nothing carries the alias', async () => {
    list.mockResolvedValue({ data: [], error: null });
    expect(await getNonprofitByPublicId(UUID)).toEqual({ data: null, error: null });
  });

  it('surfaces a query failure as an Error', async () => {
    list.mockResolvedValue({ data: [], error: { message: 'permission denied' } });
    const result = await getNonprofitByPublicId(UUID);
    expect(result.data).toBeNull();
    expect(result.error).toBeInstanceOf(Error);
    expect(result.error?.message).toBe('permission denied');
  });

  it('refuses a non-uuid without touching the database', async () => {
    const result = await getNonprofitByPublicId('org-a');
    expect(list).not.toHaveBeenCalled();
    expect(result.data).toBeNull();
    expect(result.error).toBeInstanceOf(Error);
  });
});

describe('resolveDoorNonprofitId', () => {
  beforeEach(() => {
    list.mockReset();
  });

  it('passes a legacy text id through untouched and without a read', async () => {
    expect(await resolveDoorNonprofitId('org-a')).toBe('org-a');
    expect(list).not.toHaveBeenCalled();
  });

  it('returns null for an absent id', async () => {
    expect(await resolveDoorNonprofitId(null)).toBeNull();
    expect(await resolveDoorNonprofitId(undefined)).toBeNull();
    expect(await resolveDoorNonprofitId('')).toBeNull();
  });

  it('swaps a uuid alias for the text id it resolves to', async () => {
    list.mockResolvedValue({ data: [{ id: 'org-a', name: 'Org A' }], error: null });
    expect(await resolveDoorNonprofitId(UUID)).toBe('org-a');
  });

  it('hands an unresolved uuid on unchanged so the membership check refuses it', async () => {
    list.mockResolvedValue({ data: [], error: null });
    expect(await resolveDoorNonprofitId(UUID)).toBe(UUID);
  });

  it('hands the uuid on unchanged when the read fails, never throwing', async () => {
    list.mockRejectedValue(new Error('network down'));
    await expect(resolveDoorNonprofitId(UUID)).resolves.toBe(UUID);
  });
});
