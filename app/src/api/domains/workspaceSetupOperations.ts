/**
 * ═══════════════════════════════════════════════════════════════════════════
 * OPERATIONS RUNG — QUALIFICATION PREDICATE AND THE THREE EXITS
 * ═══════════════════════════════════════════════════════════════════════════
 *
 * The third onboarding stage, for organizations that move physical goods: food
 * banks, pantries, distribution orgs. Mirrors migration
 * `20260806021930_setup_operations_rung.sql`, which is where the rung is
 * actually seeded. This module exists so the RULE is auditable in one readable
 * place instead of only as a keyword array buried in SQL, and so it can be
 * unit-tested against real org and program names with no database.
 *
 * THREE TIERS. Tier 1 reads the organization's own name and mission; tiers 2 and
 * 3 read its programs. Tier 1 is the one that is readable at provision time, and
 * that difference is why the migration carries two seed paths rather than one.
 *
 * Two constraints from the LA Regional Food Bank call shape everything here.
 *
 * 1. ASK THE HUMAN ARRANGEMENT, NEVER THE VENDOR. Their development lead could
 *    not name their own warehouse system; he called it "the Microsoft division".
 *    A rung that says "connect NetSuite" dead-ends on almost everyone. A rung
 *    that asks how goods move in and out, and who tracks it, is answerable by
 *    anyone and yields org knowledge either way. So the rung's cost is
 *    `owner_knowledge`, never `credential`, which is what makes it render as
 *    prose plus reply chips rather than a card with a Connect button.
 *
 * 2. WE HAVE ZERO WAREHOUSE OR ERP ADAPTERS. Verified 2026-08-05 across
 *    `supabase/functions/_shared/adapters/`: 14 adapters, all donor CRM,
 *    accounting or banking. Nothing for NetSuite, Dynamics, Primarius, Ceres,
 *    Link2Feed or MealConnect. So no exit here promises a connection. When an
 *    org names a system, the honest outcome is that we record the name as demand
 *    telemetry and say so.
 */

import type { WorkspaceSetupStatus } from './workspaceSetupTypes';

/** Step key and position, mirroring the migration. 45 sits after finance, before donor CRM. */
export const OPERATIONS_STEP_KEY = 'operations_tracking';
export const OPERATIONS_SORT_INDEX = 45;

/**
 * The organization's own identity fields.
 *
 * NTEE and category classification are NOT here, and their absence is the whole
 * finding. Introspected against live prod 2026-08-06: BOTH food banks on the
 * system have a null `ntee_code`. One of them sits in `nonprofits.category`
 * "Community Services", the same bucket as the demo org and a community center;
 * the other in "General". Qualifying by classification would have missed both
 * cases this rung exists for.
 */
export interface OperationsOrgSignal {
  readonly name: string | null;
  readonly mission_statement: string | null;
  readonly description: string | null;
}

/**
 * The fields the program tiers read.
 */
export interface OperationsProgramSignal {
  readonly name: string | null;
  readonly category: string | null;
  readonly description: string | null;
}

/**
 * Tier 1, matched against the ORGANIZATION'S OWN NAME.
 *
 * Unambiguous org-level phrases only. There is deliberately no bare `food` here:
 * a "Food Justice Education" advocacy nonprofit would qualify for a warehouse
 * rung it has no use for.
 *
 * This tier is why there are two seed paths. A name exists at INSERT, unlike
 * programs, so an org called "Community Food Bank" gets the rung the moment it
 * is provisioned rather than waiting for programs it has not created yet.
 */
export const OPERATIONS_ORG_NAME_SIGNALS: readonly string[] = [
  'food bank',
  'food pantry',
  'feeding ',
  'hunger',
  'pantry',
];

/**
 * Tier 1b, matched against the org's MISSION and DESCRIPTION.
 *
 * A strictly narrower list than the name one, and the asymmetry is the same
 * lesson as the program tiers one level up. Measured on all 5 live orgs:
 * applying the full name list to mission text selects LA Regional Food Bank on
 * "To mobilize resources to alleviate hunger in Los Angeles County", which is
 * precisely the sentence an anti-hunger ADVOCACY org writes while owning no
 * warehouse. So `hunger` and `feeding ` stay name-only, and prose sees only
 * phrases that name a physical facility.
 *
 * Honest measurement: this changes NOTHING on today's data, because both food
 * banks already match on name. It is kept because it cannot describe pure
 * advocacy, so it is free recall for an org like "Second Harvest" whose
 * description mentions the food bank it operates.
 */
