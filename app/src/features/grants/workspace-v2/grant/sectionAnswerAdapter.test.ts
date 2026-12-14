import { describe, expect, it } from 'vitest';
import type { GrantSection } from '../../hooks/useGrantSections';
import { resolveGrantContent } from './sectionAnswerAdapter';

function section(overrides: Partial<GrantSection>): GrantSection {
  return {
    id: 'section-1',
    application_id: 'application-1',
    nonprofit_id: 'nonprofit-1',
    order_index: 0,
    title: 'Program narrative',
    question_text: 'Describe the program.',
    draft_content: '',
    page_limit: null,
    word_limit: 250,
    kind: 'narrative',
    status: 'not_started',
    source_context: null,
    approved_by: null,
    approved_at: null,
    created_at: '2026-07-16T00:00:00.000Z',
    updated_at: '2026-07-16T00:00:00.000Z',
    ...overrides,
  };
}

describe('resolveGrantContent', () => {
  it('uses ordered section drafts as the review and export snapshot', () => {
    const result = resolveGrantContent(
      [
        section({ id: 'second', order_index: 2, title: 'Budget', question_text: null }),
        section({
          id: 'first',
          order_index: 1,
          draft_content: 'We serve rural families.',
          source_context: 'Prioritize measurable outcomes.',
        }),
      ],
      { legacy: 'stale answer' },
    );

    expect(result.questionAnswers).toEqual({
      first: { content: 'We serve rural families.', word_count: 4 },
      second: { content: '', word_count: 0 },
    });
    expect(result.nofoParsedQuestions).toEqual([
      expect.objectContaining({
        id: 'first',
        text: 'Describe the program.',
        requirements: 'Prioritize measurable outcomes.',
      }),
      expect.objectContaining({ id: 'second', text: 'Budget' }),
    ]);
  });

  it('keeps legacy answers for applications that have no scaffolded sections', () => {
    const legacy = { question: { content: 'Existing answer' } };
    expect(resolveGrantContent([], legacy)).toEqual({
      questionAnswers: legacy,
      nofoParsedQuestions: null,
    });
  });

  it('hands a bare application the funder questions read back from its opportunity', () => {
    // Without this the Studio derived its list from the answer KEYS and showed
    // `q_need` as a heading. An empty read stays null so the fallback is honest.
    const legacy = { q_need: { content: 'Existing answer' } };
    const funder = [{ id: 'q_need', text: 'Describe the community need.' }];
    expect(resolveGrantContent([], legacy, funder).nofoParsedQuestions).toBe(funder);
    expect(resolveGrantContent([], legacy, []).nofoParsedQuestions).toBeNull();
  });

  it('ignores funder questions once sections exist, because sections are canonical', () => {
    const funder = [{ id: 'q_need', text: 'Describe the community need.' }];
    const result = resolveGrantContent([section({ id: 'first', order_index: 1 })], null, funder);
    expect(result.nofoParsedQuestions).toEqual([expect.objectContaining({ id: 'first' })]);
  });
});
