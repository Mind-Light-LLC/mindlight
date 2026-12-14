/**
 * Grounded follow-up prompts and post-verify surface shaping for assist turns
 * (Edge / Deno runtime). Pure: NO I/O, NO provider, NO DB, NO `any`, no em dashes.
 *
 * Produces 2-3 concise, statically curated follow-up prompts (each <= 80 chars)
 * keyed to the turn's resolved pillar (`financials` / `donors` / `grants` /
 * `programs` / workspace fallback), excluding prompts that repeat the user's
 * question. Also guarantees structured `PhilClarifyQuestion[]` items for
 * creation-discovery turns so `PhilAskFirst` renders interactive triggered
 * options instead of a numbered prose questionnaire.
 */

import {
  analyzeCreationDiscovery,
  type CreationHistoryTurn,
  type CreationItemKind,
} from '../agent/creationDiscovery.io.ts';
import { routeTurnToPillar } from '../agent/pillarRouter.ts';
import type { PhilV3Citation } from '../citation.ts';
import type {
  PhilV3BlockAccent,
  PhilV3ClarifyQuestion,
  PhilV3RecordConsulted,
  PhilV3WorkspaceAction,
} from '../envelope.ts';
import { inferBlockAccent, stripPostTableTotalsMarkdown } from './assistBlocks.io.ts';
import { buildHybridWorkspaceActions } from './hybridWorkspaceActions.io.ts';

export const MAX_FOLLOW_UPS = 3;
export const MAX_FOLLOW_UP_CHARS = 80;

export interface AssistFollowUpsInput {
  accent?: PhilV3BlockAccent;
  question?: string;
  answerText?: string;
  citations?: readonly PhilV3Citation[];
  recordsConsulted?: readonly PhilV3RecordConsulted[] | null;
  hasStagedDraft?: boolean;
  hasClarifyQuestions?: boolean;
}

interface FollowUpCandidate {
  readonly prompt: string;
  readonly coveredBy?: readonly string[];
}

const fu = (prompt: string, coveredBy?: readonly string[]): FollowUpCandidate =>
  coveredBy ? { prompt, coveredBy } : { prompt };

// prettier-ignore
const PILLAR_FOLLOW_UPS: Readonly<Record<PhilV3BlockAccent, readonly FollowUpCandidate[]>> = {
  financials: [
    fu('Break down restricted vs. unrestricted fund balances', ['list_funds']),
    fu('Show recent transactions and monthly burn rate', ['list_recent_transactions', 'get_burn_summary']),
    fu('Compare actual spend against operating budgets', ['list_budgets']),
    fu('Summarize program costs across active funds', ['get_program_cost_snapshot']),
    fu('List uncoded expenses waiting for categorization', ['specialist.finance_coding_queue']),
    fu('Check grant drawdown against restricted allocations', ['list_grant_allocations']),
  ],
  donors: [
    fu('Show top donors and repeat giving trends', ['list_top_donors', 'get_giving_summary']),
    fu('List recent gifts that still need a thank-you', ['list_unthanked_gifts']),
    fu('Identify lapsed donors to re-engage', ['list_lapsed_donors']),
    fu('Review active fundraising campaigns', ['list_active_campaigns']),
    fu('Show recent donations from the past 30 days', ['list_recent_donations']),
    fu('Draft a stewardship thank-you note for a recent gift'),
  ],
  grants: [
    fu('List upcoming grant deadlines and open applications', ['list_grant_applications']),
    fu('Show awarded grants and remaining balances', ['list_awarded_grants']),
    fu('Check grant allocations and reporting obligations', ['list_grant_allocations']),
    fu('Search tracked grant opportunities for our mission', ['search_tracked_opportunities']),
    fu('Scan live grant opportunities matching our programs', ['find_grants_live']),
    fu('Draft a letter of inquiry for an active opportunity'),
  ],
  programs: [
    fu('Show active programs and latest outcome metrics', ['list_active_programs']),
    fu('Compare program costs against recorded funding', ['get_program_cost_snapshot']),
    fu('List upcoming events and volunteer coverage', ['list_recent_events', 'list_volunteers']),
    fu('Review open coordination tasks across programs', ['list_coordination_loops']),
    fu('Check awarded grants funding our active programs', ['list_awarded_grants']),
    fu('Set up a new program or service cohort'),
  ],
};

