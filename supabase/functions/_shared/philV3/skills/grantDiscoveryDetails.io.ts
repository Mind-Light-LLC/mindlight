/**
 * The "fine print" facts of a grant opportunity (Edge / Deno runtime).
 *
 * The ladder ranks on a small set of decision facts (`CandidateFacts`). A director
 * deciding whether to spend a month on an application also needs the details that
 * decide HOW: who to call, how many awards are made, the project period, the
 * letter of inquiry deadline versus the full proposal deadline, cost share beyond
 * a cash match, the portal and its registration (SAM.gov, UEI), the indirect cost
 * cap, and the federal assistance listing or opportunity number.
 *
 * None of these affect ranking, so they live beside the ranking facts rather than
 * inside the scorer. Every field is read ONLY when the funder's page stated it, and
 * stays null or empty otherwise. A guessed program officer or a guessed indirect
 * cap is worse than silence: it sends a director to the wrong person or budgets a
 * rate the funder will not pay.
 *
 * Pure module: no Deno, no DB, no fetch. No `any`. No em dashes.
 */

const TEXT_MAX = 160;
const LIST_MAX = 4;

export interface GrantDetailFacts {
  /** Program officer or contact, as stated (name, email, or phone). */
  programContact: string | null;
  /** Number of awards the funder expects to make per cycle. */
  awardsCount: number | null;
  /** Project or grant period, as stated (e.g. "24 months", "July 2027 to June 2029"). */
  projectPeriod: string | null;
  /** Letter of inquiry or concept paper deadline, as stated. */
  loiDeadline: string | null;
  /** Full proposal deadline, as stated, when the page separates it from the LOI. */
  fullProposalDeadline: string | null;
  /** Cost share or in-kind requirement beyond a plain cash match percentage. */
  costShare: string | null;
  /** Where the application is submitted (a portal name or its address). */
  applicationPortal: string | null;
  /** Registrations the funder requires before applying (e.g. "SAM.gov", "UEI"). */
  registrationNeeds: string[];
  /** Indirect cost cap as a percentage (10 means 10%). */
  indirectCostCap: number | null;
  /** Assistance Listing (CFDA) or funding opportunity number. */
  opportunityNumber: string | null;
}

export const EMPTY_DETAILS: GrantDetailFacts = {
  programContact: null,
  awardsCount: null,
  projectPeriod: null,
  loiDeadline: null,
  fullProposalDeadline: null,
  costShare: null,
  applicationPortal: null,
  registrationNeeds: [],
  indirectCostCap: null,
  opportunityNumber: null,
};

function firstDefined(source: Record<string, unknown>, keys: readonly string[]): unknown {
  for (const key of keys) {
    const value = source[key];
    if (value !== undefined && value !== null && value !== '') return value;
  }
  return undefined;
}

/** Words a model writes when it means "the page did not say". Never a value. */
const NOT_STATED = /^(unknown|not stated|n\/a|na|none stated|not specified|unspecified|tbd)$/i;

function readText(value: unknown): string | null {
  if (typeof value === 'number' && Number.isFinite(value)) return String(value);
  if (typeof value !== 'string') return null;
  const trimmed = value.trim().replace(/\s+/g, ' ');
  if (trimmed.length < 2 || NOT_STATED.test(trimmed)) return null;
  return trimmed.length <= TEXT_MAX ? trimmed : `${trimmed.slice(0, TEXT_MAX - 1)}…`;
}

function readCount(value: unknown): number | null {
  const raw =
    typeof value === 'number'
      ? value
      : typeof value === 'string'
        ? Number.parseInt(value, 10)
        : NaN;
  return Number.isInteger(raw) && raw > 0 && raw < 10_000 ? raw : null;
}

function readPercent(value: unknown): number | null {
  if (typeof value === 'number')
    return Number.isFinite(value) && value >= 0 && value <= 100 ? value : null;
  if (typeof value !== 'string') return null;
  const match = /(\d+(?:\.\d+)?)\s*(?:%|percent)/i.exec(value);
  if (!match) return null;
  const percent = Number(match[1]);
  return percent >= 0 && percent <= 100 ? percent : null;
}

function readList(value: unknown): string[] {
  const raw: string[] = Array.isArray(value)
    ? value.filter((entry): entry is string => typeof entry === 'string')
    : typeof value === 'string'
      ? value.split(/[,;]|\band\b/)
      : [];
  const out: string[] = [];
  for (const entry of raw) {
    const text = readText(entry);
    if (text && !out.some((seen) => seen.toLowerCase() === text.toLowerCase())) out.push(text);
    if (out.length >= LIST_MAX) break;
  }
  return out;
}

/** Read one entry's fine print. Absent fields stay null or empty. */
export function detailsFromEntry(entry: Record<string, unknown>): GrantDetailFacts {
  return {
    programContact: readText(
      firstDefined(entry, ['programContact', 'programOfficer', 'contact', 'contactEmail']),
    ),
    awardsCount: readCount(
      firstDefined(entry, ['awardsCount', 'numberOfAwards', 'expectedAwards', 'awardCount']),
    ),
    projectPeriod: readText(
      firstDefined(entry, ['projectPeriod', 'grantPeriod', 'periodOfPerformance', 'duration']),
    ),
    loiDeadline: readText(firstDefined(entry, ['loiDeadline', 'letterOfInquiryDeadline'])),
    fullProposalDeadline: readText(
      firstDefined(entry, ['fullProposalDeadline', 'proposalDeadline', 'fullDeadline']),
    ),
    costShare: readText(firstDefined(entry, ['costShare', 'costSharing', 'inKindRequirement'])),
    applicationPortal: readText(
      firstDefined(entry, ['applicationPortal', 'portal', 'submissionPortal']),
    ),
    registrationNeeds: readList(
      firstDefined(entry, ['registrationNeeds', 'registrations', 'requiredRegistrations']),
    ),
    indirectCostCap: readPercent(
      firstDefined(entry, ['indirectCostCap', 'indirectCap', 'indirectRate', 'overheadCap']),
    ),
    opportunityNumber: readText(
      firstDefined(entry, ['opportunityNumber', 'cfdaNumber', 'assistanceListing', 'cfda']),
    ),
  };
}

/**
 * Fine print lines for the MODEL-facing tool text, one per stated fact. Absent
 * facts produce no line at all, so a reply written from this text cannot repeat
 * a detail the page did not give.
 */
export function detailLines(details: GrantDetailFacts | undefined): string[] {
  if (!details) return [];
  const lines: string[] = [];
  if (details.awardsCount !== null) lines.push(`Awards per cycle: ${details.awardsCount}`);
  if (details.projectPeriod) lines.push(`Project period: ${details.projectPeriod}`);
  if (details.loiDeadline) lines.push(`Letter of inquiry deadline: ${details.loiDeadline}`);
  if (details.fullProposalDeadline) {
    lines.push(`Full proposal deadline: ${details.fullProposalDeadline}`);
  }
  if (details.costShare) lines.push(`Cost share: ${details.costShare}`);
  if (details.indirectCostCap !== null) {
    lines.push(`Indirect cost cap: ${details.indirectCostCap}%`);
  }
  if (details.applicationPortal) lines.push(`Apply through: ${details.applicationPortal}`);
  if (details.registrationNeeds.length > 0) {
    lines.push(`Registration needed: ${details.registrationNeeds.join(', ')}`);
  }
  if (details.programContact) lines.push(`Program contact: ${details.programContact}`);
  if (details.opportunityNumber) lines.push(`Opportunity number: ${details.opportunityNumber}`);
  return lines;
}
