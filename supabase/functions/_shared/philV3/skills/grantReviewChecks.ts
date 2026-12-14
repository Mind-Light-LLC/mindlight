/**
 * Grant review checks (Edge / Deno runtime): what grant_review puts on the
 * `review_checks` card when `phil.review_checks` is on for the organization.
 *
 * Every row is read from a stored record and cites it: the application, its saved
 * budget table, the funder's opportunity row. A check whose record is missing says
 * so ("unknown") and never passes; the shared builder enforces that again.
 *
 * Checks: line items add up to the request, the request is inside the funder's
 * award range, the indirect rate is inside the funder's cap, required attachments,
 * the deadline, and the narrative against the funder's limits. Authorship comes
 * from the budget table's last editor and the application's owner, by team member
 * name (Dishant decision #6). When the asker is not the owner, the card names the
 * owner and the approver on file and changes nothing (decision #9 default).
 *
 * Board policy (T26, decision #10 option A) adds its row in one call below.
 *
 * Product facts only (funder caps, sums and authorship are nonprofit data), no
 * model fact. Pure: no I/O, no `any`, no em dashes.
 */

import type { PhilV3Card } from '../envelope.ts';
import type { PhilV3Citation } from '../citation.ts';
import type { GrantComplianceReviewResult } from './grantComplianceReview.ts';
import type { GrantReviewRow } from './grantReview.io.ts';
import type { ReviewTargetCandidate } from './grantReviewTarget.ts';
import {
  buildReviewChecksCard,
  type ReviewCheck,
  type ReviewNeedsPerson,
  summarizeReviewChecks,
  unknownCheck,
} from '../review/reviewChecksCard.ts';
import {
  type BudgetLine,
  budgetLinesModelText,
  firstNum,
  money,
  parseBudgetLines,
  pct,
  rec,
  solicitation,
  str,
} from './grantReviewBudget.io.ts';
import { withBoardPolicyCheck } from '../review/boardPolicyCheck.ts';

/** A team member, resolved from `nonprofit_team`. Never a guessed name. */
export interface GrantReviewPerson {
  teamMemberId: string;
  profileId: string | null;
  name: string;
}

/** The saved budget table (`grant_data_tables`) and who last changed it. */
export interface GrantReviewBudgetTable {
  id: string;
  title: string | null;
  columns: unknown;
  rows: unknown;
  updatedAt: string | null;
  editedBy: GrantReviewPerson | null;
}

/** What the checks port loads beyond the readiness row. */
export interface GrantReviewChecksFacts {
  applicationId: string;
  opportunityId: string | null;
  funderName: string | null;
  /** `nonprofit_grant_applications.assignee_id`, the grant's owner. */
  owner: GrantReviewPerson | null;
  /** The approver as stored: the application's, else the budget section's. */
  approver: GrantReviewPerson | null;
  budgetTable: GrantReviewBudgetTable | null;
}

/** The port extension grant_review reads when the flag is on. All fail soft. */
export interface GrantReviewChecksSource {
  reviewChecksEnabled?(nonprofitId: string): Promise<boolean>;
  loadReviewChecksFacts?(
    nonprofitId: string,
    applicationId: string,
  ): Promise<GrantReviewChecksFacts | null>;
  listReviewTargets?(nonprofitId: string): Promise<ReviewTargetCandidate[]>;
}

interface Ctx {
  row: GrantReviewRow;
  facts: GrantReviewChecksFacts;
  compliance: GrantComplianceReviewResult | null;
  lines: BudgetLine[];
  appCite: (field: string) => PhilV3Citation;
  oppCite: PhilV3Citation | null;
  funder: string;
}

