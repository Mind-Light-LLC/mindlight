/**
 * @module lib/needsYou
 *
 * The pure "needs you" inbox derivations: merge and rank the sources that can
 * block a viewer, and write the one-line brief over the result. No React, no
 * fetch, no I/O, no feature imports. Pure functions over plain rows.
 *
 * WHY THESE LIVE HERE AND NOT IN `features/home`. They were written for Home and
 * sat inside it, which was correct while Home was the only caller. Phil's
 * resting brief became the second caller on 2026-09-04, and a feature may only
 * be imported through its barrel: `@features/home` exports `HomeView` first, so
 * importing one pure function from Phil pulled Home's whole component tree
 * (HomeView, the Trail spine) into Phil's graph. The bundle gate caught it as a
 * 326 KB chunk re-partition before it landed.
 *
 * A leaf with no component dependencies is the seam that lets both surfaces
 * share ONE ranking rule instead of drifting into two. The alternative was
 * duplicating the merge into Phil, which is how two inboxes start disagreeing
 * about what is urgent.
 *
 * Home still owns the SURFACES that render this (`HomeNeedsYouInbox`,
 * `HomeBriefBanner`) and Phil owns its own. Only the arithmetic is shared.
 */

/**
 * Exactly what the two callers consume, nothing speculative. The `*Input` types
 * and the row shapes only the internals use stay unexported: the knip ratchet
 * counts an unused type export as dead code, and a barrel that re-exports
 * everything "in case" is how that number climbs without anyone choosing it.
 */
export {
  deriveNeedsYouItems,
  toPhilApprovalInboxRow,
  type NeedsYouItem,
  type NeedsYouSource,
  type DeadlineItem,
  type SuggestedEditItem,
  type PhilTaskInboxRow,
  type TeammateTaskItem,
} from './needsYouInbox';

export { deriveHomeBrief, type HomeBrief } from './homeBrief';
