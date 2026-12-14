/**
 * Grant / LOI org-voice adapter (Edge / Deno runtime).
 *
 * `grant_draft` and `loi_draft` have read `nonprofit_voice_profile` since Phase 4,
 * but they rendered it themselves, inside `renderGuidanceBlock`, while
 * `appeal_draft`, `campaign_draft` and `stewardship_draft` render the same profile
 * through `orgVoice.io.ts`. Two renderers for one profile is how they drift, and
 * the grant one had already drifted in the way that matters: it emitted the org's
 * captured samples as "Prefer the organization own phrasing", with no statement
 * that they are CADENCE samples rather than facts. `formatVoiceDirective` says
 * that explicitly, because a model told to prefer a phrasing containing an old
 * number will reuse the number, which launders a stale figure into a new grant
 * answer and defeats the cite-or-strip loop that runs afterwards.
 *
 * This module is the seam. The ports keep loading `VoiceFacet` (their row mapper
 * and their tests are unchanged); this converts that facet into the shared
 * `OrgVoice` so one helper renders every drafting skill's voice.
 *
 * Both phrasing lists map onto the EXAMPLE lists rather than the vocabulary lists.
 * `voiceProfileRowToFacet` already merged captured examples and vocabulary terms
 * into one list, so the distinction is not recoverable here, and examples is the
 * conservative side: it carries the "match cadence only, do not reuse specifics"
 * fence, which is harmless applied to a bare term and load-bearing applied to a
 * sentence. Bounding comes free with it, since `VOICE_CAPS` caps what one profile
 * may contribute to a prompt and the facet lists are unbounded.
 *
 * Pure. No I/O, no provider, no DB, no `any`. No em dashes.
 */

import type { VoiceFacet } from './grantDraft.io.ts';
import {
  formatVoiceDirective,
  VOICE_CAPS,
  type OrgVoice,
  type VoiceExample,
} from './orgVoice.io.ts';

/** Wrap bare phrasings as unlabelled voice examples, bounded by `VOICE_CAPS`. */
function toExamples(phrasings: readonly string[]): VoiceExample[] {
  const out: VoiceExample[] = [];
  for (const phrasing of phrasings) {
    if (out.length >= VOICE_CAPS.maxExamples) break;
    const text = phrasing.trim().slice(0, VOICE_CAPS.exampleMax);
    if (text.length > 0) out.push({ label: null, text });
  }
  return out;
}

/**
 * Convert the port's `VoiceFacet` into the shared `OrgVoice`. Returns `null` for a
 * facet carrying nothing usable, so "no profile" and "an empty profile" behave
 * identically, exactly as `parseOrgVoice` does on the row path. Pure; never throws.
 *
 * `toneDescriptors` is a list here and one sentence there, so it is joined; the
 * facet built it by splitting a free-text `tone` on commas in the first place.
 */
export function voiceFacetToOrgVoice(facet: VoiceFacet | null): OrgVoice | null {
  if (!facet) return null;

  const tone = facet.toneDescriptors.join(', ').trim().slice(0, VOICE_CAPS.toneMax);
  const styleNotes = facet.styleNotes?.trim().slice(0, VOICE_CAPS.styleNotesMax) ?? '';
  const doExamples = toExamples(facet.preferredPhrasings);
  const dontExamples = toExamples(facet.avoidPhrasings);

  if (
    tone.length === 0 &&
    styleNotes.length === 0 &&
    doExamples.length === 0 &&
    dontExamples.length === 0
  ) {
    return null;
  }

  return {
    tone: tone.length > 0 ? tone : null,
    styleNotes: styleNotes.length > 0 ? styleNotes : null,
    doExamples,
    dontExamples,
    preferredTerms: [],
    avoidedTerms: [],
  };
}

/**
 * Render the org's voice for a grant / LOI section prompt, through the SAME helper
 * every other drafting skill uses. Returns '' when there is no usable profile, so
 * the caller concatenates unconditionally and a voice-less org drafts exactly as
 * it did before.
 */
export function renderGrantVoiceDirective(facet: VoiceFacet | null): string {
  return formatVoiceDirective(voiceFacetToOrgVoice(facet));
}
