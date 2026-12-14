import { act, renderHook, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { programsPageFixture } from '../data/programsPageFixture';

const listPeopleMock = vi.hoisted(() => vi.fn());
vi.mock('@api', () => ({
  programsApi: {
    listPeople: (...args: unknown[]) => listPeopleMock(...args),
  },
}));

import {
  buildServiceLedgerCsv,
  readProgramCapacity,
  triggerCsvDownload,
  useWorkbenchPeople,
  withProgramCapacityPatch,
} from './programWorkbenchData';

beforeEach(() => {
  listPeopleMock.mockReset();
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe('programWorkbenchData', () => {
  it('reads capacity from direct or workspace_config fields and builds clean workspace_config patches', () => {
    const programs = programsPageFixture().programs;
    expect(readProgramCapacity(programs[0])).toBeNull();
    expect(readProgramCapacity({ ...programs[0], capacity: 35 } as (typeof programs)[0])).toBe(35);
    expect(
      readProgramCapacity({
        ...programs[0],
        workspace_config: { capacity: 50 },
      } as (typeof programs)[0]),
    ).toBe(50);

    const patch = withProgramCapacityPatch(
      { ...programs[0], workspace_config: { theme: 'teal' } } as (typeof programs)[0],
      60,
    );
    expect(patch).toEqual({
      workspace_config: { theme: 'teal', capacity: 60 },
    });
  });

  it('loads people from programsApi.listPeople, merges fallback beneficiaries, and handles retry on error', async () => {
    const programs = programsPageFixture().programs;
    listPeopleMock.mockResolvedValueOnce({
      data: {
        people: [
          {
            id: 'person-1',
            display_name: 'Maya Lin',
            email: 'maya@example.org',
            enrollments: [{ id: 'enr-1', program_id: 'prog-pantry', status: 'active' }],
          },
        ],
      },
      error: null,
    });

    const { result } = renderHook(() =>
      useWorkbenchPeople(
        'org-1',
        programs,
        [
          {
            id: 'enr-2',
            person_id: 'person-2',
            first_name: 'Omar',
            last_name: 'Haddad',
            status: 'waitlisted',
          },
        ],
        'prog-mentors',
      ),
    );

    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.error).toBeNull();
    expect(result.current.people).toHaveLength(2);
    expect(result.current.people[0].displayName).toBe('Maya Lin');
    expect(result.current.people[0].enrollments[0].hasServerId).toBe(true);
    expect(result.current.people[1].displayName).toBe('Omar Haddad');

    listPeopleMock.mockResolvedValueOnce({
      data: null,
      error: { message: 'Temporary failure' },
    });
    const failing = renderHook(() => useWorkbenchPeople('org-1', programs));
    await waitFor(() => expect(failing.result.current.loading).toBe(false));
    expect(failing.result.current.error).toBe('Temporary failure');

    listPeopleMock.mockResolvedValueOnce({ data: { people: [] }, error: null });
    act(() => failing.result.current.reload());
    await waitFor(() => expect(failing.result.current.error).toBeNull());
    expect(failing.result.current.people).toEqual([]);
  });

  it('builds formula-safe CSV strings and triggers anchor downloads cleanly', () => {
    const csv = buildServiceLedgerCsv([
      {
        personName: 'Maya, Lin',
        email: 'maya@example.org',
        programName: 'Community Food Pantry',
        status: 'active',
        recordedDate: '2026-11-20',
        note: '=SUM(1,2)',
      },
    ]);
    expect(csv).toContain('Participant,Email,Program,Status,Recorded Date,Notes');
    expect(csv).toContain(
      '"Maya, Lin",maya@example.org,Community Food Pantry,active,2026-11-20,"\'=SUM(1,2)"',
    );

    const createObjectURL = vi.fn(() => 'blob:programs-csv');
    const revokeObjectURL = vi.fn();
    Object.defineProperty(globalThis.URL, 'createObjectURL', {
      configurable: true,
      value: createObjectURL,
    });
    Object.defineProperty(globalThis.URL, 'revokeObjectURL', {
      configurable: true,
      value: revokeObjectURL,
    });
    const clickSpy = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});

    triggerCsvDownload('service-ledger.csv', csv);
    expect(createObjectURL).toHaveBeenCalledTimes(1);
    expect(clickSpy).toHaveBeenCalledTimes(1);
    expect(revokeObjectURL).toHaveBeenCalledWith('blob:programs-csv');
  });
});
