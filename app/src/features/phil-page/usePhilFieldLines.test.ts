import { beforeEach, describe, expect, it, vi } from 'vitest';

const api = vi.hoisted(() => ({ listPrograms: vi.fn(), listChannels: vi.fn() }));
vi.mock('@api', () => ({
  programsApi: { list: api.listPrograms },
  programFieldChannelsApi: { list: api.listChannels },
}));

import { readPhilFieldLines } from './usePhilFieldLines';

beforeEach(() => {
  vi.clearAllMocks();
});

describe('readPhilFieldLines', () => {
  it('reads each program and the phones enrolled on its field line', async () => {
    api.listPrograms.mockResolvedValue({
      data: { programs: [{ id: 'p1', name: 'Pantry' }, { name: 'No id' }, { id: 'p2' }] },
      error: null,
    });
    api.listChannels.mockImplementation(async (id: string) => ({
      data: id === 'p1' ? [{ active: true }, { active: false }] : [],
      error: null,
    }));
    const lines = await readPhilFieldLines('np-1');
    expect(lines.programs.map((p) => p.id)).toEqual(['p1', 'p2']);
    expect(lines.phonesByProgram.get('p1')).toEqual([{ active: true }, { active: false }]);
    expect(lines.phonesByProgram.get('p2')).toEqual([]);
    expect(api.listPrograms).toHaveBeenCalledWith('np-1');
  });

  it('fails the whole read when any part fails, so nothing reads as "Not set up"', async () => {
    api.listPrograms.mockResolvedValueOnce({ data: null, error: { message: 'denied' } });
    await expect(readPhilFieldLines('np-1')).rejects.toThrow('Programs did not load.');
    api.listPrograms.mockResolvedValueOnce({ data: { programs: [{ id: 'p1' }] }, error: null });
    api.listChannels.mockResolvedValueOnce({ data: [], error: { message: 'denied' } });
    await expect(readPhilFieldLines('np-1')).rejects.toThrow('Field lines did not load.');
  });
});
