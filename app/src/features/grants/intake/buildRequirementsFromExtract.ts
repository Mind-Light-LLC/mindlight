/**
 * Wave B: turn the parser output the intake hook already holds into normalized
 * `grant_extracted_requirements` insert rows, one per requirement kind. Pure and
 * IO-free so it is trivially testable and mirrors `buildWorkspaceFromExtract.ts`.
 *
 * The input is exactly what `useGrantNofoIntake` already has after a parse: the
 * `solicitation_parsed` NofoExtract (application_tasks, timeline, post_award) plus
 * the eligibility analysis response (eligibility_criteria, deadlines,
 * required_documents, budget_limits, eligibility_trail.criteria). There is NO new
 * LLM call: this only reshapes what the parser returned.
 *
 * Citations are set only from a real parser passage; an un-cited criterion yields a
 * null citation, never a fabricated one. Empty or partial extracts yield fewer rows,
 * never fabricated ones. Every row carries `source: 'nofo-parser'` and, when the
 * parser stamps one, `model_version`. No `any`, no em dashes.
 */

import type { ExtractedRequirementInsert, RequirementKind } from '@api';
import { buildReportingRequirements, type PostAwardBlock } from './buildReportingRequirements';

const PARSER_SOURCE = 'nofo-parser';

/** Timeline entries the parser dates, in the order a team reads them. */
interface RequirementsTimeline {
  q_and_a_deadline?: string | null;
  loi_deadline?: string | null;
  application_deadline?: string | null;
  award_announcement?: string | null;
  project_start?: string | null;
}

interface RequirementsTask {
  task?: string | null;
  description?: string | null;
}

interface RequirementsApplicationTasks {
  narrative?: RequirementsTask[];
  financial?: RequirementsTask[];
  personnel?: RequirementsTask[];
  formatting?: RequirementsTask[];
}

/** The `solicitation_parsed` shape this mapper reads (a subset of NofoExtract). */
export interface RequirementsNofoExtract {
  application_tasks?: RequirementsApplicationTasks | null;
  timeline?: RequirementsTimeline | null;
  /** Post-award reporting; shaped and rowed by `buildReportingRequirements`. */
  post_award?: PostAwardBlock | null;
}

interface RequirementsCriterionCitation {
  doc_id?: string | null;
  ref_id?: string | null;
  page?: string | null;
  snippet?: string | null;
}

interface RequirementsCriterion {
  label?: string | null;
  reason?: string | null;
  citation?: RequirementsCriterionCitation | null;
}

interface RequirementsBudgetLimits {
  min?: number | null;
  max?: number | null;
  notes?: string | null;
}

interface RequirementsTrail {
  criteria?: unknown;
}

/** The eligibility analysis response shape this mapper reads. */
export interface RequirementsEligibilityResponse {
  eligibility_criteria?: unknown;
  deadlines?: unknown;
  required_documents?: unknown;
  budget_limits?: RequirementsBudgetLimits | null;
  eligibility_trail?: RequirementsTrail | null;
  review_criteria?: unknown;
  /**
   * Post-award obligations from the eligibility parser (`nofo-parser`), which
   * reads the PDF directly. The structure parser (`parse-rfp-intake`) returns the
   * same information under `post_award.reporting_deadlines`; both are read,
   * because on a given intake either one can be the parse that succeeded.
   */
  post_award_reporting?: unknown;
  model_version?: string | null;
}

export interface BuildRequirementsInput {
  /** The `solicitation_parsed` extract from parse-rfp-intake. */
  extract: RequirementsNofoExtract | null | undefined;
  /** The raw analyze-nofo-eligibility response. */
  eligibility: RequirementsEligibilityResponse | null | undefined;
  applicationId: string;
  nonprofitId: string;
}

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function cleanText(value: unknown): string | null {
  const trimmed = typeof value === 'string' ? value.trim() : '';
  return trimmed.length > 0 ? trimmed : null;
}

function stringItems(value: unknown): string[] {
  return Array.isArray(value)
    ? value.filter((v): v is string => typeof v === 'string' && v.trim().length > 0)
    : [];
}

/**
 * Read the object-form criterion citation into the on-disk insert shape, or null
 * when nothing is citable. Tolerates the `ref_id` key the eligibility parser writes
 * and maps it onto `page`. Never fabricates a snippet.
 */
function criterionCitation(
  citation: RequirementsCriterionCitation | null | undefined,
): { doc_id: string; page: string; snippet: string } | null {
  if (!citation || typeof citation !== 'object') return null;
  const docId = cleanText(citation.doc_id) ?? '';
  const page = cleanText(citation.page ?? citation.ref_id) ?? '';
  const snippet = cleanText(citation.snippet) ?? '';
  if (docId.length === 0 && page.length === 0 && snippet.length === 0) return null;
  return { doc_id: docId, page, snippet };
}

