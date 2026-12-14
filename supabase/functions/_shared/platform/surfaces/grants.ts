/**
 * Grants surfaces (Edge / Deno runtime).
 *
 * Two levels of address exist in the product and they are not the same shape:
 *
 *   1. PORTFOLIO sub-tabs are real deep-link targets (`grants:applications`,
 *      `grants:library`, ...), mirroring `portfolioNavModel.ts`.
 *   2. APPLICATION STAGES are not. `grants:<id>` addresses one application by
 *      id, so the six stages inside it (`grantStageModel.ts` GRANT_STAGES) have
 *      no `tab:subTab` address of their own. They are recorded here under the
 *      synthetic prefix `grants:application:` with `navigable: false`: Phil can
 *      describe the Submit and Export stage and say what governs it, without
 *      claiming it can send anyone straight there.
 *
 * Write levels are carried over UNCHANGED from `PHIL_FEATURE_ACCESS.grants` so
 * this registry can be proven equivalent to the shipping enforcement table
 * before anything is rewired onto it. Grants is the only product area that was
 * already fully specified, which is why it is the reference shape for the rest.
 *
 * `requiredTier` marks the writes the Standard plan cannot use: starting an
 * application, the AI writer, and submitting (tier manifest `grants.canApply`,
 * `grants.canUseAIWriter`). Recording an award stays open on every plan.
 *
 * Stage labels follow the product exactly ("Submit and Export", "Review and
 * Approval"): plain domain words, renamed only where they confuse.
 */

import { surface, type PlatformSurface } from '../surfaceTypes.ts';

export const GRANTS_SURFACES: readonly PlatformSurface[] = [
  surface('grants', {
    label: 'Grants',
    line: 'Grant pipeline: applications by stage with deadlines, NOFO eligibility checks on uploaded guidelines, LOI and narrative drafting, and award tracking.',
    visible: true,
    navigable: true,
    read: 'full',
    // The award-tracking half of this surface's own line, added 2026-09-04.
    // Both are `confirm` and neither may be delegated to an autonomy level:
    // one asserts a grant was WON, the other says which program a funder's
    // money pays for, and both are statements about restricted funds.
    writes: [
      { action: 'record_awarded_grant', level: 'confirm', executor: 'world_model' },
      { action: 'propose_grant_allocation', level: 'confirm', executor: 'world_model' },
    ],
  }),

  // ── Portfolio sub-tabs (real deep-link targets) ────────────────────────
  surface('grants:applications', {
    label: 'Trail',
    line: 'The board of grants in motion: every application by stage, with deadlines and the trail of what happened.',
    visible: true,
    navigable: true,
    read: 'full',
    writes: [
      {
        action: 'grant-create',
        level: 'confirm',
        executor: 'assistant_action',
        requiredTier: 'plus',
      },
      { action: 'grant-save-to-workspace', level: 'approve', executor: 'assistant_action' },
      { action: 'grant_outcome', level: 'confirm', executor: 'edge_action' },
    ],
  }),
  surface('grants:library', {
    label: 'Answer Library',
    line: "Approved grant answers, reusable across applications. Every approved answer writes to the organization's knowledge base.",
    visible: true,
    navigable: true,
    read: 'full',
    writes: [],
  }),
  surface('grants:playbooks', {
    label: 'Playbooks',
    line: 'Grant-writing playbooks the drafting tools draw on.',
    visible: true,
    navigable: true,
    read: 'full',
    writes: [],
  }),
  surface('grants:approvals', {
    label: 'Approvals',
    line: 'Who signed off on which grant, and when.',
    visible: true,
    navigable: true,
    read: 'full',
    writes: [],
  }),
  surface('grants:audit', {
    label: 'Audit Log',
    line: 'The immutable record of grant activity across the organization.',
    visible: true,
    navigable: true,
    read: 'full',
    writes: [],
  }),

  // ── Application stages (describable, not addressable) ──────────────────
  surface('grants:application:requirements', {
    label: 'Requirements',
    line: 'What the funder asks for on this application, extracted from the uploaded NOFO.',
    visible: true,
    navigable: false,
    read: 'full',
    writes: [],
  }),
  surface('grants:application:eligibility', {
    label: 'Eligibility',
    line: 'Whether the organization qualifies for this opportunity, checked against the guidelines.',
    visible: true,
    navigable: false,
    read: 'full',
    writes: [],
  }),
  surface('grants:application:draft', {
    label: 'Draft',
    line: 'The narrative answers for this application, with citation coverage and reviewer readiness.',
    visible: true,
    navigable: false,
    read: 'full',
    writes: [{ action: 'grant_draft', level: 'confirm', executor: 'skill', requiredTier: 'plus' }],
  }),
  surface('grants:application:review', {
    label: 'Review and Approval',
    line: 'Human sign-off on the draft. Each reviewer role appends one immutable row to the approval chain.',
    visible: true,
    navigable: false,
    read: 'full',
    writes: [
      { action: 'grant_approve', level: 'confirm', executor: 'edge_action' },
      { action: 'grant_approval', level: 'confirm', executor: 'edge_action' },
    ],
  }),
  surface('grants:application:export', {
    label: 'Submit and Export',
    line: 'The final package, the required-documents checklist, and the submission record.',
    visible: true,
    navigable: false,
    read: 'full',
    writes: [
      { action: 'grant_submit', level: 'confirm', executor: 'edge_action', requiredTier: 'plus' },
    ],
  }),
  surface('grants:application:audit', {
    label: 'Audit',
    line: 'The activity record for this one application.',
    visible: true,
    navigable: false,
    read: 'full',
    writes: [],
  }),
];
