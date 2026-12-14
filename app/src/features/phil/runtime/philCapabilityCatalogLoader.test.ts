import { afterEach, describe, expect, it } from 'vitest';
import { renderHook, waitFor } from '@testing-library/react';
import {
  loadPhilCapabilityCatalog,
  resetPhilCapabilityCatalogForTest,
  usePhilCapabilityCatalog,
} from './philCapabilityCatalogLoader';
import { PHIL_CAPABILITY_CATALOG } from './philCapabilityCatalog.generated';
import { PHIL_CAPABILITY_INDEX } from './philManifest.generated';

afterEach(() => {
  resetPhilCapabilityCatalogForTest();
});

describe('philCapabilityCatalogLoader', () => {
  it('loads the generated catalog and shares one load across callers', async () => {
    const [first, second] = await Promise.all([
      loadPhilCapabilityCatalog(),
      loadPhilCapabilityCatalog(),
    ]);
    expect(first).toBe(PHIL_CAPABILITY_CATALOG);
    expect(second).toBe(first);
    expect(first.length).toBeGreaterThan(0);
  });

  it('the hook starts empty and loading, then fills in with the full rows', async () => {
    const { result } = renderHook(() => usePhilCapabilityCatalog());
    expect(result.current.catalog).toEqual([]);
    expect(result.current.loading).toBe(true);
    expect(result.current.failed).toBe(false);

    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.catalog).toBe(PHIL_CAPABILITY_CATALOG);
    expect(result.current.failed).toBe(false);
  });

  it('a later mount renders with the rows at once when they are already loaded', async () => {
    await loadPhilCapabilityCatalog();
    const { result } = renderHook(() => usePhilCapabilityCatalog());
    expect(result.current.loading).toBe(false);
    expect(result.current.catalog).toBe(PHIL_CAPABILITY_CATALOG);
  });
});

describe('PHIL_CAPABILITY_INDEX', () => {
  it('is the catalog projected to name, label, access and scope, in catalog order', () => {
    expect(PHIL_CAPABILITY_INDEX).toEqual(
      PHIL_CAPABILITY_CATALOG.map(({ name, label, access, scope }) => ({
        name,
        label,
        access,
        scope,
      })),
    );
  });
});