/** Collect the object-form eligibility criteria from either surface the parser uses. */
function readCriteria(elig: RequirementsEligibilityResponse): RequirementsCriterion[] {
  const fromTrail = isObject(elig.eligibility_trail)
    ? (elig.eligibility_trail as RequirementsTrail).criteria
    : null;
  const raw = Array.isArray(fromTrail)
    ? fromTrail
    : Array.isArray(elig.eligibility_criteria)
      ? elig.eligibility_criteria
      : [];
  return raw.filter(isObject) as RequirementsCriterion[];
}

/**
 * Map the parser output the intake hook holds into normalized requirement insert
 * rows. Safe on partial or empty input: absent kinds yield no rows, never fabricated
 * ones. Rows are ordered per kind via `order_index`.
 */
export function buildRequirementsFromExtract(
  input: BuildRequirementsInput,
): ExtractedRequirementInsert[] {
  const { applicationId, nonprofitId } = input;
  if (!applicationId || !nonprofitId) return [];

  const extract = input.extract ?? {};
  const elig = input.eligibility ?? {};
  const timeline = extract.timeline ?? {};
  const tasks = extract.application_tasks ?? {};
  const modelVersion = cleanText(elig.model_version);

  const rows: ExtractedRequirementInsert[] = [];

  const push = (
    kind: RequirementKind,
    label: string,
    value: string | null,
    orderIndex: number,
    citation: { doc_id: string; page: string; snippet: string } | null,
  ): void => {
    rows.push({
      application_id: applicationId,
      nonprofit_id: nonprofitId,
      kind,
      label,
      value,
      citation,
      source: PARSER_SOURCE,
      ...(modelVersion ? { model_version: modelVersion } : {}),
      order_index: orderIndex,
    });
  };

  // Deadlines: dated timeline entries, in the order a team works them.
  const dated: Array<{ label: string; value: string | null }> = [];
  const addDeadline = (label: string, raw: unknown): void => {
    const value = cleanText(raw);
    if (value) dated.push({ label, value });
  };
  addDeadline('Questions and answers deadline', timeline.q_and_a_deadline);
  addDeadline('Letter of intent deadline', timeline.loi_deadline);
  addDeadline('Application deadline', timeline.application_deadline);
  addDeadline('Award announcement', timeline.award_announcement);
  addDeadline('Project start', timeline.project_start);
  // Extra dated deadlines the eligibility parser surfaced as free text.
  for (const entry of stringItems(elig.deadlines)) {
    dated.push({ label: entry, value: null });
  }
  dated.forEach((d, index) => push('deadline', d.label, d.value, index, null));

  // Funding: min / max / notes from budget_limits, one row each when present.
  const budget = isObject(elig.budget_limits)
    ? (elig.budget_limits as RequirementsBudgetLimits)
    : {};
  let fundingIndex = 0;
  if (typeof budget.min === 'number' && Number.isFinite(budget.min)) {
    push('funding', 'Minimum award', String(budget.min), fundingIndex++, null);
  }
  if (typeof budget.max === 'number' && Number.isFinite(budget.max)) {
    push('funding', 'Maximum award', String(budget.max), fundingIndex++, null);
  }
  const budgetNotes = cleanText(budget.notes);
  if (budgetNotes) {
    push('funding', 'Funding notes', budgetNotes, fundingIndex++, null);
  }

  // Eligibility: object-form criteria carry their own citation and reason.
  readCriteria(elig).forEach((criterion, index) => {
    const label = cleanText(criterion.label);
    if (!label) return;
    push(
      'eligibility',
      label,
      cleanText(criterion.reason),
      index,
      criterionCitation(criterion.citation),
    );
  });

  // Required sections: narrative / financial / personnel application tasks.
  let sectionIndex = 0;
  const SECTION_GROUPS: ReadonlyArray<keyof RequirementsApplicationTasks> = [
    'narrative',
    'financial',
    'personnel',
  ];
  for (const group of SECTION_GROUPS) {
    const items = Array.isArray(tasks[group]) ? (tasks[group] as RequirementsTask[]) : [];
    for (const item of items) {
      const label = cleanText(item?.task);
      if (!label) continue;
      push('section', label, cleanText(item?.description), sectionIndex++, null);
    }
  }

  // Required attachments: required_documents plus formatting tasks.
  let attachmentIndex = 0;
  for (const doc of stringItems(elig.required_documents)) {
    push('attachment', doc, null, attachmentIndex++, null);
  }
  const formatting = Array.isArray(tasks.formatting) ? tasks.formatting : [];
  for (const item of formatting) {
    const label = cleanText(item?.task);
    if (!label) continue;
    push('attachment', label, cleanText(item?.description), attachmentIndex++, null);
  }

  // Review criteria: only when the parser surfaces them.
  stringItems(elig.review_criteria).forEach((label, index) => {
    push('review_criterion', label, null, index, null);
  });

  // Post-award reporting: what the funder requires AFTER the money lands.
  buildReportingRequirements(extract.post_award, elig.post_award_reporting).forEach(
    (row, index) => {
      push('reporting', row.label, row.value, index, null);
    },
  );

  return rows;
}
