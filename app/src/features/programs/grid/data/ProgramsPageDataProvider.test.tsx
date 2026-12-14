import React from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { renderHook } from '@testing-library/react';
import type { FieldProposal } from '@api';

vi.mock('../../programs-view/useProgramsData', () => ({ useProgramsData: vi.fn() }));
vi.mock('../../hooks/useBeneficiaries', () => ({ useBeneficiaries: vi.fn() }));
vi.mock('../../programs-view/useProgramFinancials', () => ({ useProgramFinancials: vi.fn() }));
vi.mock('../../programs-view/useOrgFieldProposals', () => ({ useOrgFieldProposals: vi.fn() }));

import { useProgramsData } from '../../programs-view/useProgramsData';
import { useBeneficiaries, type UseBeneficiariesReturn } from '../../hooks/useBeneficiaries';
import {
  useProgramFinancials,
  type ProgramFinancialsEntry,
} from '../../programs-view/useProgramFinancials';
import { useOrgFieldProposals } from '../../programs-view/useOrgFieldProposals';
import {
  ProgramsPageDataProvider,
  ProgramsPageDataValue,
  useProgramsPageData,
} from './ProgramsPageDataProvider';
import { programsPageFixture } from './programsPageFixture';

type ProgramsData = ReturnType<typeof useProgramsData>;
type ProviderProps = React.ComponentProps<typeof ProgramsPageDataProvider>;

const PANTRY = { id: 'p1', name: 'Pantry', lead_team_member_id: 't1' };
const MENTORS = { id: 'p2', name: 'Mentors' };
const CAMPAIGNS = [{ id: 'c1', program_id: 'p1', raised: 500 }];
const ROSTER = [{ id: 't1', profiles: { full_name: 'Ana Ruiz' } }];
const ENTRY: ProgramFinancialsEntry = {
  moneyIn: 500,
  spend: 100,
  budget: 1000,
  coverage: null,
  health: 'good',
};
const REPORTS = [
  { id: 'r1', evidence: { mediaUrl: 'photo.jpg' } },
  { id: 'r2', evidence: { mediaUrl: null } },
] as FieldProposal[];

function programsDataOf(overrides: Partial<ProgramsData> = {}): ProgramsData {
  return {
    programs: [PANTRY, { name: 'No id' }, MENTORS],
    setPrograms: vi.fn(),
    campaigns: CAMPAIGNS,
    mappedProgramIds: new Set(['p1']),
    roster: ROSTER,
    loading: false,
    error: null,
    reloadPrograms: vi.fn().mockResolvedValue(undefined),
    handleSave: vi.fn(),
    handleDelete: vi.fn(),
    handleArchive: vi.fn(),
    ...overrides,
  };
}

const setSelectedProgramId = vi.fn();
function beneOf(selectedProgramId = ''): UseBeneficiariesReturn {
  const peopleServed = { active_people: 57, enrollments: 63, service_events: 140 };
  return { selectedProgramId, setSelectedProgramId, peopleServed } as unknown as UseBeneficiariesReturn;
}

function renderPage(props: Partial<ProviderProps> = {}) {
  const wrapper = ({ children }: { children: React.ReactNode }) => (
    <ProgramsPageDataProvider nonprofitId="np-1" {...props}>
      {children}
    </ProgramsPageDataProvider>
  );
  return renderHook(() => useProgramsPageData(), { wrapper });
}

