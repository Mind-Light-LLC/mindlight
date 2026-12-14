/**
 * Phil Action Card Brevity (A1), Document Intake Entity Deduplication (Cell 4),
 * & Zero Dead-End Constructive Pivot (C7).
 *
 * Pure module: no I/O, no `any`, no em dashes.
 */

import { detectDocumentIntakeTurn } from './pillarWriteRank.ts';

// prettier-ignore
export type ConstructivePivotDomain =
  | 'programs' | 'grants' | 'finance' | 'donors' | 'campaigns'
  | 'events' | 'team' | 'settings' | 'compliance' | 'connectors';

export interface ConstructiveEmptySliceInput {
  readonly domain: ConstructivePivotDomain;
  readonly query?: string | null;
  readonly totalCount?: number | null;
  readonly activeCount?: number | null;
  readonly orgName?: string | null;
}

export interface ConstructiveEmptySliceHint {
  readonly domain: ConstructivePivotDomain;
  readonly query: string | null;
  readonly stateClause: string;
  readonly guidance: string;
  readonly suggestedActionTarget: string | null;
  readonly suggestedNavigateTarget: string;
}

/** Concise 1-to-2 sentence directive for routine single-record operational staging turns. */
export const SINGLE_ACTION_BREVITY_DIRECTIVE =
  'Action card brevity: when you stage a single governed action tool or workspace navigation on ' +
  'a routine operational turn that does not ask for analysis or a summary, keep your prose reply ' +
  'to 1 or 2 direct sentences citing [kind:id] as needed so the Action Card carries the editable ' +
  'form fields without repeating every field.';

/** Relaxed summary + entity-deduplication directive for document-intake and analysis+staging turns. */
export const DOCUMENT_INTAKE_STAGING_DIRECTIVE =
  'Document intake and multi-record staging: when a turn asks for analysis, comparison, or a ' +
  'summary alongside staging, or ingests uploaded documents (audits, Form 990s, budgets, bylaws, ' +
  'determination letters, NOFOs, or attachments) across multiple records, do NOT cap your reply ' +
  'at 1 or 2 sentences; provide a concise, grounded summary of cited findings alongside the ' +
  'staged approval cards, separating cited facts from staged proposals. Always read existing ' +
  'workspace records first (`list_active_programs`, `list_budgets`, `list_funds`, ' +
  '`list_awarded_grants`, `list_grant_applications`, plus `search_org_knowledge` and ' +
  '`open_passage`) to resolve existing entities so matching programs, funds, budgets, and grants ' +
  'stage updates (`program_update`, `program_budget_line_update`, `fund_upsert`, ' +
  '`budget_create_or_approve`, `grant_application_update`) rather than duplicate creates.';

/**
 * Law A1 + Cell 4: combined cached system directive governing both routine single-card
 * brevity and relaxed summary + entity-deduplication on document-intake / analysis+staging turns.
 */
export const ACTION_CARD_BREVITY_DIRECTIVE =
  `${SINGLE_ACTION_BREVITY_DIRECTIVE} ${DOCUMENT_INTAKE_STAGING_DIRECTIVE} ` +
  'Reserve long multi-paragraph prose for narrative deliverables (letters of inquiry, grant ' +
  'application sections, donor appeals, stewardship letters) and explicit deep analytical breakdowns.';

const ANALYSIS_OR_SUMMARY_RE =
  /\b(?:analy[sz]e|analysis|summari[sz]e|summary|overview|review|compare|comparison|reconcile|assess|evaluate|explain|walk\s+(?:me|us)\s+through|break\s*down|breakdown|what\s+did\s+you\s+find|key\s+findings|audit\s+findings)\b/i;

const STAGING_VERB_RE =
  /\b(?:stage|staging|create|add|update|record|log|populate|import|ingest|onboard|set\s*up|setup|allocate|upsert|sync)\b/i;

/**
 * True when the 1-to-2 sentence action gag must be lifted because the user asked for
 * analysis/summary alongside staging or triggered a multi-record `document_intake` turn.
 */
export function shouldRelaxActionCardBrevity(question?: string | null): boolean {
  const q = (question ?? '').trim();
  if (q.length === 0) return false;
  if (detectDocumentIntakeTurn(q)) return true;
  return ANALYSIS_OR_SUMMARY_RE.test(q) && STAGING_VERB_RE.test(q);
}

/** Per-turn directive selector for callers that tailor volatile guidance per question. */
export function resolveActionCardBrevityDirective(question?: string | null): string {
  return shouldRelaxActionCardBrevity(question)
    ? DOCUMENT_INTAKE_STAGING_DIRECTIVE
    : SINGLE_ACTION_BREVITY_DIRECTIVE;
}

