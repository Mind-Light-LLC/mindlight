/**
 * The quiet-phase prospect reading: how many major-gift prospects a campaign has
 * identified, and how many of them have been asked.
 *
 * ── Why this is a "not tracked yet" reading and not a query ──────────────────
 *
 * There used to be a Major Donors surface holding a cultivation pipeline
 * (identify, qualify, cultivate, solicit, steward) in a component's own
 * `useState`, with no write behind it, so every prospect an org typed in was
 * gone on reload. That component was already unreachable when it was deleted as
 * dead code on 2026-07-21, and nothing replaced it: there is no prospect table,
 * no `@api` domain, and no other surface in the product that records a
 * major-gift prospect.
 *
 * What survived the deletion is the tile that used to read it, and the caller
 * handing it a literal `prospects={[]}`. That empty list is not "this org has no
 * prospects", it is "nobody asked anything", and the tile printed it as a
 * confident `0` next to `0 Solicited` on every capital campaign in the product.
 * Same defect as the `$0` lead gift and the "5 meetings set" outreach string
 * that the sibling cell removed, in the one shape that is easiest to miss: a
 * fabricated zero looks like a measurement of nothing rather than like a lie.
 *
 * So the rule this module enforces is the one the tile could not state for
 * itself: **an absent source and an empty result are different answers.** A
 * caller with nothing to read passes nothing and gets `measured: false`, which
 * renders as "Not tracked yet" beside the Board and Outreach tiles that already
 * say it. A caller that genuinely read a source and found no rows passes `[]`
 * and gets an honest measured zero. Neither one is invented.
 *
 * It is pure so the rule can be tested without a database or a render, and so
 * that whoever does build the prospect pipeline has one place to point it at.
 */

/**
 * The subset of a prospect record this model reads.
 *
 * `stage` is the cultivation stage the deleted pipeline used, kept verbatim so a
 * future source that persists those stages needs no translation layer here.
 */
export interface CampaignProspectLike {
  stage?: string | null;
}

export interface ProspectReading {
  /** False when no source was read at all, so callers never print a fake zero. */
  measured: boolean;
  /** Prospects identified for this campaign. Zero on an unmeasured reading. */
  count: number;
  /** Of those, the ones that have been asked. Zero on an unmeasured reading. */
  solicitedCount: number;
}

/**
 * Stages at which the ask has happened.
 *
 * `steward` counts. The deleted component tested `stage === 'solicit'` alone,
 * which reports a prospect who has already given as un-asked: the stage's own
 * description was "Gift received, ongoing relationship". A solicited count that
 * falls when a gift lands is worse than no count.
 */
const SOLICITED_STAGES = new Set(['solicit', 'steward']);

function normalizeStage(stage?: string | null): string {
  return (stage ?? '').trim().toLowerCase();
}

/**
 * Read the prospect pipeline for one campaign.
 *
 * `null` or `undefined` means there is no source to read, which is the state the
 * product is actually in today. An array, including an empty one, is a real
 * answer from a real source.
 */
export function readProspects(prospects?: readonly CampaignProspectLike[] | null): ProspectReading {
  if (!Array.isArray(prospects)) {
    return { measured: false, count: 0, solicitedCount: 0 };
  }

  const solicitedCount = prospects.filter((p) =>
    SOLICITED_STAGES.has(normalizeStage(p.stage)),
  ).length;

  return { measured: true, count: prospects.length, solicitedCount };
}

/**
 * What the Prospects tile shows where the number goes. An em dash on an
 * unmeasured reading, matching the Board and Outreach tiles rather than
 * inventing a fourth way to say "we do not know".
 */
export function prospectValue(reading: ProspectReading): string {
  return reading.measured ? String(reading.count) : '—';
}

/** One line under the tile saying what the number counts, or that nothing does. */
export function prospectSubvalue(reading: ProspectReading): string {
  return reading.measured ? `${reading.solicitedCount} solicited` : 'Not tracked yet';
}

/**
 * The "Top N Prospects Identified" checklist item.
 *
 * Never completes on an unmeasured reading, however the threshold is set: the
 * item is a claim about the org's work, and no unread source can make it true.
 * The item stays hand-tickable, which is how an org whose prospect list lives
 * somewhere else today still gets to mark it done.
 */
export function topProspectsIdentified(reading: ProspectReading, target = 20): boolean {
  return reading.measured && reading.count >= target;
}