describe('ProgramsPageDataProvider', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(useProgramsData).mockReturnValue(programsDataOf());
    vi.mocked(useBeneficiaries).mockReturnValue(beneOf());
    vi.mocked(useProgramFinancials).mockReturnValue({
      financials: { p1: ENTRY, p2: ENTRY },
      loading: false,
    });
    vi.mocked(useOrgFieldProposals).mockReturnValue({
      proposals: REPORTS,
      loading: false,
      error: null,
    });
  });

  it('calls each hook the Programs tab calls, once, and hands every card the one read', () => {
    const onRefresh = vi.fn();
    const { result } = renderPage({ programActivitySignal: 2, onRefresh });
    const page = result.current;

    expect(useProgramsData).toHaveBeenLastCalledWith(
      expect.objectContaining({
        nonprofit: { id: 'np-1' },
        showPremiumModuleExplainer: false,
        programActivitySignal: 2,
        onRefresh,
        editingProgram: null,
      }),
    );
    expect(useBeneficiaries).toHaveBeenLastCalledWith(page.programs, 'np-1', false);
    expect(useProgramFinancials).toHaveBeenLastCalledWith('np-1', page.programs, CAMPAIGNS);
    expect(useOrgFieldProposals).toHaveBeenLastCalledWith('np-1');
    expect(page.programs).toEqual([PANTRY, MENTORS]);
    expect(page).toMatchObject({
      nonprofitId: 'np-1',
      campaigns: CAMPAIGNS,
      roster: ROSTER,
      peopleServed: { active_people: 57, enrollments: 63, service_events: 140 },
      activeEnrollment: null,
      fieldReports: { proposals: REPORTS, count: 2, photographedCount: 1 },
      financials: { p1: ENTRY, p2: ENTRY },
    });
    expect([...page.mappedProgramIds]).toEqual(['p1']);
    expect(page.reads).toEqual({
      programs: { state: 'ready', error: null },
      fieldReports: { state: 'ready', error: null },
      financials: { state: 'ready', error: null },
    });
  });

  it('keeps each failure apart, and the money read waits on and fails with programs', () => {
    vi.mocked(useProgramsData).mockReturnValue(programsDataOf({ error: 'Programs down' }));
    vi.mocked(useOrgFieldProposals).mockReturnValue({
      proposals: [],
      loading: false,
      error: 'Field reports could not be loaded.',
    });
    const failed = renderPage().result.current.reads;
    expect(failed.programs).toEqual({ state: 'failed', error: 'Programs down' });
    expect(failed.financials).toEqual({ state: 'failed', error: 'Programs down' });
    expect(failed.fieldReports.state).toBe('failed');

    vi.mocked(useProgramsData).mockReturnValue(programsDataOf());
    vi.mocked(useProgramFinancials).mockReturnValue({ financials: { p1: ENTRY }, loading: false });
    expect(renderPage().result.current.reads.financials.state).toBe('loading');
  });

  it('never costs the demo programs or reads field reports when Programs is locked', () => {
    const { result } = renderPage({ locked: true });
    expect(useProgramsData).toHaveBeenLastCalledWith(
      expect.objectContaining({ showPremiumModuleExplainer: true }),
    );
    expect(useBeneficiaries).toHaveBeenLastCalledWith(result.current.programs, 'np-1', true);
    expect(useProgramFinancials).toHaveBeenLastCalledWith('np-1', [], CAMPAIGNS);
    expect(useOrgFieldProposals).toHaveBeenLastCalledWith(undefined);
  });

  it('opens the Enrolled body on the first program, as the Programs tab does', () => {
    renderPage();
    expect(setSelectedProgramId).toHaveBeenCalledWith('p1');

    setSelectedProgramId.mockClear();
    vi.mocked(useBeneficiaries).mockReturnValue(beneOf('p2'));
    renderPage();
    expect(setSelectedProgramId).not.toHaveBeenCalled();
  });

  it('gives the page sheet to the save handler and the tab bodies their writes', () => {
    const sheet = {
      editingProgram: { id: 'p2' },
      setWizardOpen: vi.fn(),
      setEditingProgram: vi.fn(),
      setSeedProgram: vi.fn(),
    };
    const data = programsDataOf();
    vi.mocked(useProgramsData).mockReturnValue(data);
    const { result } = renderPage({ sheet });

    expect(useProgramsData).toHaveBeenLastCalledWith(expect.objectContaining(sheet));
    expect(result.current.bodies).toEqual({
      bene: beneOf(),
      onSave: data.handleSave,
      onDelete: data.handleDelete,
      onArchive: data.handleArchive,
    });
    result.current.retry();
    expect(data.reloadPrograms).toHaveBeenCalledTimes(1);
  });
});

describe('ProgramsPageDataValue', () => {
  it('hands cards a value built elsewhere, and the hook refuses to run without one', () => {
    const fixture = programsPageFixture();
    const wrapper = ({ children }: { children: React.ReactNode }) => (
      <ProgramsPageDataValue value={fixture}>{children}</ProgramsPageDataValue>
    );
    expect(renderHook(() => useProgramsPageData(), { wrapper }).result.current).toBe(fixture);
    // React reports the throw to the window before rethrowing it; handled, jsdom stays quiet.
    const handled = (event: ErrorEvent) => event.preventDefault();
    const quiet = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    window.addEventListener('error', handled);
    expect(() => renderHook(() => useProgramsPageData())).toThrow(/ProgramsPageDataProvider/);
    window.removeEventListener('error', handled);
    quiet.mockRestore();
  });
});
