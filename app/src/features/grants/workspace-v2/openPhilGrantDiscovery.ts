/**
 * Opens dashboard Phil on the LIVE grant discovery lane from the Grants workspace.
 *
 * WHY THIS EXISTS, AND WHY IT IS NOT A SEARCH GRID. The Grants workspace used to
 * carry a Discovery tab that queried the `grant_opportunities` corpus. That corpus
 * could not hold the answer: private foundations publish no structured NOFOs, and
 * the scraped federal rows went stale faster than they arrived. On 2026-08-13 the
 * corpus was purged and `grant_search` was retired from the Phil router in favour
 * of `grant_live_scan`, which runs a grounded web search and applies row-level
 * cite-or-strip so every returned opportunity carries a real source URL. Discovery
 * is LIVE RETRIEVAL; the corpus is only a write-back cache of what it found.
 *
 * So the front end's job is not to render a table of rows we do not have. It is to
 * put the door to the live lane where a nonprofit is already standing when they
 * need it, which is the Grants workspace with an empty board.
 *
 * Pure outbound dispatcher: it builds a prompt and fires one `open-phil`
 * CustomEvent (the same shell handoff `openPhilGrantDraft` uses). It performs NO
 * read and NO write itself.
 *
 * No `@lib/supabaseClient`. No `any`. No em dashes.
 */

/** Read-only context passed to Phil so the scan opens already knowing the org. */
export interface GrantDiscoveryPhilSnapshot {
  nonprofitName: string | null;
}

/**
 * The prompt is ROUTING-SENSITIVE. It is not free copy, and rewording it can
 * silently send this button somewhere that cannot answer. Three constraints, each
 * one traceable to a live predicate:
 *
 *   1. It must carry an explicit live-web cue. `LIVE_SCAN_CUES` in
 *      `supabase/functions/_shared/phil/skills/grantLiveScan.io.ts` matches
 *      "scan the web" on its own terms, so the lane is claimed even if the shared
 *      discovery predicate below it ever narrows.
 *   2. It must NOT name an instantiated record. `namesExistingRecordNoun`
 *      (`skills/ownedRecordsIntent.ts`) stands the whole lane down on the words
 *      "application" and "submission", with no first-person requirement, because
 *      discovery reads `grant_opportunities` and cannot see
 *      `nonprofit_grant_applications` at all. That guard wraps this skill in
 *      `phil/lib/deps.ts`.
 *   3. It must NOT read as a status or pipeline question.
 *      `GRANT_READ_STATUS_INTENT_RE` in the same file stands down on "pipeline",
 *      "summarize", "which of our", "list our", "status of" and friends.
 *
 * `openPhilGrantDiscovery.test.ts` pins all three. If you change this sentence,
 * read that test's comments before you argue with it.
 */
function buildGrantDiscoveryPrompt(snapshot: GrantDiscoveryPhilSnapshot): string {
  const org = snapshot.nonprofitName?.trim() || 'our organization';
  return [
    `Scan the web for open grant opportunities that fit ${org}.`,
    `Ground it in our mission and programs, and leave out anything already tracked in Mind Light.`,
    `For each pick, give me the funder, what they fund, when it closes, and a link I can open.`,
    `Say plainly what would rule us out, and do not list anything you could not verify against a real source.`,
  ].join(' ');
}

/**
 * Dispatch the live grant discovery handoff. Returns true when the event was
 * dispatched (a browser context), false otherwise (SSR / tests without a window),
 * so the caller can stay honest rather than imply a scan started.
 *
 * @param snapshot read-only org context for the prompt.
 */
export function openPhilGrantDiscovery(snapshot: GrantDiscoveryPhilSnapshot): boolean {
  if (typeof window === 'undefined') return false;
  window.dispatchEvent(
    new CustomEvent('open-phil', {
      detail: {
        prompt: buildGrantDiscoveryPrompt(snapshot),
        modeKey: 'grants',
        submitImmediately: true,
        sourceContext: {
          grantsWorkspaceDiscovery: {
            assistantIntent: 'grant_live_scan',
            snapshot: { nonprofitName: snapshot.nonprofitName },
          },
        },
      },
    }),
  );
  return true;
}
