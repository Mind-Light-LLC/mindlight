import { useEffect, useState } from 'react';
import { grantsApi } from '@api';
import { countWords } from '../grant/answers/answerModel';

export interface CanonicalSectionDraftEntry {
  content: string;
  word_count: number;
}

interface RawCanonicalSectionRow {
  id?: unknown;
  order_index?: unknown;
  draft_content?: unknown;
}

/** True when a snapshot entry carries non-empty answer text or structured data. */
export function hasNonEmptySnapshotValue(value: unknown): boolean {
  if (value === null || value === undefined) return false;
  if (typeof value === 'string') return value.trim().length > 0;
  if (typeof value === 'number') return Number.isFinite(value);
  if (typeof value === 'boolean') return true;
  if (Array.isArray(value)) return value.length > 0;
  if (typeof value === 'object') {
    const obj = value as Record<string, unknown>;
    if ('content' in obj) {
      return typeof obj.content === 'string' && obj.content.trim().length > 0;
    }
    return Object.keys(obj).length > 0;
  }
  return false;
}

/** Count non-empty answered entries in a merged answers snapshot. */
export function countAnsweredSnapshotEntries(snapshot: Record<string, unknown> | null): number {
  if (!snapshot || typeof snapshot !== 'object' || Array.isArray(snapshot)) return 0;
  return Object.values(snapshot).filter(hasNonEmptySnapshotValue).length;
}

/**
 * Merge canonical `grant_application_sections` drafts into a `questionAnswers`
 * snapshot without overwriting non-empty caller-supplied entries.
 */
export function mergeCanonicalSectionSnapshot(
  questionAnswers: unknown,
  sectionDrafts: Record<string, CanonicalSectionDraftEntry>,
): Record<string, unknown> | null {
  const hasPlainInput =
    questionAnswers !== null &&
    typeof questionAnswers === 'object' &&
    !Array.isArray(questionAnswers);
  const merged: Record<string, unknown> = hasPlainInput
    ? { ...(questionAnswers as Record<string, unknown>) }
    : {};

  for (const [sectionId, entry] of Object.entries(sectionDrafts)) {
    if (!hasNonEmptySnapshotValue(merged[sectionId])) {
      merged[sectionId] = entry;
    }
  }

  if (Object.keys(merged).length === 0) {
    return hasPlainInput ? merged : null;
  }
  return merged;
}

export function useCanonicalSectionSnapshot(applicationId: string | null | undefined): {
  sectionDrafts: Record<string, CanonicalSectionDraftEntry>;
} {
  const [sectionDrafts, setSectionDrafts] = useState<Record<string, CanonicalSectionDraftEntry>>(
    {},
  );

  useEffect(() => {
    let active = true;
    const appId = typeof applicationId === 'string' ? applicationId.trim() : '';
    const listSectionsFn = (
      grantsApi as {
        listSections?: (id: string) => Promise<{ data: unknown; error: unknown }>;
      }
    )?.listSections;

    if (!appId || typeof listSectionsFn !== 'function') {
      setSectionDrafts((prev) => (Object.keys(prev).length === 0 ? prev : {}));
      return undefined;
    }

    void listSectionsFn(appId)
      .then((res) => {
        if (!active) return;
        if (!res || res.error || !Array.isArray(res.data)) {
          setSectionDrafts((prev) => (Object.keys(prev).length === 0 ? prev : {}));
          return;
        }
        const ordered = [...(res.data as RawCanonicalSectionRow[])].sort((a, b) => {
          const left = typeof a.order_index === 'number' ? a.order_index : 0;
          const right = typeof b.order_index === 'number' ? b.order_index : 0;
          return left - right;
        });
        const next: Record<string, CanonicalSectionDraftEntry> = {};
        for (const row of ordered) {
          const id = typeof row.id === 'string' ? row.id.trim() : '';
          const draft = typeof row.draft_content === 'string' ? row.draft_content : '';
          if (!id || draft.trim().length === 0) continue;
          next[id] = {
            content: draft,
            word_count: countWords(draft),
          };
        }
        setSectionDrafts((prev) =>
          Object.keys(prev).length === 0 && Object.keys(next).length === 0 ? prev : next,
        );
      })
      .catch(() => {
        if (active) {
          setSectionDrafts((prev) => (Object.keys(prev).length === 0 ? prev : {}));
        }
      });

    return () => {
      active = false;
    };
  }, [applicationId]);

  return { sectionDrafts };
}