function lineItemsSum(c: Ctx): ReviewCheck {
  const id = 'line_items_sum';
  const label = 'Line items add up to the request';
  if (!c.facts.budgetTable) return unknownCheck(id, label, 'No budget table is saved yet.');
  const items = c.lines.filter((l) => l.kind === 'direct' || l.kind === 'indirect');
  if (items.length === 0) return unknownCheck(id, label, 'The budget table has no amounts.');
  const requested = c.row.amountRequested;
  if (requested == null) return unknownCheck(id, label, 'No requested amount is on file.');
  const sum = items.reduce((total, l) => total + l.amount, 0);
  const citations = [
    c.appCite(`grant_data_tables:${c.facts.budgetTable.id}`),
    c.appCite('amount_requested'),
  ];
  if (Math.abs(sum - requested) > 1) {
    const reason = `Lines total **${money(sum)}**. The request is **${money(requested)}**.`;
    return {
      id,
      label: 'Line items do not add up to the request',
      status: 'flag',
      reason,
      citations,
    };
  }
  const reason = `${money(sum)} across ${items.length} line${items.length === 1 ? '' : 's'}`;
  return { id, label, status: 'pass', reason, citations };
}

function underFunderCap(c: Ctx): ReviewCheck {
  const id = 'under_funder_cap';
  const label = 'Request is under the funder cap';
  const { rfp, sol } = solicitation(c.row);
  const range = rec(rfp?.awardRange) ?? rec(sol?.financials);
  const max = firstNum(range, 'amountMax', 'amount_max', 'award_ceiling') ?? c.row.awardMax ?? null;
  const min = firstNum(range, 'amountMin', 'amount_min', 'award_floor') ?? c.row.awardMin ?? null;
  const amount = c.row.amountRequested ?? null;
  if (!c.oppCite || (max == null && min == null)) {
    return unknownCheck(id, label, `No award range is on file for ${c.funder}.`);
  }
  if (amount == null) return unknownCheck(id, label, 'No requested amount is on file.');
  const citations = [c.oppCite, c.appCite('amount_requested')];
  if (max != null && amount > max) {
    const reason = `**${money(amount)}** asked. ${c.funder}'s cap is **${money(max)}**.`;
    return { id, label: 'Request is over the funder cap', status: 'flag', reason, citations };
  }
  if (min != null && amount < min) {
    const reason = `**${money(amount)}** asked. ${c.funder}'s floor is **${money(min)}**.`;
    return { id, label: 'Request is under the funder floor', status: 'flag', reason, citations };
  }
  const reason =
    max != null ? `${c.funder}'s cap is ${money(max)}` : `Above the ${money(min!)} floor`;
  return { id, label, status: 'pass', reason, citations };
}

/**
 * Open decision #8 default: no per-grant indirect-rate model exists, so this row
 * reads only what is stored (the funder's parsed cap and an indirect line in the
 * saved table) and says "unknown, no data" when either is missing. It never
 * computes a rate from a figure it does not have.
 */
function indirectRate(c: Ctx): ReviewCheck {
  const id = 'indirect_rate';
  const label = 'Indirect rate is within the funder limit';
  const { rfp, sol } = solicitation(c.row);
  const cap =
    firstNum(rec(rfp?.budgetRules), 'indirectCostCapPct') ??
    firstNum(rec(sol?.financials), 'indirect_cost_cap_pct', 'indirect_cost_limit');
  const indirect = c.lines.filter((l) => l.kind === 'indirect');
  const direct = c.lines.filter((l) => l.kind === 'direct').reduce((t, l) => t + l.amount, 0);
  if (cap == null || !c.oppCite) {
    return unknownCheck(
      id,
      label,
      `Unknown, no data: no indirect limit is on file for ${c.funder}.`,
    );
  }
  if (!c.facts.budgetTable || indirect.length === 0 || direct <= 0) {
    return unknownCheck(id, label, 'Unknown, no data: the budget table has no indirect line.');
  }
  const amount = indirect.reduce((t, l) => t + l.amount, 0);
  const used = (amount / direct) * 100;
  const allowed = Math.floor(direct * cap) / 100;
  const citations = [c.oppCite, c.appCite(`grant_data_tables:${c.facts.budgetTable.id}`)];
  if (amount > allowed + 0.01) {
    const over = money(Math.round((amount - allowed) * 100) / 100);
    const reason = `**${pct(used)}** used. ${c.funder} allows **${pct(cap)}**. That is ${over} too much.`;
    return {
      id,
      label: `Indirect rate is over ${c.funder}'s limit`,
      status: 'flag',
      reason,
      citations,
    };
  }
  const reason = `${pct(used)} used, ${c.funder} allows ${pct(cap)}`;
  return { id, label, status: 'pass', reason, citations };
}

