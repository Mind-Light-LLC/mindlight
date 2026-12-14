/**
 * Remove orphaned framing headers whose body items were all stripped during
 * answer verification.
 *
 * Kept separate from `verifyTurn.ts` so the verifier remains within its
 * module-size budget. Pure; zero I/O; zero `any`.
 */

type FramingEntry = {
  segment: { text: string };
  keys: string[];
  framingOnly?: boolean;
};

const LEAD_IN_RE =
  /^(?:Here(?:'s| is| are)|Below|In short|To summarize|Summary|Short answer|Quick answer|Next steps?)\b/i;

/** A short "Here's ..." lead-in. Its body is the sentences that follow, not the line itself. */
export function isShortLeadIn(text: string): boolean {
  const stripped = text.replace(/^[#*\-\s]+|[#*\s]+$/g, '').trim();
  const words = stripped.split(/\s+/).filter((word) => word.length > 0);
  return words.length > 0 && words.length <= 16 && LEAD_IN_RE.test(stripped);
}

/** True when an uncited short segment ends with a colon like a list/section lead-in. */
export function isBareColonFraming(text: string): boolean {
  const stripped = text.replace(/^[#*\-\s]+|[#*\s]+$/g, '').trim();
  if (!stripped.endsWith(':')) return false;
  const words = stripped.split(/\s+/).filter((w) => w.length > 0);
  return words.length > 0 && words.length <= 16;
}

function isFramingEntry(entry: FramingEntry): boolean {
  if (entry.framingOnly) return true;
  return entry.keys.length === 0 && isBareColonFraming(entry.segment.text);
}

/**
 * Drop any framing entry (`framingOnly` or bare trailing-colon uncited header)
 * when there is NO body after it before the next framing colon header or the
 * end of `entries`. When `requireCitedBody` is set, an uncited next step does
 * not count: a lead-in whose cited sentences were stripped is dropped too.
 */
export function stripOrphanFramingEntries<T extends FramingEntry>(
  entries: ReadonlyArray<T>,
  options?: { requireCitedBody?: boolean },
): T[] {
  if (entries.length === 0) return [];
  const requireCited = options?.requireCitedBody === true;
  const prepared = requireCited
    ? entries.map((entry) =>
        entry.keys.length === 0 && isShortLeadIn(entry.segment.text)
          ? { ...entry, framingOnly: true }
          : entry,
      )
    : entries;
  const result: T[] = [];
  for (let i = 0; i < prepared.length; i += 1) {
    const entry = prepared[i];
    if (!isFramingEntry(entry)) {
      result.push(entry);
      continue;
    }
    let hasBody = false;
    for (let j = i + 1; j < prepared.length; j += 1) {
      const next = prepared[j];
      if (!isFramingEntry(next)) {
        if (!requireCited || next.keys.length > 0) {
          hasBody = true;
          break;
        }
        continue;
      }
      if (isBareColonFraming(next.segment.text)) {
        break;
      }
    }
    if (hasBody) result.push(entry);
  }
  return result;
}
