import { grantsApi } from '@api';

/**
 * Standard 4-section nonprofit grant outline used when an application is opened
 * in the 3-pane drafting studio before a NOFO has been parsed.
 */
export const DEFAULT_GRANT_SECTIONS: ReadonlyArray<{
  order_index: number;
  title: string;
  question_text: string;
  page_limit: number | null;
  kind: 'narrative' | 'data_table';
  source_context: string | null;
}> = [
  {
    order_index: 1,
    title: 'Statement of need',
    question_text:
      'Describe the need your program meets and who it serves. Use your own data where you can.',
    page_limit: null,
    kind: 'narrative',
    source_context: 'default_grant_outline',
  },
  {
    order_index: 2,
    title: 'Program description',
    question_text: 'Describe your program activities, goals, and how you will measure outcomes.',
    page_limit: null,
    kind: 'narrative',
    source_context: 'default_grant_outline',
  },
  {
    order_index: 3,
    title: 'Budget',
    question_text: 'Provide a line-item project budget and explain how grant funds will be used.',
    page_limit: null,
    kind: 'data_table',
    source_context: 'default_grant_outline',
  },
  {
    order_index: 4,
    title: 'Organization background',
    question_text: 'Tell us about your organization, its history, and its leadership.',
    page_limit: null,
    kind: 'narrative',
    source_context: 'default_grant_outline',
  },
];

/**
 * Idempotently scaffold the 4 standard sections for an application that has
 * none yet, so opening the 3-pane studio never lands on an empty outline.
 */
export async function ensureDefaultGrantSections(
  applicationId: string,
  nonprofitId: string,
): Promise<boolean> {
  if (!applicationId || !nonprofitId) return false;
  const result = await grantsApi.scaffoldWorkspace({
    applicationId,
    nonprofitId,
    sections: DEFAULT_GRANT_SECTIONS.map((s) => ({ ...s })),
    milestones: [],
  });
  return result.sectionIds.length > 0;
}
