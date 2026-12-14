import type { NeedsYouItem } from './needsYouInbox';

/**
 * Pure derivation of the Home "What needs your attention" brief.
 *
 * This is the DETERMINISTIC, honest brief for the current slice: it counts the
 * already-merged "Needs you" inbox items by source and states them plainly with
 * the viewer's role. It is NOT a Phil/LLM call and never fabricates a number.
 * A Phil-authored brief can replace `deriveHomeBrief` later behind the same
 * shape; until then the counts come only from the wired inbox.
 *
 * Honest framing: when nothing is pending the brief says so plainly. Counts are
 * read straight from the inbox items (deadlines, teammate-posted work, Phil
 * tasks, suggested edits); no tier, payment, or partnership signal is read.
 */

export interface DeriveHomeBriefInput {
  /** The already-ranked inbox items (output of `deriveNeedsYouItems`). */
  items: NeedsYouItem[];
  /** Viewer role for an honest, personalized lead-in; null when unknown. */
  role?: string | null;
  /** True while the inbox sources are still loading; suppresses a false "all clear". */
  loading?: boolean;
}

export interface HomeBrief {
  /** One-line headline summarizing what needs the viewer, already humanized. */
  headline: string;
  /** True when nothing is pending (drives a calm, plain "all clear" tone). */
  allClear: boolean;
  /** Per-source counts, for callers that want to render chips instead of prose. */
  counts: {
    /**
     * Phil-drafted actions blocking on the viewer. Added 2026-09-04 with the
     * prose clause below: `deriveNeedsYouItems` gained the `approval` source
     * (SOURCE_PRIORITY 0) without this function following it, so an
     * approvals-only inbox counted a non-zero `total`, skipped the all-clear
     * branch, and then built its headline from an EMPTY `parts` array. That is
     * the exact state one staged Phil action produces, and `joinParts([])`
     * renders it as "you have  and undefined." It never reached a user only
     * because nothing mounts this brief yet.
     */
    approvals: number;
    /**
     * The subset of `approvals` whose route names THIS viewer. Added 2026-09-04
     * with the clause below. Until then the headline said "waiting on your
     * approval" about the whole ORG's queue, which was measurably false: of the
     * four items pending in production, all four were routed to one person, so
     * the sentence was wrong for every other member of that team.
     */
    approvalsForViewer: number;
    deadlines: number;
    teammateTasks: number;
    philTasks: number;
    suggestedEdits: number;
    total: number;
  };
}

/** Map a stored role slug to a short, human label for the brief lead-in. */
const ROLE_LABEL: Record<string, string> = {
  executive_director: 'As executive director',
  admin: 'As an admin',
  development: 'On development',
  finance: 'On finance',
  program_manager: 'On programs',
  volunteer: 'As a volunteer',
};

function roleLeadIn(role: string | null | undefined): string {
  if (!role) return '';
  const label = ROLE_LABEL[role];
  return label ? `${label}, ` : '';
}

/** Pluralize a noun by count without fabricating any figure. */
function countPhrase(count: number, singular: string, plural: string): string {
  return `${count} ${count === 1 ? singular : plural}`;
}

export function deriveHomeBrief(input: DeriveHomeBriefInput): HomeBrief {
  const { items, role, loading } = input;

  const approvalItems = items.filter((item) => item.source === 'approval');
  const counts = {
    approvals: approvalItems.length,
    approvalsForViewer: approvalItems.filter((item) => item.routedToViewer === true).length,
    deadlines: items.filter((item) => item.source === 'deadline').length,
    teammateTasks: items.filter((item) => item.source === 'teammate').length,
    philTasks: items.filter((item) => item.source === 'phil_task').length,
    suggestedEdits: items.filter((item) => item.source === 'suggested_edit').length,
    total: items.length,
  };

  if (loading) {
    return { headline: 'Checking what needs your attention.', allClear: false, counts };
  }

  if (counts.total === 0) {
    return {
      headline: sentenceCase(
        `${roleLeadIn(role)}nothing needs you right now. You are all caught up.`,
      ),
      allClear: true,
      counts,
    };
  }

  // Build the prose from the parts that are actually present, in the inbox's
  // own priority order, so the headline never names an empty source.
  const parts: string[] = [];
  // "Your" is licensed ONLY by a route that names this viewer. Everything else
  // is the team's queue and is said as such, which is the difference between a
  // brief a person can act on and one they learn to ignore.
  if (counts.approvalsForViewer > 0) {
    parts.push(
      countPhrase(
        counts.approvalsForViewer,
        'action waiting on your approval',
        'actions waiting on your approval',
      ),
    );
  }
  const approvalsElsewhere = counts.approvals - counts.approvalsForViewer;
  if (approvalsElsewhere > 0) {
    parts.push(
      countPhrase(approvalsElsewhere, 'action waiting on the team', 'actions waiting on the team'),
    );
  }
  if (counts.deadlines > 0) {
    parts.push(countPhrase(counts.deadlines, 'deadline ahead', 'deadlines ahead'));
  }
  if (counts.teammateTasks > 0) {
    parts.push(countPhrase(counts.teammateTasks, 'task from a teammate', 'tasks from teammates'));
  }
  if (counts.philTasks > 0) {
    parts.push(countPhrase(counts.philTasks, 'open Phil task', 'open Phil tasks'));
  }
  if (counts.suggestedEdits > 0) {
    parts.push(
      countPhrase(counts.suggestedEdits, 'suggested edit to review', 'suggested edits to review'),
    );
  }

  return {
    headline: sentenceCase(`${roleLeadIn(role)}you have ${joinParts(parts)}.`),
    allClear: false,
    counts,
  };
}

/**
 * Capitalize the first letter. With no role lead-in the sentence started with
 * "you have", and it rendered lowercase on Phil's resting panel (2026-10-09).
 */
function sentenceCase(text: string): string {
  return text.length === 0 ? text : `${text[0].toUpperCase()}${text.slice(1)}`;
}

/** Join clauses as "a, b and c" without an em dash or Oxford ambiguity. */
function joinParts(parts: string[]): string {
  // Empty is unreachable while every NeedsYouSource has a clause above, which is
  // what the 2026-09-04 `approvals` fix restored. The guard stays because the
  // failure mode when a FUTURE source is added and this list is not is a
  // user-visible "you have  and undefined.", not a crash a test would catch.
  if (parts.length === 0) return 'items waiting';
  if (parts.length === 1) return parts[0];
  if (parts.length === 2) return `${parts[0]} and ${parts[1]}`;
  return `${parts.slice(0, -1).join(', ')} and ${parts[parts.length - 1]}`;
}