const WORKSPACE_FOLLOW_UPS: readonly FollowUpCandidate[] = [
  fu('Show current fund balances and monthly burn'),
  fu('List open grant applications and deadlines'),
  fu('Summarize recent giving and active programs'),
  fu('Check open approvals and items needing review'),
];

const STAGED_DRAFT_LEAD = 'Review the staged draft details before approving';
const STAGED_DRAFT_SOURCES = 'Show the source records backing this draft';

const STOP_WORDS = new Set([
  'a',
  'an',
  'and',
  'are',
  'across',
  'against',
  'all',
  'by',
  'can',
  'check',
  'compare',
  'current',
  'do',
  'down',
  'for',
  'from',
  'get',
  'give',
  'how',
  'i',
  'in',
  'is',
  'it',
  'list',
  'me',
  'my',
  'of',
  'on',
  'or',
  'our',
  'please',
  'review',
  'show',
  'summarize',
  'the',
  'to',
  'up',
  'vs',
  'versus',
  'what',
  'with',
  'you',
  'your',
]);

function significantTokens(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter((tok) => tok.length >= 3 && !STOP_WORDS.has(tok));
}

function isRepeatingUserQuestion(candidate: string, question?: string): boolean {
  if (!question || question.trim().length === 0) return false;
  const normCand = candidate
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, '');
  const normQ = question
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, '');
  if (!normQ) return false;
  if (normCand === normQ) return true;
  const candTokens = significantTokens(candidate);
  const qTokens = new Set(significantTokens(question));
  if (candTokens.length === 0 || qTokens.size === 0) return false;
  let shared = 0;
  for (const tok of candTokens) if (qTokens.has(tok)) shared += 1;
  const minLen = Math.min(candTokens.length, qTokens.size);
  return minLen >= 2 && shared / minLen >= 0.75;
}

function inferAccentFromQuestion(question?: string): PhilV3BlockAccent | undefined {
  if (!question || question.trim().length === 0) return undefined;
  const decision = routeTurnToPillar({ question });
  if (decision.source !== 'deterministic') return undefined;
  if (decision.primaryPillar === 'finance') return 'financials';
  if (decision.primaryPillar === 'grants') return 'grants';
  if (decision.primaryPillar === 'donors' || decision.primaryPillar === 'campaigns')
    return 'donors';
  if (decision.primaryPillar === 'programs' || decision.primaryPillar === 'events')
    return 'programs';
  return undefined;
}

function hasNumberedClarifyList(text?: string): boolean {
  return Boolean(text && /(?:^|\n)\s*1[.)]\s+[^\n]*\?(?:\s*\n\s*2[.)]\s+[^\n]*\?)?/m.test(text));
}

function consultedToolSet(recordsConsulted?: readonly PhilV3RecordConsulted[] | null): Set<string> {
  const names = new Set<string>();
  if (!recordsConsulted) return names;
  for (const entry of recordsConsulted) {
    if (entry.records <= 0) continue;
    const trimmed = entry.tool.trim().toLowerCase();
    if (trimmed.length > 0) names.add(trimmed);
  }
  return names;
}

function rankCandidates(
  candidates: readonly FollowUpCandidate[],
  consulted: ReadonlySet<string>,
  question?: string,
): string[] {
  const fresh: string[] = [];
  const alreadyCovered: string[] = [];
  for (const item of candidates) {
    if (isRepeatingUserQuestion(item.prompt, question)) continue;
    const covered = item.coveredBy?.some((tool) => consulted.has(tool)) ?? false;
    if (covered) alreadyCovered.push(item.prompt);
    else fresh.push(item.prompt);
  }
  return [...fresh, ...alreadyCovered];
}

function boundFollowUps(prompts: readonly string[]): readonly string[] {
  const out: string[] = [];
  const seen = new Set<string>();
  for (const raw of prompts) {
    const trimmed = raw.trim();
    if (trimmed.length === 0 || trimmed.length > MAX_FOLLOW_UP_CHARS) continue;
    const key = trimmed.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(trimmed);
    if (out.length >= MAX_FOLLOW_UPS) break;
  }
  return out;
}