export const OPERATIONS_ORG_PROSE_SIGNALS: readonly string[] = [
  'food bank',
  'food pantry',
  'food distribution',
  'pantry',
];

/**
 * Tier 2, broad signals, matched against the program LABEL only (name plus category).
 *
 * These are diagnostic in a short curated title and noisy inside free prose, and
 * that is measured rather than assumed. Stars is a youth education nonprofit. Its
 * "Wellness" program is DESCRIBED as "exercise, and food programs. In 2024:
 * 35,100 lbs of food distributed and 7,240 balanced meals & snacks for students."
 * Each of `food`, `distribut` and `meal` selects Stars when descriptions are
 * scanned, and selects only the food bank when they are not.
 *
 * `mobile` is deliberately absent from both lists: it matches the demo org's
 * "Watts Mobile Health Clinic" in every position.
 */
export const OPERATIONS_BROAD_SIGNALS: readonly string[] = [
  'food',
  'meal',
  'pantry',
  'distribution',
  'diaper',
  'clothing',
  'furniture',
  'commodity',
];

/**
 * Tier 3, phrase signals, matched against program name, category AND description.
 *
 * These cannot plausibly describe a program that does not move goods, so letting
 * them reach the description buys recall at no measured cost: a food bank whose
 * program is named "Client Choice" but described as groceries off warehouse
 * shelves still qualifies.
 */
export const OPERATIONS_PHRASE_SIGNALS: readonly string[] = [
  'food bank',
  'food pantry',
  'food distribution',
  'food rescue',
  'food drive',
  'meals on wheels',
  'brown bag',
  'grocer',
  'warehouse',
  'cold storage',
  'pallet',
  'fresh produce',
  'supply drive',
  'diaper bank',
  'clothing closet',
  'hunger relief',
];

function joinLower(parts: readonly (string | null)[]): string {
  return parts
    .map((part) => part ?? '')
    .join(' ')
    .toLowerCase();
}

/** True when one program signals physical goods movement (tiers 2 and 3). */
export function programSignalsPhysicalGoods(program: OperationsProgramSignal): boolean {
  const label = joinLower([program.name, program.category]);
  if (OPERATIONS_BROAD_SIGNALS.some((signal) => label.includes(signal))) return true;

  const fullText = joinLower([program.name, program.category, program.description]);
  return OPERATIONS_PHRASE_SIGNALS.some((signal) => fullText.includes(signal));
}

/**
 * True when the organization's own identity signals physical goods (tier 1).
 *
 * Separated out because this is the half that is readable at provision time, and
 * therefore the half the `nonprofits` INSERT path calls.
 */
export function orgIdentitySignalsPhysicalGoods(org: OperationsOrgSignal): boolean {
  const name = joinLower([org.name]);
  if (OPERATIONS_ORG_NAME_SIGNALS.some((signal) => name.includes(signal))) return true;

  const prose = joinLower([org.mission_statement, org.description]);
  return OPERATIONS_ORG_PROSE_SIGNALS.some((signal) => prose.includes(signal));
}

/**
 * True when the organization qualifies for the operations rung.
 *
 * Either the org's own identity says so, or one of its programs does. One match
 * is enough: a food bank that also runs benefits enrollment is still a food
 * bank, and an org whose only goods program is small still has the tracking
 * question this rung asks.
 *
 * The two halves are seeded by different paths, for a reason that is a property
 * of the data flow rather than a preference. The program half is empty at
 * provision time, because the seed trigger on `nonprofits` fires when the org
 * has zero program rows, so it is unlocked by `confirm_programs` reaching
 * `done`. The identity half is readable immediately, so it is also seeded at
 * INSERT. Both route through the same idempotent seed, so an org matching both
 * gets exactly one rung.
 */
export function orgMovesPhysicalGoods(
  org: OperationsOrgSignal,
  programs: readonly OperationsProgramSignal[],
): boolean {
  return orgIdentitySignalsPhysicalGoods(org) || programs.some(programSignalsPhysicalGoods);
}

