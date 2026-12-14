/**
 * The day-one brief: what the public record says about a nonprofit, with a
 * source on every field, before it is asked to confirm anything (Edge / Deno).
 *
 * One composer serves both the web wizard (onboarding-orchestrate action
 * `day-one-brief`) and Phil over iMessage, so the two channels show the same
 * facts and the same gaps. Four sources, in this order of trust:
 *   registry   ProPublica's copy of the IRS record and Form 990 Part I totals
 *   website    the organization's own pages (mission, programs, contact email)
 *   on file    rows already in this workspace, when the org exists here
 *   none       stated as a gap, never a fabricated value (unknown is never zero)
 *
 * `composeDayOneBrief` is pure and tested without a network; `buildDayOneBrief`
 * does the reads. Facts here are about NONPROFITS, not about a model.
 * No `any`. No cross-runtime import. No em dashes.
 */

import type { SupabaseClient } from 'npm:@supabase/supabase-js@2.39.3';
import {
  formatEin9,
  lookupOrganizationByEin,
  type RegistryFiling,
  type RegistryOrganization,
} from './registryLookup.ts';
import { EMPTY_SITE_BRIEF, readSiteBrief, type GuardedFetch, type SiteBrief } from './siteBrief.ts';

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
  /** YYYYMM of the period end when ProPublica gives it. */
  periodEnd: string | null;
  totalRevenue: number | null;
  totalExpenses: number | null;
  /** Assets minus liabilities at year end, only when both are present. */
  netAssets: number | null;
  /** Share of expenses that went to programs, 0 to 100, only when on file. */
  programExpensePercent: number | null;
  filingPdfUrl: string | null;
  /** Whole months between the period end and `now`, so the UI can say "16 months old". */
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
    /** True only when the registry says subsection 3. */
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

/** What the workspace already holds for this org, when it exists here. */
export interface OnFileRecord {
  name: string | null;
  mission: string | null;
  websiteUrl: string | null;
  contactEmail: string | null;
  programExpensePercent: number | null;
  programs: Array<{ name: string; description: string | null }>;
  officers: DayOneOfficer[];
}

const none = <T>(value: T): Sourced<T> => ({ value, source: 'none', detail: null });
const from = <T>(value: T, source: BriefSource, detail: string | null): Sourced<T> => ({
  value,
  source,
  detail,
});

function monthsBetween(periodEnd: string | null, now: Date): number | null {
  if (!periodEnd || !/^\d{6}$/.test(periodEnd)) return null;
  const y = Number(periodEnd.slice(0, 4));
  const m = Number(periodEnd.slice(4, 6));
  if (m < 1 || m > 12) return null;
  const months = (now.getUTCFullYear() - y) * 12 + (now.getUTCMonth() + 1 - m);
  return months < 0 ? 0 : months;
}

/** Pure: the latest filing as the finances object, or null when there is none. */
export function financesFromFiling(
  filing: RegistryFiling | null | undefined,
  programExpensePercent: number | null,
  now: Date,
): DayOneFinances | null {
  if (!filing) return null;
  const netAssets =
    filing.totalAssetsEnd !== null && filing.totalLiabilitiesEnd !== null
      ? filing.totalAssetsEnd - filing.totalLiabilitiesEnd
      : null;
  return {
    fiscalYear: filing.taxYear,
    periodEnd: filing.taxPeriod,
    totalRevenue: filing.totalRevenue,
    totalExpenses: filing.totalExpenses,
    netAssets,
    programExpensePercent,
    filingPdfUrl: filing.pdfUrl,
    ageMonths: monthsBetween(filing.taxPeriod, now),
  };
}

const LEAD_TITLE_RE = /\b(executive\s+director|chief\s+executive|ceo|president|director)\b/i;

/** Pure: the person most likely to own the account, officers on file first. */
export function pickPrincipalOfficer(officers: DayOneOfficer[]): DayOneOfficer | null {
  if (officers.length === 0) return null;
  return officers.find((o) => LEAD_TITLE_RE.test(o.title)) ?? officers[0];
}

/** Pure: merge site programs with programs on file; on-file names win on a name clash. */
export function mergePrograms(
  onFile: OnFileRecord['programs'],
  site: SiteBrief['programs'],
): DayOneProgram[] {
  const out: DayOneProgram[] = [];
  const seen = new Set<string>();
  for (const p of onFile) {
    const key = p.name.trim().toLowerCase();
    if (!key || seen.has(key)) continue;
    seen.add(key);
    out.push({ name: p.name.trim(), description: p.description?.trim() ?? '', source: 'on_file' });
  }
  for (const p of site) {
    const key = p.name.trim().toLowerCase();
    if (!key || seen.has(key)) continue;
    seen.add(key);
    out.push({ name: p.name.trim(), description: p.description, source: 'website' });
  }
  return out;
}

