/**
 * Org voice profile: pure parse + prompt directive assembly (Edge / Deno runtime).
 *
 * `nonprofit_voice_profile` has existed since the mission ledger shipped, is
 * populated at onboarding by `mission-ledger-bootstrapper` and refined by
 * `phil-voice-intake`, and carries the single most valuable thing a drafting skill
 * can be told: how this organization actually writes. Until this module, NO
 * drafting skill read it. `appeal_draft`, `stewardship_draft` and `campaign_draft`
 * each composed in a generic nonprofit register and the profile only reached the
 * model if retrieval happened to surface its indexed chunk, which is not a
 * guarantee and is not a parameter.
 *
 * Per the `<x>.io.ts` pattern this module has NO I/O, NO provider, NO DB, NO `any`.
 * It owns:
 *   - `OrgVoice`, the bounded in-memory shape of the profile,
 *   - `parseOrgVoice`, which reads the LIVE row shape (verified against production
 *     2026-08-26: `do_examples` / `dont_examples` are arrays of
 *     `{ text, label, captured_at }` and `vocabulary_preferences` is
 *     `{ use: string[], avoid: string[] }`, NOT bare string arrays),
 *   - `formatVoiceDirective`, which renders the profile as prompt lines, and
 *     returns '' for a profile that carries nothing usable so a caller can
 *     concatenate unconditionally.
 *
 * Bounded by construction: a profile is org-authored text reaching a model prompt,
 * so every string is length-capped and every list count-capped here rather than at
 * each call site.
 *
 * No cross-runtime import. No `any`. No em dashes.
 */

/** Bounds on what one voice profile may contribute to a prompt. */
export const VOICE_CAPS = {
  /** Bound on the tone sentence. */
  toneMax: 400,
  /** Bound on the style notes paragraph. */
  styleNotesMax: 600,
  /** Max do / dont examples carried, per list. */
  maxExamples: 4,
  /** Bound on one example's text. */
  exampleMax: 300,
  /** Max preferred / avoided vocabulary terms, per list. */
  maxVocabulary: 12,
  /** Bound on one vocabulary term. */
  termMax: 60,
} as const;

/** One captured example of the org's writing, with the label the capture gave it. */
export interface VoiceExample {
  label: string | null;
  text: string;
}

/** The bounded, in-memory voice profile a drafting skill composes against. */
export interface OrgVoice {
  tone: string | null;
  styleNotes: string | null;
  doExamples: VoiceExample[];
  dontExamples: VoiceExample[];
  preferredTerms: string[];
  avoidedTerms: string[];
}

function asRecord(raw: unknown): Record<string, unknown> | null {
  return typeof raw === 'object' && raw !== null && !Array.isArray(raw)
    ? (raw as Record<string, unknown>)
    : null;
}

/** Bound a string to a max length without an ellipsis character. Pure. */
function boundText(value: string, max: number): string {
  const trimmed = value.trim();
  return trimmed.length > max ? trimmed.slice(0, max) : trimmed;
}

/** A trimmed, bounded string, or null when the value is not usable text. */
function boundedStringOrNull(value: unknown, max: number): string | null {
  if (typeof value !== 'string') return null;
  const bounded = boundText(value, max);
  return bounded.length > 0 ? bounded : null;
}

/**
 * Parse one example list. Tolerates BOTH live shapes: the captured object form
 * (`{ text, label }`) and a bare string, because the column is jsonb and a hand
 * written row is not obliged to match what the extractor writes.
 */
function parseExamples(raw: unknown): VoiceExample[] {
  if (!Array.isArray(raw)) return [];
  const out: VoiceExample[] = [];
  for (const entry of raw) {
    if (out.length >= VOICE_CAPS.maxExamples) break;
    if (typeof entry === 'string') {
      const text = boundedStringOrNull(entry, VOICE_CAPS.exampleMax);
      if (text) out.push({ label: null, text });
      continue;
    }
    const row = asRecord(entry);
    if (!row) continue;
    const text = boundedStringOrNull(row.text, VOICE_CAPS.exampleMax);
    if (!text) continue;
    out.push({ label: boundedStringOrNull(row.label, VOICE_CAPS.termMax), text });
  }
  return out;
}

