/**
 * Phil build_card golden eval fixtures (Edge / Deno runtime).
 *
 * Three pure data fixtures the Deno suite consumes (no `phil:eval` runner rewire;
 * that is out of scope per the story), mirroring `strategizeGoldenCases.ts`:
 *   - `buildFormCard`: a "create an intake form" request plus a scripted provider
 *     reply returning a structural form card (blank fields, no factual claim),
 *     expecting a `completed` envelope carrying one `form` card and no citation.
 *   - `buildCardWithActions`: a "build a card for ..." request plus a scripted
 *     reply whose card carries a LAM `TaskActionV1`, expecting a `completed`
 *     envelope whose card carries the action (which is NOT executed by emitting the
 *     card; it stays a governed LAM proposal).
 *   - `abstainOnNonCardRequest`: a general question ("what does our org do") whose
 *     intent the predicate rejects, expecting the turn NOT to route to build_card.
 *
 * Each fixture carries the inbound `message`, the `session`, the scripted provider
 * reply (so the suite needs no live LLM), the `expectedStatus`, and the expected
 * card assertions. Pure data; no I/O, no provider, no DB, no `any`. No em dashes.
 */

import type { SkillMessage, SkillSession } from './types.ts';
import type { TaskActionV1 } from '../../lam/lamTaskActionTypes.ts';
import { TASK_ACTION_SCHEMA_VERSION } from '../../lam/taskActionVersion.ts';

/** One pure build_card golden fixture. */
export interface BuildCardGoldenCase {
  name: string;
  message: SkillMessage;
  session: SkillSession;
  /** The raw provider reply text (strict JSON `{ cards: [...] }`) the fake returns. */
  scriptedReply: string;
  /** Expected terminal envelope status. */
  expectedStatus: 'completed' | 'abstained';
  /** Whether build_card is expected to handle the turn at all (false = routes elsewhere). */
  expectedRoutesToBuildCard: boolean;
  /** Expected number of emitted cards (when build_card handles the turn). */
  expectedCardCount: number;
  /** Expected kind of the first emitted card, when present. */
  expectedFirstKind?: string;
  /** Whether the first emitted card is expected to carry >= 1 LAM action. */
  expectedFirstHasAction?: boolean;
}

const NONPROFIT_ID = 'np-build-card-golden';
const SESSION: SkillSession = {
  id: 'build-card-session-1',
  nonprofitId: NONPROFIT_ID,
  channel: 'web',
};

function message(text: string): SkillMessage {
  return {
    userId: 'user-build-card-golden',
    nonprofitId: NONPROFIT_ID,
    channel: 'web',
    sessionToken: 'tok-build-card-golden',
    text,
    receivedAt: new Date(0).toISOString(),
  };
}

// ─── Fixture 1: a structural intake form card ────────────────────────────────

/**
 * A scripted reply returning a STRUCTURAL form card: blank fields, no summary, no
 * pre-filled values, so it asserts NO factual claim and needs NO citation. It
 * survives validation as-is.
 */
const FORM_REPLY = JSON.stringify({
  cards: [
    {
      kind: 'form',
      title: 'Volunteer intake form',
      fields: [
        { key: 'full_name', label: 'Full name', type: 'text', required: true },
        { key: 'email', label: 'Email', type: 'text', required: true },
        {
          key: 'availability',
          label: 'Availability',
          type: 'select',
          options: ['Weekdays', 'Weekends'],
        },
        { key: 'notes', label: 'Notes', type: 'textarea' },
      ],
    },
  ],
});

/** Build-a-form golden case: a card-building intent yields a completed structural form card. */
export const buildFormCard: BuildCardGoldenCase = {
  name: 'buildFormCard',
  message: message('create an intake form to collect volunteer information'),
  session: SESSION,
  scriptedReply: FORM_REPLY,
  expectedStatus: 'completed',
  expectedRoutesToBuildCard: true,
  expectedCardCount: 1,
  expectedFirstKind: 'form',
  expectedFirstHasAction: false,
};

// ─── Fixture 2: a card carrying a governed LAM action ────────────────────────

/** A read-only LAM action (navigate) the card carries; emitting the card does NOT run it. */
const CARD_ACTION: TaskActionV1 = {
  taskActionVersion: TASK_ACTION_SCHEMA_VERSION,
  stepIndex: 0,
  intent: 'Open the volunteer signups page',
  actionKind: 'navigate',
  target: 'volunteers',
  args: {},
  risk: 'read_only',
};

/**
 * A scripted reply whose card is a CTA carrying a LAM action. The card is a
 * proposal: the action rides along as a governed LAM `TaskActionV1` executed
 * through the existing approval path, never by emitting the card.
 */
const ACTION_REPLY = JSON.stringify({
  cards: [
    {
      kind: 'cta',
      title: 'Review volunteer signups',
      actions: [CARD_ACTION],
    },
  ],
});

/** Build-a-card-with-actions golden case: the card carries a governed LAM action. */
export const buildCardWithActions: BuildCardGoldenCase = {
  name: 'buildCardWithActions',
  message: message('build a card for reviewing volunteer signups'),
  session: SESSION,
  scriptedReply: ACTION_REPLY,
  expectedStatus: 'completed',
  expectedRoutesToBuildCard: true,
  expectedCardCount: 1,
  expectedFirstKind: 'cta',
  expectedFirstHasAction: true,
};

// ─── Fixture 3: a non-card request routes elsewhere ──────────────────────────

/**
 * A general question whose intent the predicate rejects (no card-building phrase).
 * build_card stands down; the turn routes to a more general skill (assist in
 * production). The scripted reply is never reached.
 */
const NON_CARD_REPLY = JSON.stringify({ cards: [] });

/** Non-card-request golden case: build_card does not handle the turn. */
export const abstainOnNonCardRequest: BuildCardGoldenCase = {
  name: 'abstainOnNonCardRequest',
  message: message('what does our organization do'),
  session: SESSION,
  scriptedReply: NON_CARD_REPLY,
  expectedStatus: 'abstained',
  expectedRoutesToBuildCard: false,
  expectedCardCount: 0,
};

/** All build_card golden cases, for a suite that iterates them. */
export const BUILD_CARD_GOLDEN_CASES: readonly BuildCardGoldenCase[] = [
  buildFormCard,
  buildCardWithActions,
  abstainOnNonCardRequest,
];
