import type { DecisionStatus, EligibilityDecision, EligibilityDecisionInsert } from '@api';
import type { EligibilityCriterion } from '../types/eligibilityTrail';
import {
  matchRegistryEntry,
  ORG_FIELD_LABELS,
  type OrgFieldId,
  type OrgProfileSnapshot,
} from './eligibilityFieldRegistry';

/**
 * The eligibility DECISION ENGINE: a pure, IO-free function that takes the
 * `eligibility_trail` criteria (input only) plus an org-profile snapshot and
 * returns normalized decision inserts plus a list of missing-data questions.
 *
 * Per criterion, in trail order:
 *  - Find the first matching registry entry. If one matches, run its predicate.
 *    - `pass` or `fail`: emit a `deterministic` decision with field_refs set,
 *      the trail citation carried forward (or null), the predicate reason.
 *    - `needs_review`: emit a `needs_review` decision with method `deterministic`
 *      (the rule ran but the data did not resolve) and add a missing-data entry.
 *  - No registry entry matches: carry the model's status. Trail `pass` maps to
 *    decision `pass`, trail `blocker` to `fail`, trail `unknown` to
 *    `needs_review`; method `model`; citation carried forward as-is (never
 *    fabricated); add a missing-data entry only when the result is `needs_review`.
 *
 * `method: 'human'` is a valid enum reserved for a future manual override and is
 * never written by this engine. No LLM, no IO, no `any`, no em dashes.
 */

/** One unresolved criterion surfaced to the panel's missing-data section. */
export interface MissingDataEntry {
  criterionLabel: string;
  fieldRefs: OrgFieldId[];
  question: string;
}

/** Display-ready missing-data item for the panel (field ids resolved to labels). */
export interface MissingDataDisplayItem {
  criterionLabel: string;
  question: string;
  fieldLabels: string[];
}

/** True for a recognized org field id (drops drifted ids from a read row). */
function isOrgFieldId(value: string): value is OrgFieldId {
  return Object.prototype.hasOwnProperty.call(ORG_FIELD_LABELS, value);
}

/**
 * Derive the panel's missing-data items from the persisted decisions (read
 * shape). Only `needs_review` decisions surface; each carries its criterion
 * label, the registry question, and the human labels for the fields that would
 * resolve it. Pure, IO-free.
 */
export function deriveMissingDataFromDecisions(
  decisions: EligibilityDecision[],
): MissingDataDisplayItem[] {
  const items: MissingDataDisplayItem[] = [];
  for (const decision of decisions) {
    if (decision.status !== 'needs_review') continue;
    const entry = matchRegistryEntry(decision.criterionLabel);
    const question =
      entry?.missingDataQuestion ??
      'This criterion needs a human review; the profile does not answer it.';
    const fieldLabels = decision.fieldRefs.filter(isOrgFieldId).map((id) => ORG_FIELD_LABELS[id]);
    items.push({ criterionLabel: decision.criterionLabel, question, fieldLabels });
  }
  return items;
}

export interface BuildEligibilityDecisionsArgs {
  /** From readEligibilityTrail (input only; never mutated). */
  trailCriteria: EligibilityCriterion[];
  profile: OrgProfileSnapshot;
  applicationId: string;
  nonprofitId: string;
}

export interface BuildEligibilityDecisionsResult {
  inserts: EligibilityDecisionInsert[];
  missingData: MissingDataEntry[];
}

/** Map a trail criterion status to a decision status (model carry-over). */
function modelStatus(status: EligibilityCriterion['status']): DecisionStatus {
  if (status === 'pass') return 'pass';
  if (status === 'blocker') return 'fail';
  return 'needs_review';
}

/**
 * Carry a trail citation forward to the on-disk insert shape, or null when the
 * criterion carried no citable passage. Never fabricates a snippet.
 */
function carryCitation(
  criterion: EligibilityCriterion,
): { kind: string; ref_id: string; snippet: string } | null {
  const c = criterion.citation;
  if (!c) return null;
  if (c.refId.trim().length === 0 && c.snippet.trim().length === 0) return null;
  return { kind: c.kind, ref_id: c.refId, snippet: c.snippet };
}

/** Default plain-language reason when the model carries a criterion over. */
function modelReason(criterion: EligibilityCriterion): string {
  if (criterion.reason.trim().length > 0) return criterion.reason.trim();
  const status = modelStatus(criterion.status);
  if (status === 'pass') return 'Carried from the model verdict as a pass.';
  if (status === 'fail') return 'Carried from the model verdict as a blocker.';
  return 'The model could not resolve this criterion.';
}

export function buildEligibilityDecisions(
  args: BuildEligibilityDecisionsArgs,
): BuildEligibilityDecisionsResult {
  const { trailCriteria, profile, applicationId, nonprofitId } = args;

  const inserts: EligibilityDecisionInsert[] = [];
  const missingData: MissingDataEntry[] = [];

  trailCriteria.forEach((criterion, index) => {
    const entry = matchRegistryEntry(criterion.label);

    if (entry) {
      const verdict = entry.evaluate(profile);
      const fieldRefs = [...entry.fieldRefs];
      inserts.push({
        application_id: applicationId,
        nonprofit_id: nonprofitId,
        criterion_label: criterion.label,
        status: verdict.status,
        method: 'deterministic',
        reason: verdict.reason,
        citation: carryCitation(criterion),
        field_refs: fieldRefs,
        order_index: index,
      });
      if (verdict.status === 'needs_review') {
        missingData.push({
          criterionLabel: criterion.label,
          fieldRefs,
          question: entry.missingDataQuestion,
        });
      }
      return;
    }

    const status = modelStatus(criterion.status);
    inserts.push({
      application_id: applicationId,
      nonprofit_id: nonprofitId,
      criterion_label: criterion.label,
      status,
      method: 'model',
      reason: modelReason(criterion),
      citation: carryCitation(criterion),
      field_refs: [],
      order_index: index,
    });
    if (status === 'needs_review') {
      missingData.push({
        criterionLabel: criterion.label,
        fieldRefs: [],
        question: 'This criterion needs a human review; the profile does not answer it.',
      });
    }
  });

  return { inserts, missingData };
}
