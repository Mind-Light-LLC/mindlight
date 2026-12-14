/**
 * GrantStructurePackV1 — versioned contract for ~60% grant application starter output.
 * Aligns grant-api `build-structure` and Phil `grant_draft_builder` + workspace `question_answers`.
 *
 * Section keys MUST match workspace task keys (`{category}-{index}`) when NOFO tasks exist;
 * otherwise use FALLBACK_STARTER_SECTION_KEYS.
 */

export const GRANT_STRUCTURE_PACK_VERSION = 1 as const;

export type GrantStructureSectionEntryV1 = {
  title: string;
  content: string;
  confidence?: number;
  sources_used?: string[];
};

export type GrantStructureChecklistV1 = {
  missing_inputs: string[];
  attachment_gaps: string[];
  evaluation_alignment: string[];
};

/** Workspace `question_answers` value shape per section key */
export type GrantQuestionAnswerValue = {
  content: string;
  word_count: number;
  last_saved: string;
};

export type GrantStructurePackV1 = {
  version: typeof GRANT_STRUCTURE_PACK_VERSION;
  sections: Record<string, GrantStructureSectionEntryV1>;
  checklist: GrantStructureChecklistV1;
  suggested_task_progress?: Record<string, boolean>;
};

export const FALLBACK_STARTER_SECTION_KEYS = [
  'starter-executive-summary',
  'starter-statement-of-need',
  'starter-program-design',
  'starter-goals-objectives',
] as const;

const TASK_CATEGORY_ORDER = ['narrative', 'financial', 'personnel', 'formatting', 'other'] as const;

const TASK_CATEGORY_SET = new Set<string>(TASK_CATEGORY_ORDER);

/**
 * Build ordered section keys matching GrantApplicationWorkspace `selectedTask.key` (`narrative-0`, …).
 */
export function buildExpectedSectionKeysFromApplicationTasks(
  applicationTasks: Record<string, unknown>,
): string[] {
  const keys: string[] = [];
  const seen = new Set<string>();

  const pushCategory = (cat: string) => {
    const arr = applicationTasks[cat];
    if (!Array.isArray(arr)) return;
    arr.forEach((_, idx) => {
      const k = `${cat}-${idx}`;
      if (!seen.has(k)) {
        seen.add(k);
        keys.push(k);
      }
    });
  };

  for (const cat of TASK_CATEGORY_ORDER) {
    pushCategory(cat);
  }

  for (const cat of Object.keys(applicationTasks)) {
    if (TASK_CATEGORY_SET.has(cat)) continue;
    pushCategory(cat);
  }

  return keys.length > 0 ? keys : [...FALLBACK_STARTER_SECTION_KEYS];
}

export function wordCount(text: string): number {
  return text.split(/\s+/).filter(Boolean).length;
}

/** Normalize arbitrary LLM keys to expected keys (fill missing, drop extras). */
export function normalizePackSectionsToExpectedKeys(
  rawSections: Record<string, GrantStructureSectionEntryV1> | null | undefined,
  expectedKeys: string[],
): Record<string, GrantStructureSectionEntryV1> {
  const src = rawSections && typeof rawSections === 'object' ? rawSections : {};
  const out: Record<string, GrantStructureSectionEntryV1> = {};
  for (const key of expectedKeys) {
    const entry = src[key];
    if (entry && typeof entry.content === 'string') {
      out[key] = {
        title: typeof entry.title === 'string' ? entry.title : key,
        content: entry.content,
        confidence: typeof entry.confidence === 'number' ? entry.confidence : undefined,
        sources_used: Array.isArray(entry.sources_used) ? entry.sources_used : undefined,
      };
    }
  }
  return out;
}