export function buildAssistFollowUps(input: AssistFollowUpsInput): readonly string[] {
  if (input.hasClarifyQuestions || hasNumberedClarifyList(input.answerText)) return [];
  const accent =
    input.accent ??
    inferBlockAccent(input.citations, input.recordsConsulted) ??
    inferAccentFromQuestion(input.question);
  const consulted = consultedToolSet(input.recordsConsulted);
  const basePool = accent ? PILLAR_FOLLOW_UPS[accent] : WORKSPACE_FOLLOW_UPS;
  const ranked = rankCandidates(basePool, consulted, input.question);
  return input.hasStagedDraft
    ? boundFollowUps([STAGED_DRAFT_LEAD, STAGED_DRAFT_SOURCES, ...ranked])
    : boundFollowUps(ranked);
}

interface FacetQuestionSpec {
  readonly facetMatch: string;
  readonly item: PhilV3ClarifyQuestion;
}

const qSpec = (
  facetMatch: string,
  header: string,
  question: string,
  options: ReadonlyArray<readonly [string, string]>,
): FacetQuestionSpec => ({
  facetMatch,
  item: {
    header,
    question,
    options: options.map(([label, description]) => ({ label, description })),
  },
});

// prettier-ignore
const CREATION_CLARIFY_SPECS: Readonly<Record<CreationItemKind, readonly FacetQuestionSpec[]>> = {
  volunteer_opportunity: [
    qSpec('street address', 'Location & format', 'Where will volunteers report for this opportunity?', [['On-site at our main address', 'In-person shift at our primary facility'], ['Off-site community venue', 'Partner site, school, park, or pop-up location'], ['Virtual or remote role', 'Online or phone-based volunteer work']]),
    qSpec('hands-on volunteer duties', 'Duties & requirements', 'What hands-on duties and Good-to-know details apply?', [['Sorting, packing & distribution', 'Closed-toe shoes and light-to-moderate lifting (15 to 25 lbs)'], ['Greeting, check-in & hospitality', 'Welcoming visitors, registration, and table support'], ['General or youth-friendly help', 'Open to ages 16+ with no heavy lifting required']]),
    qSpec('shift hours', 'Shifts & publishing', 'How should shift hours and public publishing work?', [['Split morning & afternoon shifts', 'Break the day into 2 shifts and publish active on /volunteer'], ['Single full-day shift (publish live)', 'One continuous shift published active on /volunteer'], ['Save as internal draft first', 'Keep off the public /volunteer page until reviewed']]),
  ],
  program: [
    qSpec('program name', 'Service model', 'What kind of program are you setting up?', [['Direct service or clinic', 'Ongoing client services, intake, or household support'], ['Youth or mentorship cohort', 'Structured classes, tutoring, arts, or fellowships'], ['Community resource program', 'Food pantry, mutual aid, or neighborhood outreach']]),
    qSpec('who the program serves', 'Who it serves', 'Who is the primary population this program serves?', [['Youth and students', 'K-12 students, young adults, or apprentices'], ['Families and households', 'Local parents, caregivers, or low-income households'], ['Adults, seniors, or community', 'Residents across your service area']]),
    qSpec('operating cadence', 'Cadence', 'How often does the program run?', [['Year-round ongoing', 'Continuous weekly or daily delivery all year'], ['Seasonal or school-year cohort', 'Runs on a semester, summer, or multi-week cycle'], ['Monthly or session-based', 'Recurring workshops, clinics, or drop-in days']]),
    qSpec('how it is funded', 'Funding & portal', 'How is this program funded and shared?', [['General operating (internal draft)', 'Save internally first before publishing'], ['Restricted grant funded', 'Tied to a specific grant award and deliverables'], ['Publish to community portal', 'Make visible on the public directory right away']]),
  ],
  event: [
    qSpec('event name', 'Event format', 'What type of event are you planning?', [['Fundraising gala or dinner', 'Donor cultivation, tables, or benefit evening'], ['Community clinic or workshop', 'Program delivery, training, or open house'], ['Volunteer or neighborhood day', 'Hands-on service, drive, or public gathering']]),
    qSpec('who the event is for', 'Audience', 'Who are you inviting to this event?', [['Donors and sponsors', 'Major supporters, board guests, and partners'], ['Program participants and families', 'Enrolled households, youth, or clients'], ['General public and volunteers', 'Open community attendance and shift sign-ups']]),
    qSpec('admission model', 'Admission', 'How should registration and tickets work?', [['Free RSVP', 'No ticket cost; track headcount and check-in'], ['Paid tickets or tables', 'Fixed ticket tiers or corporate sponsorships'], ['Suggested donation', 'Optional contribution at registration']]),
  ],
  grant_submission: [
    qSpec('target foundation', 'Funder type', 'Which kind of grant opportunity is this for?', [['Private or community foundation', 'Foundation LOI or invited proposal'], ['City, county, or state agency', 'Public contract or California state grant'], ['Federal or corporate grant', 'Federal NOFO or corporate philanthropy award']]),
    qSpec('which specific program', 'Funding scope', 'What will this grant fund?', [['Specific mission program', 'Restricted to one program and its outcomes'], ['General operating support', 'Flexible organization-wide core funding'], ['Capacity or capital project', 'Staffing, infrastructure, or equipment']]),
    qSpec('target request amount', 'Grant term', 'What grant period are you targeting?', [['12-month single year', 'Standard one-year award window'], ['Multi-year (2 to 3 years)', 'Multi-year commitment and milestones'], ['Short-term project (under 1 year)', 'Seasonal or rapid-response funding']]),
  ],
  board_report: [
    qSpec('reporting period', 'Reporting period', 'Which period should the board packet cover?', [['Current quarter', 'Quarter-to-date financials and program outcomes'], ['Last completed month', 'Closed monthly statement and cash position'], ['Year to date (YTD)', 'Cumulative fiscal progress and runway']]),
    qSpec('key financial focus', 'Financial focus', 'Which financial angle matters most for this meeting?', [['Restricted vs. unrestricted cash', 'Fund balances, liquidity, and net assets'], ['Budget vs. actual spend', 'Burn rate and operating budget variances'], ['Grant drawdown and compliance', 'Award utilization and upcoming deadlines']]),
    qSpec('specific governance votes', 'Board action', 'What do you need from the board in this packet?', [['Fiduciary review only', 'Informational update with no formal vote'], ['Budget or policy approval', 'Formal board resolution or sign-off'], ['Fundraising and donor outreach', 'Board introductions and campaign asks']]),
  ],
  grant_report: [
    qSpec('interim or final', 'Report type', 'Which funder report are you preparing?', [['Interim progress report', 'Mid-grant narrative and spend update'], ['Final closeout report', 'Full award outcomes and financial reconciliation'], ['Quarterly KPI and spend check-in', 'Periodic milestone and drawdown summary']]),
    qSpec('progress against promised', 'Spend posture', 'How is grant spending tracking against budget?', [['On track with budget', 'Drawdown matches planned program delivery'], ['Underspent or delayed start', 'Needs a timeline or carry-forward note'], ['Line-item variance to explain', 'Needs a budget reallocation note']]),
  ],
  filing_1099: [
    qSpec('tax year', 'Tax year', 'Which calendar tax year are you preparing 1099s for?', [['Prior calendar year', 'Annual January filing for completed year'], ['Current year readiness check', 'Audit contractor W-9s and $600 thresholds now']]),
    qSpec('whether W-9s', 'W-9 status', 'Are signed W-9 forms on file for these vendors?', [['Yes, W-9s are on file', 'TIN and tax classification already collected'], ['Some W-9s are still missing', 'Flag vendors needing W-9 collection first'], ['Check vendor records for me', 'Inspect current vendor records on file']]),
    qSpec('nature of payments', 'Payment type', 'What kind of vendor payments are in scope?', [['1099-NEC contractor services', 'Nonemployee services paid by check or ACH'], ['1099-MISC rent or legal', 'Office rent, legal fees, or misc boxes'], ['Both services and rent', 'Review all non-card vendor payments >= $600']]),
  ],
};

