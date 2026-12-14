import { renderHook, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const listPrograms = vi.fn();
const listChannels = vi.fn();

vi.mock('@api', () => ({
  programsApi: { list: (...args: unknown[]) => listPrograms(...args) },
  programFieldChannelsApi: { list: (...args: unknown[]) => listChannels(...args) },
}));

import {
  countEnrolledFieldWorkers,
  useEnrolledFieldWorkerCount,
} from './useEnrolledFieldWorkerCount';

const channel = (id: string) => ({ id, active: false });

describe('countEnrolledFieldWorkers', () => {
  beforeEach(() => {
    listPrograms.mockReset();
    listChannels.mockReset();
  });

  it('sums enrollments across every program, paused included', async () => {
    listPrograms.mockResolvedValue({
      data: { programs: [{ id: 'p1' }, { id: 'p2' }] },
      error: null,
    });
    listChannels.mockImplementation(async (programId: string) => ({
      data: programId === 'p1' ? [channel('a'), channel('b')] : [channel('c')],
      error: null,
    }));
    await expect(countEnrolledFieldWorkers('np-1')).resolves.toBe(3);
    expect(listPrograms).toHaveBeenCalledWith('np-1');
  });

  it('reads zero when the org has programs and nobody enrolled', async () => {
    listPrograms.mockResolvedValue({ data: { programs: [{ id: 'p1' }] }, error: null });
    listChannels.mockResolvedValue({ data: [], error: null });
    await expect(countEnrolledFieldWorkers('np-1')).resolves.toBe(0);
  });

  it('is unknown, never zero, when the programs read fails', async () => {
    listPrograms.mockResolvedValue({ data: null, error: new Error('boom') });
    await expect(countEnrolledFieldWorkers('np-1')).resolves.toBeUndefined();
    expect(listChannels).not.toHaveBeenCalled();
  });

  it('is unknown when any per-program read fails', async () => {
    listPrograms.mockResolvedValue({
      data: { programs: [{ id: 'p1' }, { id: 'p2' }] },
      error: null,
    });
    listChannels.mockImplementation(async (programId: string) =>
      programId === 'p2'
        ? { data: [], error: { message: 'denied' } }
        : { data: [channel('a')], error: null },
    );
    await expect(countEnrolledFieldWorkers('np-1')).resolves.toBeUndefined();
  });
});

describe('useEnrolledFieldWorkerCount', () => {
  beforeEach(() => {
    listPrograms.mockReset();
    listChannels.mockReset();
  });

  it('stays idle with no org and resolves once given one', async () => {
    listPrograms.mockResolvedValue({ data: { programs: [{ id: 'p1' }] }, error: null });
    listChannels.mockResolvedValue({ data: [], error: null });
    const { result, rerender } = renderHook(
      ({ id }: { id: string | null }) => useEnrolledFieldWorkerCount(id),
      { initialProps: { id: null as string | null } },
    );
    expect(result.current).toBeUndefined();
    expect(listPrograms).not.toHaveBeenCalled();
    rerender({ id: 'np-1' });
    await waitFor(() => expect(result.current).toBe(0));
  });
});
