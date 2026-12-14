import { getPhilModeLabel } from '../runtime/philModes';

const META_LINE =
  /^\s*(?:[-*•]+\s*)?(?:\*\*)?(?:User|Assistant|Topic|Goal|Context|Metadata)(?:\*\*)?\s*:/im;

/** Human-readable workspace tab for Phil sidebar / hover card. */
export const formatPhilModeKeyForSidebar = (modeKey: string | null | undefined): string | null => {
  const key = String(modeKey ?? '').trim();
  if (!key || key === 'phil') return null;
  return getPhilModeLabel(key);
};

const workflowTraceEntryLabel = (entry: unknown): string => {
  if (!entry || typeof entry !== 'object') return '';
  const o = entry as Record<string, unknown>;
  const v = o.detail ?? o.label ?? o.title ?? o.step ?? o.name ?? o.summary;
  return typeof v === 'string' ? v.replace(/\s+/g, ' ').trim() : '';
};

/** Last assistant message with a workflow trace, deduped labels (short list for sidebar). */
export const extractPhilWorkflowTraceLabelsFromMessages = (
  messages: unknown[] | null | undefined,
  max = 4,
): string[] => {
  if (!Array.isArray(messages) || messages.length === 0) return [];
  const lastWithTrace = [...messages].reverse().find((m) => {
    if (!m || typeof m !== 'object') return false;
    const o = m as Record<string, unknown>;
    if (o.role !== 'assistant') return false;
    return Array.isArray(o.workflowTrace) && o.workflowTrace.length > 0;
  }) as Record<string, unknown> | undefined;

  const trace = lastWithTrace?.workflowTrace;
  if (!Array.isArray(trace)) return [];

  const seen = new Set<string>();
  const out: string[] = [];
  for (const entry of trace) {
    const label = workflowTraceEntryLabel(entry);
    if (!label || seen.has(label)) continue;
    seen.add(label);
    out.push(label);
    if (out.length >= max) break;
  }
  return out;
};

const shouldSanitizeHeavy = (raw: string): boolean => {
  const t = raw.trim();
  if (t.length < 80) return false;
  if (/Interaction\s+Summary|Title\s+Brainstorming|Brainstorm/i.test(t)) return true;
  if (/\*\*User:\*\*|^\s*\*\*User:\*\*/im.test(t) && /\*\*Assistant:\*\*/im.test(t)) return true;
  if ((t.match(/\n/g) || []).length >= 4 && /\bAssistant:\b/i.test(t) && /\bUser:\b/i.test(t)) {
    return true;
  }
  return false;
};

const stripMetaHeavy = (text: string): string => {
  const lines = text.split('\n');
  const kept = lines
    .map((l) => l.trimEnd())
    .filter((line) => {
      const t = line.trim();
      if (!t) return false;
      if (/^#{1,6}\s+/.test(t)) return false;
      if (/Interaction\s+Summary|Title\s+Brainstorming/i.test(t)) return false;
      if (/^\s*[-*•]+(\s+[A-Z][^.!?]{0,80})?\s*$/.test(t) && t.length < 90) return false;
      if (META_LINE.test(t)) return false;
      return true;
    })
    .join(' ');
  return kept.replace(/\s+/g, ' ').trim();
};

const stripMarkdownNoise = (text: string): string =>
  text
    .replace(/\*\*Draft:\*\*\s*/gi, '')
    .replace(/\*Draft:\*\s*/gi, '')
    .replace(/\*{1,2}([^*]+)\*{1,2}/g, '$1');

const firstSentenceish = (text: string): string => {
  const t = text.trim();
  if (!t) return '';
  const cut = t.split(/(?<=[.!?])\s+/)[0]?.trim() || t;
  return cut.length >= 12 ? cut : t;
};

export const capPhilSidebarPreviewWords = (text: string, maxWords: number): string => {
  const words = text.replace(/\s+/g, ' ').trim().split(' ').filter(Boolean);
  if (words.length <= maxWords) return words.join(' ');
  const slice = words.slice(0, maxWords).join(' ');
  return `${slice}…`;
};

/**
 * Short, human-facing sidebar / hover preview: drops common internal “debrief” junk,
 * then caps length (~30 words ≈ “~30 tokens” in product copy).
 */
export const formatPhilConversationPreviewSnippet = (
  raw: string,
  options?: { maxWords?: number },
): string => {
  const maxWords = options?.maxWords ?? 30;
  let text = String(raw).replace(/\r\n/g, '\n').trim();
  if (!text) return '';

  if (shouldSanitizeHeavy(text)) {
    text = stripMetaHeavy(text);
    text = stripMarkdownNoise(text);
    text = firstSentenceish(text);
  } else {
    text = stripMarkdownNoise(text);
    text = text.replace(/\s+/g, ' ').trim();
  }

  return capPhilSidebarPreviewWords(text, maxWords);
};
