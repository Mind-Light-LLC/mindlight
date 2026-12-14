import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { renderHook, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('@api', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@api')>()),
  programsApi: { list: vi.fn() },
}));

import { programsApi } from '@api';
import { enrolledCard } from './cards/core/enrolledCard';
import { ProgramsBorrowedData, programsBorrowedCards, useProgramsBorrowedData } from './borrowed';

const list = vi.mocked(programsApi.list);

function wrapper({ children }: { children: ReactNode }) {
  const client = new QueryClient({ defaultOptions: { queries: { retryDelay: 0, gcTime: 0 } } });
  return <QueryClientProvider client={client}>{children}</QueryClientProvider>;
}

beforeEach(() => list.mockReset());

describe('what another page borrows from Programs', () => {
  it('hands over the enrolled module, the provider and the read behind it', () => {
    const borrowed = programsBorrowedCards();
    expect(borrowed.cards.map((module) => module.card.key)).toEqual(['enrolled']);
    expect(borrowed.cards[0]).toBe(enrolledCard);
    expect(borrowed.Data).toBe(ProgramsBorrowedData);
    expect(borrowed.useData).toBe(useProgramsBorrowedData);
  });

  it('reads the programs once, drops the internal rows, and leaves every other field empty', async () => {
    list.mockResolvedValue({
      data: {
        programs: [
          { id: 'p1', name: 'Pantry', status: 'active' },
          { id: 'p2', name: '[Synthetic Profile] corpus', status: 'active' },
          { id: 'p3', name: 'Hidden', description: 'Do not display in product' },
          { id: '', name: 'No id' },
        ],
      },
      error: null,
    } as Awaited<ReturnType<typeof programsApi.list>>);
    const { result } = renderHook(() => useProgramsBorrowedData('org-1'), { wrapper });
    expect(result.current.reads.programs.state).toBe('loading');
    await waitFor(() => expect(result.current.reads.programs.state).toBe('ready'));
    expect(result.current.programs.map((program) => program.id)).toEqual(['p1']);
    expect(result.current.activeEnrollment).toBeNull();
    expect(result.current.peopleServed).toBeNull();
    expect(result.current.bodies).toBeNull();
    expect(result.current.roster).toEqual([]);
    expect(list).toHaveBeenCalledWith('org-1');
    expect(list).toHaveBeenCalledTimes(1);
  });

  it("says the read failed, in the API's own words, after one quiet retry, and reads again on retry", async () => {
    const down = { data: null, error: { message: 'Programs are down' } } as never;
    list.mockResolvedValueOnce(down).mockResolvedValueOnce(down);
    list.mockResolvedValueOnce({ data: { programs: [] }, error: null } as never);
    const { result } = renderHook(() => useProgramsBorrowedData('org-1'), { wrapper });
    await waitFor(() => expect(result.current.reads.programs.state).toBe('failed'));
    expect(result.current.reads.programs.error).toBe('Programs are down');
    expect(list).toHaveBeenCalledTimes(2);
    result.current.retry();
    await waitFor(() => expect(result.current.reads.programs.state).toBe('ready'));
    expect(list).toHaveBeenCalledTimes(3);
  });

  it('reads nothing without an organization', () => {
    const { result } = renderHook(() => useProgramsBorrowedData(''), { wrapper });
    expect(result.current.reads.programs.state).toBe('ready');
    expect(result.current.programs).toEqual([]);
    expect(list).not.toHaveBeenCalled();
  });
});