/** Pure: compose the brief from whatever each source returned. */
export function composeDayOneBrief(input: {
  registry: RegistryOrganization | null;
  site: SiteBrief;
  onFile: OnFileRecord | null;
  websiteUrl: string | null;
  now?: Date;
}): DayOneBrief {
  const now = input.now ?? new Date();
  const reg = input.registry;
  const site = input.site;
  const onFile = input.onFile;
  const regDetail = reg ? 'IRS exempt organization record via ProPublica' : null;
  const sitePage = site.pagesRead[0] ?? null;

  const name = reg
    ? from<string | null>(reg.name, 'registry', regDetail)
    : onFile?.name
      ? from<string | null>(onFile.name, 'on_file', 'this workspace')
      : none<string | null>(null);
  const location =
    reg && (reg.city || reg.state)
      ? from<string | null>([reg.city, reg.state].filter(Boolean).join(', '), 'registry', regDetail)
      : none<string | null>(null);
  const mission = site.mission
    ? from<string | null>(site.mission, 'website', sitePage)
    : onFile?.mission
      ? from<string | null>(onFile.mission, 'on_file', 'this workspace')
      : none<string | null>(null);
  const websiteUrl = input.websiteUrl
    ? from<string | null>(input.websiteUrl, 'website', 'you entered this')
    : onFile?.websiteUrl
      ? from<string | null>(onFile.websiteUrl, 'on_file', 'this workspace')
      : none<string | null>(null);

  const latest = reg?.filings[0] ?? null;
  const finances = financesFromFiling(latest, onFile?.programExpensePercent ?? null, now);
  const financesSourced = finances
    ? from<DayOneFinances | null>(
        finances,
        'form_990',
        `Form 990 FY${finances.fiscalYear}, Part I, via ProPublica`,
      )
    : none<DayOneFinances | null>(null);

  const officer = pickPrincipalOfficer(onFile?.officers ?? []);
  const officerSourced = officer
    ? from<DayOneOfficer | null>(officer, 'form_990', 'Form 990 Part VII, on file')
    : none<DayOneOfficer | null>(null);

  const contactEmail = site.contactEmail
    ? from<string | null>(site.contactEmail, 'website', sitePage)
    : onFile?.contactEmail
      ? from<string | null>(onFile.contactEmail, 'on_file', 'this workspace')
      : none<string | null>(null);

  const programs = mergePrograms(onFile?.programs ?? [], site.programs);

  const gaps: string[] = [];
  if (!reg) gaps.push('No IRS record found for this EIN');
  if (!finances) gaps.push('No Form 990 on the public record');
  if (!mission.value) gaps.push('No mission statement found');
  if (programs.length === 0) gaps.push('No programs found on the website');
  if (!officer) gaps.push('No officer on file');
  if (!contactEmail.value) gaps.push('No contact email found');

  return {
    identity: {
      ein: reg ? from<string | null>(reg.ein, 'registry', regDetail) : none<string | null>(null),
      name,
      location,
      is501c3: reg
        ? from<boolean | null>(reg.subsection === 3, 'registry', regDetail)
        : none<boolean | null>(null),
      nteeCode: reg?.nteeCode
        ? from<string | null>(reg.nteeCode, 'registry', regDetail)
        : none<string | null>(null),
      mission,
      websiteUrl,
    },
    programs,
    finances: financesSourced,
    officer: officerSourced,
    contactEmail,
    gaps,
  };
}

type Row = Record<string, unknown>;
const s = (v: unknown): string | null => (typeof v === 'string' && v.trim() ? v.trim() : null);

/** Read what this workspace already holds for an EIN. Null when the org is not here. */
export async function readOnFileRecord(
  supabase: SupabaseClient,
  ein: string,
): Promise<OnFileRecord | null> {
  const { data: org } = await supabase
    .from('nonprofits')
    .select('id, name, mission_statement, website_url, contact_email, program_expense_percent')
    .eq('ein', ein)
    .limit(1)
    .maybeSingle();
  const row = (org ?? null) as Row | null;
  if (!row?.id) return null;
  const id = String(row.id);
  const [programsRes, officersRes] = await Promise.all([
    supabase
      .from('nonprofit_programs')
      .select('name, description')
      .eq('nonprofit_id', id)
      .limit(12),
    supabase
      .from('nonprofit_990_officers')
      .select('name, title')
      .eq('nonprofit_id', id)
      .order('compensation', { ascending: false, nullsFirst: false })
      .limit(12),
  ]);
  const programs = ((programsRes.data ?? []) as Row[])
    .map((p) => ({ name: s(p.name) ?? '', description: s(p.description) }))
    .filter((p) => p.name);
  const officers = ((officersRes.data ?? []) as Row[])
    .map((o) => ({ name: s(o.name) ?? '', title: s(o.title) ?? '' }))
    .filter((o) => o.name && o.title);
  const pct = row.program_expense_percent;
  return {
    name: s(row.name),
    mission: s(row.mission_statement),
    websiteUrl: s(row.website_url),
    contactEmail: s(row.contact_email),
    programExpensePercent: typeof pct === 'number' ? pct : null,
    programs,
    officers,
  };
}

/** The reads, then the pure compose. Every failure degrades to a gap. */
export async function buildDayOneBrief(input: {
  ein: string | null;
  websiteUrl: string | null;
  geminiKey: string;
  supabase?: SupabaseClient | null;
  fetchFn?: typeof fetch;
  fetchImpl?: GuardedFetch;
  callGemini?: (prompt: string) => Promise<string>;
  now?: Date;
}): Promise<DayOneBrief> {
  const ein = input.ein ? formatEin9(input.ein) : null;
  const registry = ein ? await lookupOrganizationByEin({ ein, fetchFn: input.fetchFn }) : null;
  let onFile: OnFileRecord | null = null;
  if (ein && input.supabase) {
    try {
      onFile = await readOnFileRecord(input.supabase, ein);
    } catch {
      onFile = null;
    }
  }
  const websiteUrl = input.websiteUrl ?? onFile?.websiteUrl ?? null;
  const orgName = registry?.name ?? onFile?.name ?? '';
  const site = websiteUrl
    ? await readSiteBrief({
        orgName,
        websiteUrl,
        geminiKey: input.geminiKey,
        fetchImpl: input.fetchImpl,
        callGemini: input.callGemini,
      })
    : EMPTY_SITE_BRIEF;
  return composeDayOneBrief({ registry, site, onFile, websiteUrl, now: input.now });
}
