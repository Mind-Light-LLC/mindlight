import { describe, it, expect, vi, afterEach } from 'vitest';
import { openPhilGrantDiscovery } from './openPhilGrantDiscovery';

/**
 * These are ROUTING tests wearing a prompt test's clothes.
 *
 * The button is only worth having if the sentence it sends actually reaches
 * `grant_live_scan`. That skill lives in Deno under
 * `supabase/functions/_shared/phil/`, so vitest cannot import its predicates
 * directly; the vocabulary below is therefore restated here, each entry with the
 * source that owns it. If one of those source lists changes, this file is the
 * thing that has to be re-read, and that is the point: a silent reword of the
 * prompt is how this button would come to open Phil and get a generic answer.
 *
 *   LIVE_SCAN_CUES        skills/grantLiveScan.io.ts
 *   EXISTING_RECORD_NOUNS skills/ownedRecordsIntent.ts   (guard: namesExistingRecordNoun)
 *   OWNED_RECORD_NOUNS    skills/ownedRecordsIntent.ts   (guard: matchesOwnedRecordsIntent)
 *   read/status enumeration  phil/lib/deps.ts            (GRANT_READ_STATUS_INTENT_RE)
 *
 * All three guards wrap the live lane via `guardGrantDiscovery` in
 * `phil/lib/deps.ts`, so tripping any one of them stands the scan down and the
 * turn falls to the generic `assist` loop.
 */

/** A cue that claims the live lane on its own terms, before any other rule runs. */
const LIVE_SCAN_CUES = ['scan the web', 'search the web', 'on the web', 'search online'];

/** Nouns with no findable reading. These stand the lane down with NO "we" needed. */
const EXISTING_RECORD_NOUNS = ['application', 'submission'];

/** Owned-record nouns: with a first-person marker present, these stand it down too. */
const OWNED_RECORD_NOUNS = ['deadline', 'pipeline', 'award', 'renewal'];

/** The pinned read/status enumeration, verbatim from deps.ts. */
const GRANT_READ_STATUS_INTENT_RE =
  /\b(where (do|can|should) i|where in|read (my|our)|summar(y|ise|ize)|what(?:'s| is) happening|overdue|which of (our|my)|status of|pipeline|list (my|our)|review (my|our)|due (next|soon|this))\b/i;

/** Structurally typed so it fits the spy without importing vitest's mock generics. */
function promptFrom(spy: { mock: { calls: unknown[][] } }): string {
  const event = spy.mock.calls[0][0] as CustomEvent;
  return String(event.detail.prompt);
}

describe('openPhilGrantDiscovery', () => {
  afterEach(() => vi.restoreAllMocks());

  it('dispatches one open-phil handoff on the grants surface', () => {
    const spy = vi.spyOn(window, 'dispatchEvent');
    const ok = openPhilGrantDiscovery({ nonprofitName: 'All Peoples Community Center' });

    expect(ok).toBe(true);
    expect(spy).toHaveBeenCalledTimes(1);
    const event = spy.mock.calls[0][0] as CustomEvent;
    expect(event.type).toBe('open-phil');
    expect(event.detail.modeKey).toBe('grants');
    expect(event.detail.submitImmediately).toBe(true);
    expect(event.detail.sourceContext.grantsWorkspaceDiscovery.assistantIntent).toBe(
      'grant_live_scan',
    );
    expect(promptFrom(spy)).toContain('All Peoples Community Center');
  });

  it('carries an explicit live-web cue, so the live lane is claimed outright', () => {
    const spy = vi.spyOn(window, 'dispatchEvent');
    openPhilGrantDiscovery({ nonprofitName: 'Helping Hands' });
    const prompt = promptFrom(spy).toLowerCase();

    expect(LIVE_SCAN_CUES.some((cue) => prompt.includes(cue))).toBe(true);
    // The cue branch also needs a discovery noun beside it.
    expect(prompt).toContain('grant');
  });

  it('names no instantiated record, which would stand the scan down entirely', () => {
    // Discovery reads `grant_opportunities` and has NO access to
    // `nonprofit_grant_applications`, so `namesExistingRecordNoun` refuses these
    // words with no first-person requirement at all. This is the guard the
    // sibling `openPhilGrantDraft` prompt deliberately trips (it wants `assist`),
    // which is exactly why the two prompts cannot be merged.
    const spy = vi.spyOn(window, 'dispatchEvent');
    openPhilGrantDiscovery({ nonprofitName: 'Helping Hands' });
    const prompt = promptFrom(spy).toLowerCase();

    for (const noun of EXISTING_RECORD_NOUNS) expect(prompt).not.toContain(noun);
    for (const noun of OWNED_RECORD_NOUNS) expect(prompt).not.toContain(noun);
  });

  it('does not read as a pipeline or status question', () => {
    const spy = vi.spyOn(window, 'dispatchEvent');
    openPhilGrantDiscovery({ nonprofitName: 'Helping Hands' });

    expect(GRANT_READ_STATUS_INTENT_RE.test(promptFrom(spy))).toBe(false);
  });

  it('asks for a verifiable source rather than a list, per honest framing', () => {
    const spy = vi.spyOn(window, 'dispatchEvent');
    openPhilGrantDiscovery({ nonprofitName: null });
    const prompt = promptFrom(spy);

    expect(prompt).toMatch(/link i can open/i);
    expect(prompt).toMatch(/could not verify/i);
    // No org name still produces a usable sentence.
    expect(prompt).toContain('our organization');
  });

  it('returns false without a window (SSR/test) so the caller can be honest', () => {
    const original = globalThis.window;
    // @ts-expect-error force the no-window branch
    delete globalThis.window;
    try {
      expect(openPhilGrantDiscovery({ nonprofitName: 'Helping Hands' })).toBe(false);
    } finally {
      globalThis.window = original;
    }
  });
});
