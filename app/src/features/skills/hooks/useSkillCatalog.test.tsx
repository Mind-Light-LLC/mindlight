import { afterEach, describe, expect, it, vi } from 'vitest';
import { renderHook, waitFor } from '@testing-library/react';
import { useSkillCatalog } from './useSkillCatalog';

vi.mock('@contexts/WorkspaceContext', () => ({
  useWorkspace: () => ({ planTier: 'enterprise', meetsTierRequirement: () => true }),
}));

afterEach(() => {
  vi.clearAllMocks();
});

describe('useSkillCatalog', () => {
  it('returns empty lists while the catalog loads, then fills them in', async () => {
    const { result } = renderHook(() => useSkillCatalog(''));
    expect(result.current.loading).toBe(true);
    expect(result.current.flat).toEqual([]);
    expect(result.current.totalAvailable).toBe(0);

    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.flat.length).toBeGreaterThan(0);
    expect(result.current.totalAvailable).toBe(result.current.flat.length);
    expect(result.current.groups.length).toBeGreaterThan(0);
  });

  it('filters the loaded catalog by the query', async () => {
    const { result } = renderHook(() => useSkillCatalog('grant'));
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.flat.length).toBeGreaterThan(0);
    expect(result.current.flat.length).toBeLessThan(result.current.totalAvailable);
    for (const skill of result.current.flat) expect(skill.searchText).toContain('grant');
  });
});
