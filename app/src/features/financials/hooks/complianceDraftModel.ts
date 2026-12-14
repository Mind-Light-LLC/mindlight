export type DraftFailure = 'read' | 'generate' | 'save';

export type NarrativeDraft = {
  text: string;
  timestamp: string;
  source: string;
  tone?: string;
  instruction?: string;
};

export type ComplianceDraft = {
  partIIINarrative: string;
  partIIIDrafts: NarrativeDraft[];
  _dbId?: string;
};

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

export function toComplianceDraft(value: unknown): ComplianceDraft | null {
  if (!isRecord(value)) return null;
  const narrative = value.part_iii_narrative ?? value.partIIINarrative;
  if (typeof narrative !== 'string') return null;
  const rawDrafts = value.part_iii_drafts ?? value.partIIIDrafts;
  const drafts: NarrativeDraft[] = [];
  for (const draft of Array.isArray(rawDrafts) ? rawDrafts : []) {
    if (
      !isRecord(draft) ||
      typeof draft.text !== 'string' ||
      typeof draft.timestamp !== 'string' ||
      typeof draft.source !== 'string'
    )
      continue;
    drafts.push({
      text: draft.text,
      timestamp: draft.timestamp,
      source: draft.source,
      ...(typeof draft.tone === 'string' ? { tone: draft.tone } : {}),
      ...(typeof draft.instruction === 'string' ? { instruction: draft.instruction } : {}),
    });
  }
  return { partIIINarrative: narrative, partIIIDrafts: drafts.slice(0, 10) };
}