function requiredDocNames(c: Ctx): string[] {
  const { rfp, sol } = solicitation(c.row);
  const names = new Set<string>();
  for (const list of [rfp?.attachments, sol?.required_documents, c.row.requiredDocuments]) {
    for (const item of Array.isArray(list) ? list : []) {
      const r = rec(item);
      if (r?.required === false) continue;
      const name = str(r?.name) ?? str(r?.document_name) ?? str(r?.title) ?? str(item);
      if (name) names.add(name.toLowerCase());
    }
  }
  return [...names];
}

function attachments(c: Ctx): ReviewCheck {
  const id = 'attachments_current';
  const label = 'Required attachments are in';
  const required = requiredDocNames(c);
  if (required.length === 0 || !c.compliance) {
    return unknownCheck(id, label, `No required document list is on file for ${c.funder}.`);
  }
  const missing = c.compliance.blockers
    .filter((b) => b.code === 'missing_required_attachment')
    .map((b) => b.targetId);
  const citations = [c.appCite('document_checklist'), ...(c.oppCite ? [c.oppCite] : [])];
  if (missing.length > 0) {
    const reason = `Missing: ${missing.slice(0, 4).join(', ')}.`;
    return { id, label: 'Required attachments are missing', status: 'flag', reason, citations };
  }
  const reason = `All ${required.length} required document${required.length === 1 ? '' : 's'} checked off`;
  return { id, label, status: 'pass', reason, citations };
}

function deadline(c: Ctx): ReviewCheck {
  const id = 'deadline';
  const label = 'Deadline has not passed';
  const { rfp, sol } = solicitation(c.row);
  const raw =
    str(rec(rfp?.deadline)?.submissionDeadline) ??
    str(rec(sol?.timeline)?.submission_deadline) ??
    str(sol?.deadline) ??
    str(c.row.opportunityDeadline);
  const at = raw ? Date.parse(raw) : NaN;
  if (!c.oppCite || !raw || !Number.isFinite(at)) {
    return unknownCheck(id, label, `No deadline is on file for ${c.funder}.`);
  }
  const day = new Date(at).toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    timeZone: 'UTC',
  });
  const now = c.row.nowIso ? Date.parse(c.row.nowIso) : Date.now();
  if (at < now) {
    return {
      id,
      label: 'Deadline has passed',
      status: 'flag',
      reason: `It was **${day}**.`,
      citations: [c.oppCite],
    };
  }
  return { id, label, status: 'pass', reason: `Due ${day}`, citations: [c.oppCite] };
}

const NARRATIVE_CODES = new Set([
  'missing_required_section',
  'over_word_limit',
  'over_char_limit',
  'over_page_limit',
  'unresolved_missing_fact',
]);

function narrative(c: Ctx): ReviewCheck {
  const id = 'narrative_limits';
  const label = "Narrative fits the funder's limits";
  if (!c.compliance || c.compliance.checkedSections === 0) {
    return unknownCheck(id, label, 'No narrative sections are saved yet.');
  }
  const issues = c.compliance.blockers.filter((b) => NARRATIVE_CODES.has(b.code));
  const citations = [c.appCite('sections')];
  if (issues.length > 0) {
    const reason = issues
      .slice(0, 2)
      .map((b) => b.detail)
      .join(' ');
    return { id, label: 'Narrative needs work before it fits', status: 'flag', reason, citations };
  }
  const n = c.compliance.checkedSections;
  return {
    id,
    label,
    status: 'pass',
    reason: `${n} section${n === 1 ? '' : 's'} checked`,
    citations,
  };
}

