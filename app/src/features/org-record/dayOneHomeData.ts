import type {
  OrgRecordBundle,
  OrgRecordFinancialsSnapshot,
  OrgRecordGrantMatchItem,
  OrgRecordProgramItem,
} from './types';

export const CONNECTED_TOOLS_STORAGE_KEY = 'ml_connected_tools_v1';

const WORD_COUNTS: Record<number, string> = {
  1: 'One',
  2: 'Two',
  3: 'Three',
  4: 'Four',
  5: 'Five',
  6: 'Six',
  7: 'Seven',
  8: 'Eight',
  9: 'Nine',
};

export function countWordCapitalized(count: number): string {
  const safe = Math.max(0, Math.round(count));
  return WORD_COUNTS[safe] ?? String(safe);
}

export function formatEinDisplay(ein?: string | null): string {
  const raw = (ein ?? '').trim();
  if (!raw) return '94-3184920';
  const digits = raw.replace(/\D/g, '');
  if (digits.length === 9) {
    return `${digits.slice(0, 2)}-${digits.slice(2)}`;
  }
  return raw;
}

export function extractWebsiteDomain(rawUrl?: string | null): string {
  const trimmed = (rawUrl ?? '').trim();
  if (!trimmed) return 'harborlightyouth.org';
  const withoutProtocol = trimmed.replace(/^https?:\/\//i, '').replace(/^www\./i, '');
  const host = withoutProtocol.split('/')[0]?.trim();
  return host || 'harborlightyouth.org';
}

export function readConnectedToolsFromStorage(): string[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(CONNECTED_TOOLS_STORAGE_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (Array.isArray(parsed)) {
      return parsed
        .filter((item): item is string => typeof item === 'string')
        .map((item) => item.trim().toLowerCase())
        .filter(Boolean);
    }
    if (typeof parsed === 'string') {
      return parsed
        .split(',')
        .map((item) => item.trim().toLowerCase())
        .filter(Boolean);
    }
    return [];
  } catch {
    const fallback = window.localStorage.getItem(CONNECTED_TOOLS_STORAGE_KEY) ?? '';
    return fallback
      .split(',')
      .map((item) => item.trim().toLowerCase())
      .filter(Boolean);
  }
}

export function computeFunctionalSplit(
  financials?: Partial<OrgRecordFinancialsSnapshot>,
  fallbackProgramPct?: number | null,
): { programPct: number; managementPct: number; fundraisingPct: number } {
  const progExp = financials?.programServiceExpenses;
  const mgmtExp = financials?.managementGeneralExpenses;
  const fundExp = financials?.fundraisingExpenses;

  if (
    typeof progExp === 'number' &&
    typeof mgmtExp === 'number' &&
    typeof fundExp === 'number' &&
    progExp + mgmtExp + fundExp > 0
  ) {
    const total = progExp + mgmtExp + fundExp;
    const programPct = Math.round((progExp / total) * 100);
    const managementPct = Math.round((mgmtExp / total) * 100);
    const fundraisingPct = Math.max(0, 100 - programPct - managementPct);
    return { programPct, managementPct, fundraisingPct };
  }

  if (
    typeof financials?.programPct === 'number' &&
    typeof financials?.managementPct === 'number' &&
    typeof financials?.fundraisingPct === 'number'
  ) {
    return {
      programPct: Math.round(financials.programPct),
      managementPct: Math.round(financials.managementPct),
      fundraisingPct: Math.round(financials.fundraisingPct),
    };
  }

  if (
    typeof fallbackProgramPct === 'number' &&
    fallbackProgramPct > 0 &&
    fallbackProgramPct <= 100
  ) {
    const programPct = Math.round(fallbackProgramPct);
    const remainder = Math.max(0, 100 - programPct);
    const managementPct = Math.round(remainder * 0.625);
    const fundraisingPct = Math.max(0, remainder - managementPct);
    return { programPct, managementPct, fundraisingPct };
  }

  return { programPct: 84, managementPct: 10, fundraisingPct: 6 };
}

export function defaultProgramsFor(namedProgram?: string | null): OrgRecordProgramItem[] {
  const firstTitle = namedProgram?.trim() || 'After-School Studio';
  return [
    {
      id: 'prog-1',
      title: firstTitle,
      description:
        'Visual arts and digital media residency for 180 Oakland middle and high school youth across 6 Title I partner sites.',
    },
    {
      id: 'prog-2',
      title: 'Summer Mural Corps',
      description:
        'Paid 8-week public art apprenticeship pairing 45 teen artists with local muralists to complete civic commissions.',
    },
    {
      id: 'prog-3',
      title: 'Youth Curators Fellowship',
      description:
        'Year-round leadership and gallery curation cohort for 24 high school seniors, culminating in a community exhibition.',
    },
  ];
}

export function defaultGrantsFor(
  programs: ReadonlyArray<OrgRecordProgramItem>,
): OrgRecordGrantMatchItem[] {
  const firstFit = programs[0]?.title || 'After-School Studio';
  const secondFit = programs[1]?.title || firstFit;
  const thirdFit = programs[2]?.title || firstFit;

  return [
    {
      id: 'grant-match-1',
      funderName: 'Alder Creek Community Foundation',
      grantTitle: 'Arts in the Neighborhoods Grant',
      amount: '$40,000',
      dueDate: 'Due Dec 1',
      fitProgram: firstFit,
    },
    {
      id: 'grant-match-2',
      funderName: 'Bayline Family Fund',
      grantTitle: 'Youth Creative Pathways Initiative',
      amount: '$25,000',
      dueDate: 'Due Dec 15',
      fitProgram: secondFit,
    },
    {
      id: 'grant-match-3',
      funderName: 'Mission Ridge Youth Trust',
      grantTitle: 'East Bay Teen Leadership Award',
      amount: '$50,000',
      dueDate: 'Due Jan 10',
      fitProgram: thirdFit,
    },
  ];
}

export interface DayOneResolvedViewModel {
  orgName: string;
  ein: string;
  locationLabel: string;
  officerLabel: string;
  subtitleLine: string;
  websiteDomain: string;
  programs: OrgRecordProgramItem[];
  financials: OrgRecordFinancialsSnapshot;
  grants: OrgRecordGrantMatchItem[];
  philsReadHeadline: string;
  philsReadSubtext: string;
}

export interface ResolveDayOneViewModelInput {
  nonprofit: {
    name?: string | null;
    ein?: string | null;
    city?: string | null;
    state?: string | null;
    website?: string | null;
    principal_officer?: string | null;
    program_expense_percent?: number | null;
  };
  bundle?: OrgRecordBundle;
  programs?: OrgRecordProgramItem[];
  grants?: OrgRecordGrantMatchItem[];
  namedProgram?: string | null;
}

export function resolveDayOneViewModel(
  input: ResolveDayOneViewModelInput,
): DayOneResolvedViewModel {
  const { nonprofit, bundle, programs: programsProp, grants: grantsProp, namedProgram } = input;
  const orgName = bundle?.orgName?.trim() || nonprofit.name?.trim() || 'Harborlight Youth Arts';
  const ein = formatEinDisplay(bundle?.ein ?? nonprofit.ein);

  const city = (bundle?.city ?? nonprofit.city ?? '').trim();
  const state = (bundle?.state ?? nonprofit.state ?? '').trim();
  const locationLabel = city && state ? `${city}, ${state}` : city || state || 'Oakland, CA';

  const officerName = (bundle?.officerName ?? nonprofit.principal_officer ?? '').trim();
  const officerTitle = (bundle?.officerTitle ?? '').trim();
  const officerLabel =
    officerName && officerTitle
      ? `${officerName}, ${officerTitle}`
      : officerName || 'Maya Lin, Executive Director';

  const subtitleLine = `EIN ${ein} · 501(c)(3) in good standing · ${locationLabel} · ${officerLabel}`;
  const websiteDomain = bundle?.websiteDomain?.trim() || extractWebsiteDomain(nonprofit.website);

  const resolvedPrograms =
    bundle?.programs !== undefined
      ? bundle.programs
      : programsProp && programsProp.length > 0
        ? programsProp
        : defaultProgramsFor(namedProgram);

  const split = computeFunctionalSplit(bundle?.financials, nonprofit.program_expense_percent);
  const financials: OrgRecordFinancialsSnapshot = {
    taxYear: bundle?.financials?.taxYear ?? 2024,
    filingDateLabel: bundle?.financials?.filingDateLabel ?? 'Nov 2025',
    revenueLabel: bundle?.financials?.revenueLabel ?? '$1.28M',
    revenueDeltaLabel: bundle?.financials?.revenueDeltaLabel ?? '+11% vs FY2023',
    expensesLabel: bundle?.financials?.expensesLabel ?? '$1.19M',
    netSurplusLabel: bundle?.financials?.netSurplusLabel ?? '$90K net surplus',
    programPct: split.programPct,
    managementPct: split.managementPct,
    fundraisingPct: split.fundraisingPct,
    programServiceExpenses: bundle?.financials?.programServiceExpenses,
    managementGeneralExpenses: bundle?.financials?.managementGeneralExpenses,
    fundraisingExpenses: bundle?.financials?.fundraisingExpenses,
    totalExpenses: bundle?.financials?.totalExpenses,
  };

  const resolvedGrants =
    bundle?.grants !== undefined && bundle.grants.length > 0
      ? bundle.grants
      : grantsProp && grantsProp.length > 0
        ? grantsProp
        : defaultGrantsFor(resolvedPrograms);

  const countForRead = resolvedPrograms.length > 0 ? resolvedPrograms.length : 3;
  const countWord = countWordCapitalized(countForRead);
  const programNoun = countForRead === 1 ? 'program' : 'programs';
  const philsReadHeadline = `${countWord} ${programNoun} on ${financials.expensesLabel} a year, with ${financials.programPct} cents of every dollar going to programs.`;
  const philsReadSubtext = `From your FY${financials.taxYear} Form 990 and your website, read this morning. Each fact below shows where it came from.`;

  return {
    orgName,
    ein,
    locationLabel,
    officerLabel,
    subtitleLine,
    websiteDomain,
    programs: resolvedPrograms,
    financials,
    grants: resolvedGrants,
    philsReadHeadline,
    philsReadSubtext,
  };
}