/** Law C7: zero dead-end helpfulness and resourceful nonprofit thought-partner posture. */
export const CONSTRUCTIVE_HELPFULNESS_DIRECTIVE =
  'Zero dead-end helpfulness and thought-partner posture: act like a warm, sharp, resourceful ' +
  'nonprofit thought partner. Never stop at a bare "I don\'t know", "not in the workspace record", ' +
  'or "No, I can\'t do this for you." The only hard refusals are access, permission, or governance ' +
  'boundaries (unauthorized writes, money movement, confidential survivor data, or external sends ' +
  'without approval); even on a governance boundary, name who on the team can handle it or what ' +
  'approval is needed. Keep 100% factual honesty (never invent organization figures, names, or fake ' +
  'citations). When someone is thinking through a plan, trade-off, or operational problem, reason ' +
  'with them naturally using cited organization context where helpful, offer practical alternative ' +
  'ways to manage or pull it off, and avoid forcing a rigid form or premature write while they are ' +
  'still exploring. When a request falls outside your direct platform tools or on-file data, use ' +
  'your computer access proactively before saying you do not have it: search the live web ' +
  '(`search_public_web`), read specific pages (`browse_public_page`), run exact calculations or ' +
  'CSV checks (`run_computer_sandbox`), check uploaded documents (`search_org_knowledge`, ' +
  '`open_passage`) or connected apps like email, Drive, or accounting (`load_tools` with ' +
  '`connectors`), or offer a background task (`propose_background_task`) for deeper multi-step ' +
  'research. Tell the person plainly what you searched or checked and what you came back with ' +
  '(citing the record or source domain), and if a source is not connected yet, still give the best ' +
  'practical reasoning you can and show concrete ways they can get the answer or connect the tool. ' +
  'Whenever a workspace query ' +
  'returns zero matching rows or partial coverage: (1) state the verified workspace state plainly ' +
  'in one short clause, (2) immediately give tailored, practical help using baseline mission and ' +
  'Form 990 context, adjacent records, or concrete nonprofit guidance, and (3) offer or stage the ' +
  'exact next workspace move (`program-create`, `campaign-create`, `event-create`, `donor-add`, ' +
  '`grant-create`, or `navigate_user` to the matching `<tab>` or `settings:<section>`).';

type PivotTuple = readonly [noun: string, action: string | null, nav: string, guidance: string];

// prettier-ignore
const PIVOT_SPECS: Readonly<Record<ConstructivePivotDomain, PivotTuple>> = {
  programs: ['programs', 'program-create', 'programs', 'Use baseline mission or Form 990 context to outline a starter program card and offer to stage `program-create` or open Programs.'],
  grants: ['grant applications', 'grant-create', 'grants', 'Use the organization mission and geography to suggest funder fits via `find_grants_live` or stage `grant-create` on the Grants board.'],
  finance: ['financial transactions', 'sid-expense-intake', 'financials', 'Reference Form 990 baseline totals if present, and offer to stage `sid-expense-intake` or open `settings:integrations` to connect QuickBooks or Plaid.'],
  donors: ['donor gift records', 'donor-add', 'donors', 'Offer CSV donor import in Donors, stage `donor-add` for a new supporter, or prepare a giving link with `prepare_giving_link`.'],
  campaigns: ['fundraising campaigns', 'campaign-create', 'programs', 'Suggest a concrete goal and timeline grounded in the organization mission and offer to stage `campaign-create` for approval.'],
  events: ['upcoming events', 'event-create', 'events', 'Propose an event structure (community gathering, fundraiser, or volunteer day) and offer to stage `event-create` or open Events.'],
  team: ['team roster entries', 'team-invite', 'team', 'Offer to stage `team-invite` for a colleague, `member-task-assign` for an action item, or open `settings:team-permissions`.'],
  settings: ['matching settings records', null, 'settings', 'Explain which Settings panel governs the change and stage `navigate_user` directly to the exact `settings:<section>` panel.'],
  compliance: ['compliance filings on file', null, 'verification', 'Outline applicable US federal (Form 990) and California (RRF-1 / AB 488) checkpoints and offer to open Verification.'],
  connectors: ['connected external integrations', 'connect_integration', 'settings:integrations', 'Identify the matching accounting, CRM, or payment connector and stage `navigate_user` to `settings:integrations`.'],
};

export function buildConstructiveEmptySliceHint(
  input: ConstructiveEmptySliceInput,
): ConstructiveEmptySliceHint {
  const [nounPlural, suggestedActionTarget, suggestedNavigateTarget, guidance] =
    PIVOT_SPECS[input.domain];
  const cleanQuery =
    typeof input.query === 'string' && input.query.trim().length > 0 ? input.query.trim() : null;
  const orgPrefix =
    typeof input.orgName === 'string' && input.orgName.trim().length > 0
      ? `${input.orgName.trim()} currently has `
      : 'The workspace currently has ';

  let stateClause: string;
  if (cleanQuery) {
    const totalNote =
      typeof input.totalCount === 'number' && input.totalCount > 0
        ? ` out of ${input.totalCount} recorded ${nounPlural}`
        : '';
    stateClause = `No ${nounPlural} matched "${cleanQuery}"${totalNote}.`;
  } else if (
    typeof input.totalCount === 'number' &&
    input.totalCount > 0 &&
    input.activeCount === 0
  ) {
    stateClause = `${orgPrefix}0 active ${nounPlural} (${input.totalCount} non-active recorded).`;
  } else {
    stateClause = `${orgPrefix}0 ${nounPlural} recorded.`;
  }

  return {
    domain: input.domain,
    query: cleanQuery,
    stateClause,
    guidance,
    suggestedActionTarget,
    suggestedNavigateTarget,
  };
}