/** Decision #9 default: name the owner and the approver as stored; change nothing. */
function whoseWork(facts: GrantReviewChecksFacts, askerUserId: string): ReviewNeedsPerson[] {
  const owner = facts.owner;
  if (!owner || (owner.profileId !== null && owner.profileId === askerUserId)) return [];
  const approver = facts.approver;
  const tail = approver
    ? `${approver.name} is the approver on file.`
    : 'No approver is on file for it.';
  return [
    {
      label: `${owner.name} owns this application`,
      reason: `Phil changed nothing. A fix goes to ${owner.name}. ${tail}`,
    },
  ];
}

export interface BuildGrantReviewChecksArgs {
  row: GrantReviewRow;
  facts: GrantReviewChecksFacts;
  compliance: GrantComplianceReviewResult | null;
  askerUserId: string;
}

/** The checks card for one application, or null when nothing survives. */
export function buildGrantReviewChecksCard(args: BuildGrantReviewChecksArgs): PhilV3Card | null {
  const { row, facts } = args;
  const funderName = facts.funderName;
  const table = facts.budgetTable;
  const ctx: Ctx = {
    row,
    facts,
    compliance: args.compliance,
    lines: table ? parseBudgetLines(table.columns, table.rows) : [],
    appCite: (field) => ({ kind: 'grant_application', applicationId: facts.applicationId, field }),
    oppCite: facts.opportunityId
      ? { kind: 'opportunity', opportunityId: facts.opportunityId }
      : null,
    funder: funderName ?? 'the funder',
  };
  const checks = [lineItemsSum, underFunderCap, indirectRate, attachments, deadline, narrative].map(
    (check) => check(ctx),
  );
  const author = table?.editedBy ? { name: table.editedBy.name, editedAt: table.updatedAt } : null;
  const who = author?.name ?? facts.owner?.name ?? null;
  const subject = who
    ? `${who}'s version${funderName ? `, against ${funderName}'s guidelines` : ''}`
    : null;
  return buildReviewChecksCard({
    id: `review-checks-${facts.applicationId}`,
    title: funderName ? `${funderName} budget check` : 'Grant budget check',
    subject,
    author,
    checks,
    needsPerson: whoseWork(facts, args.askerUserId),
    citations: [ctx.appCite('review')],
  });
}

/**
 * Load and build the card through the port, behind `phil.review_checks`. Flag off,
 * a port without the reads, or any failure returns null, so the review stays the
 * text-only answer it is today.
 */
export async function loadGrantReviewChecksCard(
  port: GrantReviewChecksSource,
  args: { nonprofitId: string } & Omit<BuildGrantReviewChecksArgs, 'facts'>,
): Promise<{ card: PhilV3Card; modelText: string } | null> {
  if (!port.reviewChecksEnabled || !port.loadReviewChecksFacts) return null;
  try {
    if (!(await port.reviewChecksEnabled(args.nonprofitId))) return null;
    const facts = await port.loadReviewChecksFacts(args.nonprofitId, args.row.applicationId);
    // prettier-ignore
    const card = facts ? await withBoardPolicyCheck(port, args.nonprofitId, args.row, facts, buildGrantReviewChecksCard({ ...args, facts })) : null;
    if (!facts || !card) return null;
    const table = facts.budgetTable;
    const lines = table
      ? budgetLinesModelText(table.id, parseBudgetLines(table.columns, table.rows))
      : '';
    return { card, modelText: [summarizeReviewChecks(card), lines].filter(Boolean).join('\n') };
  } catch {
    return null;
  }
}
