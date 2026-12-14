import { isValidNavigateTarget } from '../../lam/catalog/targets/navigation';
import type { PhilCitation } from '@/types/philEnvelope';

/**
 * Citation -> workspace navigation + provenance grouping (Slice A + B of the
 * response-evidence UX, .claude/plans/2026-06-23-phil-response-evidence-ux).
 *
 * `navTargetForCitation` maps a typed citation to the dashboard address that
 * shows its source row, then CHECKS that address against the same closed
 * navigate catalog the LAM executor uses. `citationSourceGroup` is the
 * plain-language source label ("your grants", "your mission ledger"). It states
 * WHERE the data came from, which the citation research found users need spelled
 * out rather than inferred from a bare chip. It is the announce label for a
 * block-citation activation.
 *
 * ── WIDENED 2026-08-18 ───────────────────────────────────────────────────────
 *
 * This resolved THREE of eighteen citation kinds. Every other kind returned
 * null, so a citation about a donation, an event, a team member, a transaction
 * or a past grant answer rendered inert while the tab holding that exact row sat
 * one click away. Evidence you cannot open is a weaker claim than evidence you
 * can, and the tabs already existed.
 *
 * ── THE CATALOG CHECK IS THE POINT ───────────────────────────────────────────
 *
 * Every proposal now passes through `isValidNavigateTarget` before it is
 * returned. This surface dispatches `navigate_mode` DIRECTLY, bypassing the LAM
 * executor, so nothing else was stopping it from pointing at a window the user
 * cannot see. That is precisely the bug that shipped on the other path:
 * `campaigns` sat in the navigate catalog while the Fundraising pill was hidden,
 * and Phil could offer to open a window nobody had.
 *
 * With the check in place, hiding a tab makes its citation pills go inert on the
 * same commit, with no edit here. `campaign` is the live proof: it proposes
 * `campaigns`, the catalog rejects it, the pill renders non-interactive.
 *
 * ── WHAT DELIBERATELY STAYS NULL ─────────────────────────────────────────────
 *
 * `ledger` used to return `home`, and that was wrong rather than merely coarse.
 * The Mission Ledger is `isWindow: false` in the surface registry, whose comment
 * says outright that Phil "can never tell someone to open the Mission Ledger
 * tab" -- it is real, writable, and has no window. Landing a reader on Home and
 * calling it their mission ledger is a wrong destination wearing a right one's
 * clothes. An inert pill is the honest answer until the ledger has a home.
 *
 * `chunk`, `user`, `sector` and `web` have no workspace row to open: a RAG hit,
 * the user's own words, the curated sector corpus, and an external URL. They
 * were never navigable and still are not.
 */

/**
 * The address a citation's source row lives at, before the catalog check.
 * Separated so the check is impossible to skip and the mapping stays readable.
 */
function proposeNavTarget(citation: PhilCitation): string | null {
  switch (citation.kind) {
    // ── Programs ──
    case 'program':
      return 'programs';
    case 'outcome':
      // Outcomes live inside the program they measure (the spine editor) since
      // 2026-08-04, and `programs:outcomes` stopped being a destination on
      // 2026-09-02, so the program list is the honest door to the record.
      return 'programs';

    // ── Grants ──
    case 'opportunity':
    case 'foundation':
      return 'grants';
    case 'past_answer':
      // A `nonprofit_knowledge_base` grant answer. The Answer Library IS the
      // window for these ("approved grant answers, reusable across
      // applications"), so this is the tightest fit on the whole map.
      return 'grants:library';

    // ── Donors ──
    case 'donation':
      // The donor workspace carries "the donor list with giving history and
      // donation records". Parent rather than `donors:today`, which is only the
      // gifts still awaiting a thank-you.
      return 'donors';

    // ── Finance ──
    case 'financial':
    case 'transaction':
      return 'financials';
    case 'grant_allocation':
      // Restricted grant spend reconciles against Fund Balances.
      return 'financials:funds';
    case 'grant':
      // A nonprofit_grants row: an award on the books lives in the Grants window.
      return 'grants';

    // ── People, events, the public profile ──
    case 'team':
      return 'team:directory';
    case 'event':
      return 'events';
    case 'nonprofit':
      // A public `nonprofits` row: this org's own listing or another org from a
      // search. Both are the Giving Map. Parent, because the citation does not
      // say which of the two it is and `discovery-map:public-profile` would
      // claim it is always ours.
      return 'discovery-map';

    // ── Proposes an address the catalog is expected to reject ──
    case 'campaign':
      // Fundraising IS the campaigns tab and it is config-hidden, so the catalog
      // rejects this and the pill goes inert. Left as a real proposal rather
      // than a hardcoded null so that unhiding the tab restores the pill with no
      // edit here.
      return 'campaigns';

    // ── No workspace row to open ──
    case 'ledger':
    case 'chunk':
    case 'user':
    case 'sector':
    case 'web':
      return null;
    default:
      return null;
  }
}

/**
 * The dashboard address that surfaces a citation's source, or null when none
 * fits OR when the address is not currently navigable. Never returns a target
 * the LAM executor would refuse.
 */
export function navTargetForCitation(citation: PhilCitation): string | null {
  const proposed = proposeNavTarget(citation);
  if (!proposed) return null;
  return isValidNavigateTarget(proposed) ? proposed : null;
}

/** Plain-language source group for the provenance summary (deduped upstream). */
export function citationSourceGroup(citation: PhilCitation): string {
  switch (citation.kind) {
    case 'program':
    case 'outcome':
      return 'your programs';
    case 'opportunity':
      return 'your grants';
    case 'foundation':
      return 'funder 990-PF records';
    case 'past_answer':
      return 'your answer library';
    case 'ledger':
      return 'your mission ledger';
    case 'chunk':
      return 'your knowledge base';
    case 'user':
      return 'what you told Phil';
    case 'sector':
      return 'curated sector guidance';
    case 'web':
      return 'the web';
    case 'donation':
      return 'your donation records';
    case 'financial':
    case 'transaction':
      return 'your finances';
    case 'grant_allocation':
      return 'your fund balances';
    case 'grant':
      return 'your grants';
    case 'team':
      return 'your team';
    case 'event':
      return 'your events';
    case 'campaign':
      return 'your campaigns';
    case 'nonprofit':
      return 'public nonprofit records';
    default:
      return 'your workspace';
  }
}
