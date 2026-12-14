import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, renderHook, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const api = vi.hoisted(() => ({ listPeople: vi.fn() }));
vi.mock('@api', () => ({
  programsApi: { listPeople: (...args: unknown[]) => api.listPeople(...args) },
}));

import { usePeopleRoll, useRereadPeopleRoll } from './peopleRead';

function wrapper() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={client}>{children}</QueryClientProvider>
  );
}

const MAYA = {
  id: 'person-1',
  display_name: 'Maya Lin',
  enrollments: [{ program_id: 'p-a', status: 'waitlisted' }],
};

beforeEach(() => {
  vi.clearAllMocks();
  api.listPeople.mockResolvedValue({ data: { people: [MAYA] }, error: null });
});

describe('usePeopleRoll', () => {
  it('reads the people once for every card on the page, and keeps no name', async () => {
    const { result } = renderHook(
      () => ({ waitlist: usePeopleRoll('org-1'), intake: usePeopleRoll('org-1') }),
      { wrapper: wrapper() },
    );
    expect(result.current.waitlist.state).toBe('loading');
    await waitFor(() => expect(result.current.waitlist.state).toBe('ready'));
    expect(api.listPeople).toHaveBeenCalledTimes(1);
    expect(api.listPeople).toHaveBeenCalledWith('org-1');
    const roll = { people: [[{ programId: 'p-a', status: 'waitlisted' }]], capped: false };
    expect(result.current.waitlist.roll).toEqual(roll);
    expect(result.current.intake.roll).toEqual(roll);
    expect(JSON.stringify(result.current.waitlist.roll)).not.toContain('Maya');
  });

  it('reports a failed read as failed, never as nobody, and reads again on retry', async () => {
    api.listPeople.mockResolvedValueOnce({ data: null, error: new Error('denied') });
    const { result } = renderHook(() => usePeopleRoll('org-1'), { wrapper: wrapper() });
    await waitFor(() => expect(result.current.state).toBe('failed'));
    expect(result.current.roll).toBeNull();
    act(() => result.current.retry());
    await waitFor(() => expect(result.current.state).toBe('ready'));
    expect(api.listPeople).toHaveBeenCalledTimes(2);
  });

  it('reports an answer it cannot read as failed', async () => {
    api.listPeople.mockResolvedValueOnce({ data: { beneficiaries: [] }, error: null });
    const { result } = renderHook(() => usePeopleRoll('org-1'), { wrapper: wrapper() });
    await waitFor(() => expect(result.current.state).toBe('failed'));
    expect(result.current.roll).toBeNull();
  });

  it('reads nothing with no organization open', () => {
    const { result } = renderHook(() => usePeopleRoll(''), { wrapper: wrapper() });
    expect(result.current.state).toBe('loading');
    expect(api.listPeople).not.toHaveBeenCalled();
  });

  it('reads the people again when asked, after a pop-up that can change them', async () => {
    const { result } = renderHook(
      () => ({ read: usePeopleRoll('org-1'), reread: useRereadPeopleRoll('org-1') }),
      { wrapper: wrapper() },
    );
    await waitFor(() => expect(result.current.read.state).toBe('ready'));
    api.listPeople.mockResolvedValueOnce({ data: { people: [] }, error: null });
    act(() => result.current.reread());
    await waitFor(() => expect(result.current.read.roll?.people).toEqual([]));
    expect(api.listPeople).toHaveBeenCalledTimes(2);
  });
});
