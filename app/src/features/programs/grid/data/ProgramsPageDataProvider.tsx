/**
 * One read for every card on the Programs card page. The provider calls today's hooks once
 * (programs and campaigns, the team, the map, beneficiaries, field reports and money per
 * program), as the Programs tab calls them, and cards read the result through
 * `useProgramsPageData`. Pop-ups that reuse today's tab bodies read `bodies` from the same
 * value, so nothing is read twice. The provider itself writes nothing.
 */
import { useEffect, useMemo, type ReactNode } from 'react';
import { useBeneficiaries, type ProgramInfo } from '../../hooks/useBeneficiaries';
import { useOrgFieldProposals } from '../../programs-view/useOrgFieldProposals';
import { useProgramFinancials } from '../../programs-view/useProgramFinancials';
import { useProgramsData } from '../../programs-view/useProgramsData';
import { ProgramsPageDataValue } from './programsPageContext';
import {
  cardPrograms,
  fieldReportsOf,
  financialsRead,
  readOf,
  type ProgramsPageData,
  type ProgramsPageProgram,
  type ProgramsTabDoors,
} from './programsPageData';

export { ProgramsPageDataValue, useProgramsPageData } from './programsPageContext';

type ProgramsDataParams = Parameters<typeof useProgramsData>[0];

/**
 * The program sheet's state. Today's save handler reads it to choose create or update and
 * closes the sheet after a save, so the page that owns the sheet hands it over here.
 */
export type ProgramSheetBinding = Pick<
  ProgramsDataParams,
  'editingProgram' | 'setWizardOpen' | 'setEditingProgram' | 'setSeedProgram'
>;

const NO_SHEET: ProgramSheetBinding = {
  editingProgram: null,
  setWizardOpen: () => undefined,
  setEditingProgram: () => undefined,
  setSeedProgram: () => undefined,
};
const NO_PROGRAMS: ProgramsPageProgram[] = [];

interface ProviderProps {
  /** The open organization. */
  nonprofitId: string;
  /** Programs is locked for this organization: today's hooks show demo programs, read little. */
  locked?: boolean;
  /** Phil's activity count for Programs. A rise reads programs, the team and the map again. */
  programActivitySignal?: number;
  /** Refreshes the workspace after a save, as the Programs tab does. */
  onRefresh?: ProgramsDataParams['onRefresh'];
  /** The page's program sheet. Left out, a save always creates and closes nothing. */
  sheet?: ProgramSheetBinding;
  /** The page's doors into that sheet, for pop-ups that create or edit. Left out, they are not offered. */
  doors?: ProgramsTabDoors;
  children: ReactNode;
}

export function ProgramsPageDataProvider({
  nonprofitId,
  locked = false,
  programActivitySignal = 0,
  onRefresh,
  sheet = NO_SHEET,
  doors,
  children,
}: ProviderProps) {
  const data = useProgramsData({
    nonprofit: { id: nonprofitId },
    showPremiumModuleExplainer: locked,
    onRefresh,
    programActivitySignal,
    ...sheet,
  });
  // Kept to the hook's own state, so the money read below does not rerun on every render.
  const programs = useMemo(() => cardPrograms(data.programs), [data.programs]);
  const bene = useBeneficiaries(programs as unknown as ProgramInfo[], nonprofitId, locked);
  const { selectedProgramId, setSelectedProgramId } = bene;
  // As on the Programs tab: the Enrolled body opens on the first program.
  useEffect(() => {
    if (!selectedProgramId && programs.length > 0) setSelectedProgramId(programs[0].id);
  }, [programs, selectedProgramId, setSelectedProgramId]);
  // Locked, the demo programs are never costed against the organization's real money.
  const fed = locked ? NO_PROGRAMS : programs;
  const money = useProgramFinancials(nonprofitId, fed, data.campaigns);
  const reports = useOrgFieldProposals(locked ? undefined : nonprofitId);

  const programsRead = readOf(data.loading, data.error);
  const value: ProgramsPageData = {
    nonprofitId,
    programs,
    campaigns: data.campaigns,
    roster: data.roster,
    mappedProgramIds: data.mappedProgramIds,
    peopleServed: bene.peopleServed,
    activeEnrollment: null,
    fieldReports: fieldReportsOf(reports.proposals),
    financials: money.financials,
    reads: {
      programs: programsRead,
      fieldReports: readOf(reports.loading, reports.error),
      financials: financialsRead(programsRead, fed, money.financials, money.loading),
    },
    bodies: {
      bene,
      onSave: data.handleSave,
      onDelete: data.handleDelete,
      onArchive: data.handleArchive,
      doors,
    },
    retry: () => {
      void data.reloadPrograms();
    },
  };
  return <ProgramsPageDataValue value={value}>{children}</ProgramsPageDataValue>;
}