/** Parse one vocabulary list into bounded terms. Pure. */
function parseTerms(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  const out: string[] = [];
  for (const entry of raw) {
    if (out.length >= VOICE_CAPS.maxVocabulary) break;
    const term = boundedStringOrNull(entry, VOICE_CAPS.termMax);
    if (term) out.push(term);
  }
  return out;
}

/**
 * Parse a `nonprofit_voice_profile` row into a bounded `OrgVoice`. Returns `null`
 * when the row is absent or carries nothing usable, so a caller can treat "no
 * profile" and "an empty profile" identically. Pure; never throws.
 */
export function parseOrgVoice(raw: unknown): OrgVoice | null {
  const row = asRecord(raw);
  if (!row) return null;

  const vocabulary = asRecord(row.vocabulary_preferences);
  const voice: OrgVoice = {
    tone: boundedStringOrNull(row.tone, VOICE_CAPS.toneMax),
    styleNotes: boundedStringOrNull(row.style_notes, VOICE_CAPS.styleNotesMax),
    doExamples: parseExamples(row.do_examples),
    dontExamples: parseExamples(row.dont_examples),
    preferredTerms: parseTerms(vocabulary?.use),
    avoidedTerms: parseTerms(vocabulary?.avoid),
  };

  return hasVoice(voice) ? voice : null;
}

/** True when the profile carries at least one usable directive. Pure. */
export function hasVoice(voice: OrgVoice | null): boolean {
  if (!voice) return false;
  return (
    voice.tone !== null ||
    voice.styleNotes !== null ||
    voice.doExamples.length > 0 ||
    voice.dontExamples.length > 0 ||
    voice.preferredTerms.length > 0 ||
    voice.avoidedTerms.length > 0
  );
}

/**
 * Render the profile as prompt lines a drafting skill appends to its system
 * message. Returns '' when there is no usable profile, so callers concatenate
 * unconditionally and a voice-less org composes exactly as it did before.
 *
 * The examples are labelled as VOICE samples explicitly. Without that framing a
 * model treats a do-example's content as a fact about the org and repeats its
 * numbers, which would launder an old captured figure into a new appeal and defeat
 * the cite-or-strip discipline the caller runs afterwards.
 */
export function formatVoiceDirective(voice: OrgVoice | null): string {
  if (!hasVoice(voice) || !voice) return '';

  const lines: string[] = ["Write in THIS organization's established voice, described below."];

  if (voice.tone) lines.push(`Tone: ${voice.tone}`);
  if (voice.styleNotes) lines.push(`Style: ${voice.styleNotes}`);

  if (voice.preferredTerms.length > 0) {
    lines.push(`Prefer these words: ${voice.preferredTerms.join(', ')}.`);
  }
  if (voice.avoidedTerms.length > 0) {
    lines.push(`Never use these words: ${voice.avoidedTerms.join(', ')}.`);
  }

  if (voice.doExamples.length > 0) {
    lines.push(
      'Samples of how this organization writes. Match their CADENCE and REGISTER only. ' +
        'They are not facts about the organization and their specifics must not be reused:',
    );
    for (const example of voice.doExamples) {
      lines.push(example.label ? `  (${example.label}) ${example.text}` : `  ${example.text}`);
    }
  }

  if (voice.dontExamples.length > 0) {
    lines.push('Phrasings this organization rejects. Do not write anything like these:');
    for (const example of voice.dontExamples) {
      lines.push(example.label ? `  (${example.label}) ${example.text}` : `  ${example.text}`);
    }
  }

  return lines.join('\n');
}
