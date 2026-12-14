/**
 * Canonicalize a spoken skill call-out inside a dictated transcript.
 *
 * "run my donor thank-you skill" should reach phil carrying the skill's
 * canonical label, so the registry's keyword routing lands on the skill the
 * user created rather than on a paraphrase the recognizer produced. Matching
 * is deliberately conservative (spec decision 2): exact normalized equality,
 * or similarity at or above `CONFIDENT_SIMILARITY` with a unique winner by
 * `WINNER_MARGIN`. Anything weaker returns the transcript untouched, and
 * phil's own routing remains the fallback.
 *
 * Pure and deterministic; no React, no side effects.
 */

export type VoiceSkillCandidate = { name: string; label: string };

export type CanonicalizeResult = {
  /** The transcript, with the matched phrase replaced by the canonical label. */
  text: string;
  /** The winning skill's `name`, or null when no confident match was found. */
  matchedSkillName: string | null;
};

const CONFIDENT_SIMILARITY = 0.85;
const WINNER_MARGIN = 0.15;

const normalize = (value: string): string =>
  value
    .toLowerCase()
    .replace(/[_\-./,:;!?'"()]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

/** Two-row Levenshtein distance; inputs are short normalized phrases. */
const levenshtein = (a: string, b: string): number => {
  if (a === b) return 0;
  if (!a.length) return b.length;
  if (!b.length) return a.length;
  let previous = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i += 1) {
    const current = [i];
    for (let j = 1; j <= b.length; j += 1) {
      const substitution = previous[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1);
      current[j] = Math.min(previous[j] + 1, current[j - 1] + 1, substitution);
    }
    previous = current;
  }
  return previous[b.length];
};

const similarity = (a: string, b: string): number => {
  if (a === b) return 1;
  const longest = Math.max(a.length, b.length);
  if (longest === 0) return 1;
  return 1 - levenshtein(a, b) / longest;
};

type SkillMatch = { score: number; start: number; end: number; skill: VoiceSkillCandidate };

/** Best n-gram window of the transcript for one candidate skill. */
const bestMatchForSkill = (
  tokens: readonly string[],
  skill: VoiceSkillCandidate,
): SkillMatch | null => {
  const normalizedLabel = normalize(skill.label);
  const targets = [normalizedLabel, normalize(skill.name)].filter(Boolean);
  if (!targets.length) return null;
  const labelTokenCount = Math.max(1, normalizedLabel.split(' ').length);
  // Window sizes around the label's token count, plus 1: a single spoken
  // token (e.g. "donor_thank_you") can normalize to a multi-word phrase.
  const sizes = new Set([
    1,
    Math.max(1, labelTokenCount - 1),
    labelTokenCount,
    labelTokenCount + 1,
  ]);

  let best: SkillMatch | null = null;
  for (const size of sizes) {
    for (let start = 0; start + size <= tokens.length; start += 1) {
      const phrase = normalize(tokens.slice(start, start + size).join(' '));
      if (!phrase) continue;
      for (const target of targets) {
        const score = similarity(phrase, target);
        if (!best || score > best.score) best = { score, start, end: start + size, skill };
      }
    }
  }
  return best;
};

export function canonicalizeSkillCallout(
  transcript: string,
  skills: ReadonlyArray<VoiceSkillCandidate>,
): CanonicalizeResult {
  const untouched: CanonicalizeResult = { text: transcript, matchedSkillName: null };
  const tokens = transcript.split(/\s+/).filter(Boolean);
  if (!tokens.length || !skills.length) return untouched;

  const matches = skills
    .map((skill) => bestMatchForSkill(tokens, skill))
    .filter((match): match is SkillMatch => match !== null)
    .sort((a, b) => b.score - a.score);

  const winner = matches[0];
  if (!winner || winner.score < CONFIDENT_SIMILARITY) return untouched;
  const runnerUp = matches.find((match) => match.skill.name !== winner.skill.name);
  if (runnerUp && winner.score - runnerUp.score < WINNER_MARGIN) return untouched;

  const rewritten = [
    ...tokens.slice(0, winner.start),
    winner.skill.label,
    ...tokens.slice(winner.end),
  ].join(' ');
  return { text: rewritten, matchedSkillName: winner.skill.name };
}
