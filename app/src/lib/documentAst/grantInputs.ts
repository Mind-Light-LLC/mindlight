import type { AttachmentManifestItem, ParagraphBlock } from './types';

export interface NormalizedGrantQuestionRow {
  id: string;
  heading: string;
  section: string | null;
  content: string;
  answered: boolean;
  fromNofo: boolean;
  critical: boolean;
}

function strField(obj: Record<string, unknown>, ...keys: string[]): string | null {
  for (const key of keys) {
    const v = obj[key];
    if (typeof v === 'string' && v.trim().length > 0) return v.trim();
  }
  return null;
}

function titleFromSlugKey(key: string): string {
  const trimmed = key.trim();
  if (!/[_-]/.test(trimmed) || /\s/.test(trimmed)) return trimmed;
  const words = trimmed
    .replace(/^q[_-]?\d*[_-]?/i, '')
    .replace(/[_-]+/g, ' ')
    .trim();
  if (words.length === 0) return trimmed;
  return words.charAt(0).toUpperCase() + words.slice(1);
}

function readLooseAnswerContent(value: unknown): string {
  if (typeof value === 'string') return value;
  if (value && typeof value === 'object') {
    const content = (value as { content?: unknown }).content;
    return typeof content === 'string' ? content : '';
  }
  return '';
}

/** Normalize loose `questionAnswers` + `nofoParsedQuestions` JSON into ordered question rows. */
export function normalizeLooseGrantQuestions(
  questionAnswers: unknown,
  nofoParsedQuestions?: unknown,
): NormalizedGrantQuestionRow[] {
  const answerMap = new Map<string, string>();
  if (questionAnswers && typeof questionAnswers === 'object' && !Array.isArray(questionAnswers)) {
    for (const [id, val] of Object.entries(questionAnswers as Record<string, unknown>)) {
      answerMap.set(id, readLooseAnswerContent(val));
    }
  }

  const ordered: NormalizedGrantQuestionRow[] = [];
  const seenIds = new Set<string>();

  if (Array.isArray(nofoParsedQuestions)) {
    nofoParsedQuestions.forEach((entry, index) => {
      if (typeof entry === 'string') {
        const text = entry.trim();
        if (!text) return;
        const id = `q_${index}`;
        const content = answerMap.get(id) ?? '';
        seenIds.add(id);
        ordered.push({
          id,
          heading: text,
          section: null,
          content,
          answered: content.trim().length > 0,
          fromNofo: true,
          critical: false,
        });
        return;
      }
      if (!entry || typeof entry !== 'object') return;
      const obj = entry as Record<string, unknown>;
      const text = strField(obj, 'text', 'question', 'prompt');
      if (!text) return;
      const rawId = obj.id;
      const id =
        typeof rawId === 'string' && rawId.trim().length > 0
          ? rawId.trim()
          : typeof rawId === 'number'
            ? String(rawId)
            : `q_${index}`;
      const content = answerMap.get(id) ?? '';
      seenIds.add(id);
      ordered.push({
        id,
        heading: text,
        section: strField(obj, 'section', 'section_name', 'nofo_section'),
        content,
        answered: content.trim().length > 0,
        fromNofo: true,
        critical: obj.critical === true,
      });
    });
  }

  for (const [id, content] of answerMap.entries()) {
    if (seenIds.has(id)) continue;
    ordered.push({
      id,
      heading: titleFromSlugKey(id),
      section: null,
      content,
      answered: content.trim().length > 0,
      fromNofo: false,
      critical: false,
    });
  }

  return ordered;
}

/** Normalize loose `document_checklist` or `PdfAttachmentItem[]` into `AttachmentManifestItem[]`. */
export function normalizeAttachmentManifest(value: unknown): AttachmentManifestItem[] {
  if (!Array.isArray(value)) return [];
  const items: AttachmentManifestItem[] = [];
  value.forEach((entry, idx) => {
    if (typeof entry === 'string') {
      const label = entry.trim();
      if (label.length > 0) {
        items.push({ id: `att_${idx + 1}`, label, required: true, status: 'pending' });
      }
      return;
    }
    if (!entry || typeof entry !== 'object') return;
    const obj = entry as Record<string, unknown>;
    const label = strField(obj, 'label', 'document_name', 'name');
    if (!label) return;
    const status = strField(obj, 'status') ?? 'pending';
    const id = strField(obj, 'id') ?? `att_${idx + 1}`;
    items.push({
      id,
      label,
      required: obj.required !== false,
      status,
      storagePath: strField(obj, 'storagePath', 'storage_path'),
      mimeType: strField(obj, 'mimeType', 'mime_type'),
      sha256: strField(obj, 'sha256'),
    });
  });
  return items;
}

/** True when a required attachment status has not been marked complete/uploaded. */
export function isAttachmentBlocking(item: AttachmentManifestItem): boolean {
  if (!item.required) return false;
  return !/^(complete|completed|uploaded|attached|ready|done|verified)$/i.test(item.status.trim());
}

/** Split plain multi-paragraph narrative text into clean left-aligned `ParagraphBlock`s. */
export function paragraphsFromNarrative(text: string): ParagraphBlock[] {
  const chunks = text
    .split(/\n\s*\n/)
    .map((chunk) => chunk.trim())
    .filter((chunk) => chunk.length > 0);
  return chunks.map((chunk) => ({
    kind: 'paragraph',
    runs: [{ text: chunk }],
    align: 'left',
    indentLevel: 0,
  }));
}
