import { api } from '../client';
export { onboardingRecoveryApi } from './onboardingRecovery';

export type OnboardingOrchestratePayload = {
  fullName: string;
  nonprofitName: string;
  positionTitle: string;
};

export type VerifyEinAffiliationPayload = {
  workEmail: string;
  ein: string;
  organizationName: string;
};

export type VerifyEinAffiliationResult =
  | {
      ok: true;
      existsInDb: boolean;
      nonprofitId: string | null;
      organizationName?: string;
      websiteUrl?: string | null;
      emailMatchStatus: string;
      draft?: {
        name: string;
        ein: string;
        website_url: string;
        city: string | null;
        state: string | null;
        description: string | null;
        logo_url: string | null;
      };
    }
  | {
      ok: false;
      code: string;
      message: string;
    };

export type NonprofitEnrichment = {
  ein: string | null;
  name: string;
  website_url: string | null;
  logo_url: string | null;
  city: string | null;
  state: string | null;
  nonprofit_id: string | null;
  existsInDb: boolean;
  source: string | null;
  aiResearch: unknown;
  description: string | null;
};

export type OnboardingOrchestrateResult = {
  portfolio: {
    jobTitle: string;
    department: string;
    adminIntent: boolean;
    teamRoleKey: string;
    portfolioSummary: string;
    nonprofitName: string;
    fullName: string;
    positionTitle: string;
  };
  nonprofitEnrichment: NonprofitEnrichment | null;
  orchestration: {
    aiEnriched: boolean;
    model: string;
  };
};

export const onboardingApi = {
  orchestratePortfolioSignup: async (payload: OnboardingOrchestratePayload) => {
    const result = await api.invoke('onboarding-orchestrate', {
      action: 'orchestrate',
      ...payload,
    });
    return result as { data: OnboardingOrchestrateResult | null; error: unknown };
  },
  verifyEinAffiliation: async (payload: VerifyEinAffiliationPayload) => {
    const result = await api.invoke('onboarding-orchestrate', {
      action: 'verify-ein-affiliation',
      ...payload,
    });
    return result as { data: VerifyEinAffiliationResult | null; error: unknown };
  },
  /**
   * First-stage discovery over the org's public website: a staff roster + brand
   * color for the Confirm step. Best-effort; returns empty people on any miss.
   *
   * When `nonprofitId` is supplied (an org already in our DB), the server merges
   * the authoritative Form 990 Part VII officers ahead of the website roster,
   * tagged `source: 'irs_990'`.
   */
  discoverOrg: async (payload: {
    orgName: string;
    websiteUrl: string | null;
    nonprofitId?: string | null;
  }) => {
    const result = await api.invoke('onboarding-orchestrate', {
      action: 'discover-org',
      ...payload,
    });
    return result as { data: OrgDiscoveryResult | null; error: unknown };
  },
  /**
   * Find an org's own website when none is on file (every IRS registry pick
   * arrives with a null website, since the BMF has no website column).
   *
   * A `verified` result was fetched and its page names the org; those are
   * persisted to the workspace row when `nonprofitId` is supplied and the row
   * is blank. An unverified result is a suggestion only and is never written.
   */
  resolveWebsite: async (payload: {
    orgName: string;
    city?: string | null;
    state?: string | null;
    ein?: string | null;
    nonprofitId?: string | null;
  }) => {
    const result = await api.invoke('onboarding-orchestrate', {
      action: 'resolve-website',
      ...payload,
    });
    return result as { data: ResolvedOrgWebsite | null; error: unknown };
  },
  /**
   * The day-one brief: what the public record says about this organization,
   * with a source on every field (registry, Form 990, website, on file, none).
   * One composer serves the web wizard and Phil over iMessage, so both show the
   * same facts and the same gaps. Needs an EIN or a website; `nonprofitId` lets
   * the server merge what the workspace already holds when the caller belongs
   * to it. Unknown is reported as a gap, never as a zero.
   */
  dayOneBrief: async (payload: {
    ein?: string | null;
    websiteUrl?: string | null;
    nonprofitId?: string | null;
  }) => {
    const result = await api.invoke('onboarding-orchestrate', {
      action: 'day-one-brief',
      ...payload,
    });
    return result as { data: DayOneBrief | null; error: unknown };
  },
};

export interface ResolvedOrgWebsite {
  websiteUrl: string | null;
  /** True only when the page was fetched and its content names the org. */
  verified: boolean;
  confidence: number;
  reason:
    | 'verified'
    | 'unverified_candidate'
    | 'no_candidate'
    | 'all_candidates_rejected'
    | 'search_unavailable';
  /** True when the resolved site was written to the workspace row. */
  persisted: boolean;
}

export interface DiscoveredPerson {
  name: string;
  title: string;
  /**
   * Provenance of the roster entry. Absent on legacy website-only rows;
   * 'irs_990' for authoritative Form 990 Part VII officers, 'website' for
   * best-effort site discovery.
   */
  source?: 'irs_990' | 'website';
}
export type OrgDiscoveryResult = {
  people: DiscoveredPerson[];
  brandColor: string | null;
};

/**
 * Day-one brief types, mirrored from
 * `supabase/functions/_shared/onboardingDayOne/dayOneBrief.ts` (the runtimes
 * cannot import each other). A change on one side is a change on both.
 */
export type BriefSource = 'registry' | 'form_990' | 'website' | 'on_file' | 'none';

export interface Sourced<T> {
  value: T;
  source: BriefSource;
  /** Where exactly: "Form 990 FY2024, Part I" or a page URL. */
  detail: string | null;
}

export interface DayOneProgram {
  name: string;
  description: string;
  source: BriefSource;
}

export interface DayOneFinances {
  fiscalYear: number;
  /** YYYYMM of the period end when the registry gives it. */
  periodEnd: string | null;
  totalRevenue: number | null;
  totalExpenses: number | null;
  netAssets: number | null;
  /** Share of expenses that went to programs, 0 to 100, only when on file. */
  programExpensePercent: number | null;
  filingPdfUrl: string | null;
  /** Whole months between the period end and now, so the UI can say "16 months old". */
  ageMonths: number | null;
}

export interface DayOneOfficer {
  name: string;
  title: string;
}

export interface DayOneBrief {
  identity: {
    ein: Sourced<string | null>;
    name: Sourced<string | null>;
    location: Sourced<string | null>;
    is501c3: Sourced<boolean | null>;
    nteeCode: Sourced<string | null>;
    mission: Sourced<string | null>;
    websiteUrl: Sourced<string | null>;
  };
  programs: DayOneProgram[];
  finances: Sourced<DayOneFinances | null>;
  officer: Sourced<DayOneOfficer | null>;
  contactEmail: Sourced<string | null>;
  /** The gaps, in the words the UI shows: what the record does not have. */
  gaps: string[];
}