function stripTrailingNumberedQuestions(text: string): string {
  const lines = text.split('\n');
  let cutAt = lines.length;
  for (let i = lines.length - 1; i >= 0; i -= 1) {
    const trimmed = lines[i].trim();
    if (trimmed.length === 0) continue;
    if (/^(?:\d+[.)]|[-*+])\s+.*\?\s*$/.test(trimmed)) {
      cutAt = i;
      continue;
    }
    break;
  }
  if (cutAt === lines.length) return text;
  const lead = lines.slice(0, cutAt).join('\n').trim();
  return lead.length > 0 ? lead : 'A couple of quick choices before I start:';
}

function buildCreationClarifyQuestions(
  question: string,
  history?: ReadonlyArray<CreationHistoryTurn>,
): PhilV3ClarifyQuestion[] {
  const discovery = analyzeCreationDiscovery(question, history);
  if (!discovery || discovery.phase === 'ready_to_stage') return [];
  const specs = CREATION_CLARIFY_SPECS[discovery.itemKind];
  const matched = specs
    .filter((entry) =>
      discovery.missingFacets.some((f) => f.toLowerCase().includes(entry.facetMatch.toLowerCase())),
    )
    .map((entry) => entry.item);
  return (matched.length > 0 ? matched : specs.map((entry) => entry.item)).slice(0, 3);
}

