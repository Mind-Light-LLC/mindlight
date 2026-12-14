import type { DeadlineItem, PhilTaskInboxRow, SuggestedEditItem } from '@lib/needsYou';

/**
 * Governed READ-only fetch of the server-backed "Needs you" inbox sources: the
 * org's pending Phil-suggested ledger edits, the viewer's own open Phil tasks,
 * and the two deadline kinds the Trail graph cannot carry (member tasks assigned
 * to the viewer with a due date, and the org's upcoming events). Grant deadlines
 * still derive from the already-loaded Trail graph (see `deriveHomeDeadlines`)
 * and are merged with `serverDeadlines` by the caller.
 *
 * Every read fails soft: on any error (or a missing org / viewer id) the source
 * resolves empty rather than surfacing a failure. No writes, no model loop, and
 * nothing read here depends on tier, payment, or partnership. The viewer's Phil
 * tasks are scoped to `viewerProfileId`; without it there is no honest
 * "assigned to me" filter, so that source stays empty (the whole org's tasks are
 * never listed in the viewer's inbox). The member-task + event reads are scoped
 * inside `@api` (viewer from the auth session, events by `nonprofit_id`).
 */

export interface HomeInboxSources {
  suggestedEdits: SuggestedEditItem[];
  philTasks: PhilTaskInboxRow[];
  /**
   * Member-task + event deadlines (the kinds the Trail graph cannot carry). The
   * caller concatenates these with the graph-derived grant deadlines before
   * `deriveNeedsYouItems`; it does not replace them.
   */
  serverDeadlines: DeadlineItem[];
}