/** Which programs tripped it, for explaining the rung rather than just showing it. */
export function matchingOperationsPrograms(
  programs: readonly OperationsProgramSignal[],
): OperationsProgramSignal[] {
  return programs.filter(programSignalsPhysicalGoods);
}

/**
 * The three exits the answer routes to.
 *
 * `runs_a_system`           they named a system. We record it and connect nothing.
 * `someone_else`            a different person or team holds it. Delegation path.
 * `spreadsheets_or_nothing` no system. Candidate for our own inventory module.
 */
export type OperationsExit = 'runs_a_system' | 'someone_else' | 'spreadsheets_or_nothing';

export type OperationsAnswer =
  | { readonly exit: 'runs_a_system'; readonly systemName: string }
  | { readonly exit: 'someone_else'; readonly email: string }
  | { readonly exit: 'spreadsheets_or_nothing' };

/**
 * What gets written to `workspace_setup.detail`. Small and explicitly typed on
 * purpose: `detail` is jsonb and would happily take anything, and an untyped
 * grab bag is how a provenance field becomes a second schema nobody can read.
 *
 * Never read for authorization. This is continuity of the conversation and
 * demand telemetry, nothing else.
 */
export interface OperationsDetail {
  readonly kind: 'operations_tracking';
  readonly exit: OperationsExit;
  /**
   * The system the org named, verbatim, when they named one.
   *
   * DEMAND TELEMETRY ONLY. We have no warehouse or ERP adapter, so this is not a
   * connection target and nothing downstream should treat it as one. It is here
   * so that when twenty orgs say "Primarius" we can see that and decide, rather
   * than discovering it from a lost deal.
   */
  readonly named_system?: string;
  /** Who actually holds it, when the answer was `someone_else`. */
  readonly delegated_to_email?: string;
  /**
   * True when the org tracks goods on spreadsheets or not at all, which makes
   * them a candidate for our own inventory module.
   *
   * INTENT ONLY. This provisions nothing. `program_surface_records` is live but
   * carried zero rows as of 2026-08-06, and `inventory_catalog` is a registered
   * module type that no organization has ever instantiated.
   */
  readonly inventory_module_candidate?: boolean;
  readonly recorded_at: string;
}

export interface OperationsResolution {
  readonly status: WorkspaceSetupStatus;
  readonly detail: OperationsDetail;
}

/**
 * Map an answer to the row state it produces.
 *
 * `runs_a_system` and `spreadsheets_or_nothing` both settle the rung as `done`,
 * because the rung's cost is `owner_knowledge`: the ask was what the arrangement
 * is, and once they have said it, it is answered. Leaving it open would imply a
 * connection step that does not exist, which is exactly the dead end constraint
 * 2 above forbids.
 *
 * `someone_else` goes to `waiting`, which is the ladder's existing delegation
 * state: the selector skips `waiting` rows, so setup continues past it instead
 * of stalling, and Phil can report on it rather than re-asking the person who
 * already said they do not hold it.
 *
 * `recordedAt` is a parameter rather than a `new Date()` inside, so this stays a
 * pure function and the tests assert an exact payload.
 */
export function resolveOperationsAnswer(
  answer: OperationsAnswer,
  recordedAt: string,
): OperationsResolution {
  switch (answer.exit) {
    case 'runs_a_system':
      return {
        status: 'done',
        detail: {
          kind: 'operations_tracking',
          exit: 'runs_a_system',
          named_system: answer.systemName.trim(),
          recorded_at: recordedAt,
        },
      };
    case 'someone_else':
      return {
        status: 'waiting',
        detail: {
          kind: 'operations_tracking',
          exit: 'someone_else',
          delegated_to_email: answer.email.trim().toLowerCase(),
          recorded_at: recordedAt,
        },
      };
    case 'spreadsheets_or_nothing':
      return {
        status: 'done',
        detail: {
          kind: 'operations_tracking',
          exit: 'spreadsheets_or_nothing',
          inventory_module_candidate: true,
          recorded_at: recordedAt,
        },
      };
    default: {
      // Exhaustiveness guard: a new exit must update this switch.
      const exhaustive: never = answer;
      return exhaustive;
    }
  }
}