export interface ResolveAssistPostVerifyArgs {
  readonly question: string;
  readonly history?: ReadonlyArray<CreationHistoryTurn>;
  readonly answerText: string;
  readonly existingQuestions?: readonly PhilV3ClarifyQuestion[];
  readonly hasStagedProposal: boolean;
  readonly hasCarriedCards: boolean;
  readonly citations: readonly PhilV3Citation[];
  readonly recordsConsulted?: readonly PhilV3RecordConsulted[] | null;
  readonly connectedProviders?: readonly string[];
  readonly priorActionLabels?: readonly string[];
  readonly seed?: string | number;
  readonly suppressWorkspaceActions?: boolean;
}

export interface ResolvedAssistPostVerifySurface {
  readonly answerText: string;
  readonly clarifyQuestions: readonly PhilV3ClarifyQuestion[];
  readonly followUps: readonly string[];
  readonly workspaceActions: readonly PhilV3WorkspaceAction[];
}

export function resolveAssistPostVerifySurface(
  args: ResolveAssistPostVerifyArgs,
): ResolvedAssistPostVerifySurface {
  let cleanText = stripPostTableTotalsMarkdown(args.answerText);
  let clarifyQuestions: readonly PhilV3ClarifyQuestion[] = args.existingQuestions ?? [];

  if (clarifyQuestions.length === 0 && !args.hasStagedProposal && !args.hasCarriedCards) {
    const synthesized = buildCreationClarifyQuestions(args.question, args.history);
    if (synthesized.length > 0) {
      clarifyQuestions = synthesized;
      cleanText = stripTrailingNumberedQuestions(cleanText);
    }
  } else if (clarifyQuestions.length > 0) {
    cleanText = stripTrailingNumberedQuestions(cleanText);
  }

  const hasClarify = clarifyQuestions.length > 0 || hasNumberedClarifyList(cleanText);
  const followUps = buildAssistFollowUps({
    question: args.question,
    answerText: cleanText,
    citations: args.citations,
    recordsConsulted: args.recordsConsulted,
    hasStagedDraft: args.hasStagedProposal,
    hasClarifyQuestions: hasClarify,
  });
  const workspaceActions = args.suppressWorkspaceActions
    ? []
    : buildHybridWorkspaceActions({
        question: args.question,
        answerText: cleanText,
        citations: args.citations,
        recordsConsulted: args.recordsConsulted,
        hasStagedDraft: args.hasStagedProposal,
        hasClarifyQuestions: hasClarify,
        connectedProviders: args.connectedProviders,
        priorActionLabels: args.priorActionLabels,
        seed: args.seed,
      });

  return { answerText: cleanText, clarifyQuestions, followUps, workspaceActions };
}
