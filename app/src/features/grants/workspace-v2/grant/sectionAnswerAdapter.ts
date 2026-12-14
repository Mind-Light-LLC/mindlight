import type { GrantSection } from '../../hooks/useGrantSections';
import { countWords } from './answers/answerModel';

export interface SectionAnswerValue {
  content: string;
  word_count: number;
}

export interface SectionQuestionValue {
  id: string;
  text: string;
  section: string;
  requirements: string | null;
  /**
   * A WORD limit, and the name is the contract: `answerModel` and the export
   * panel both read it as words. A grant section carries only `char_limit`, so
   * this stays null when the value comes from a section rather than from the
   * NOFO's own parsed questions.
   */
  word_limit: number | null;
  critical: boolean;
}

export interface GrantContentSnapshot {
  questionAnswers: unknown;
  nofoParsedQuestions: unknown;
}

/**
 * Resolve the content reviewed, locked, and exported by a grant workspace.
 * Section drafts are canonical when the application has been scaffolded. Older
 * applications without sections keep their legacy question_answers payload.
 */
export function resolveGrantContent(
  sections: GrantSection[],
  legacyQuestionAnswers: unknown,
  /**
   * The funder's parsed questions read back from the linked opportunity, for a
   * bare application. Without them the Studio derived its list from the answer
   * KEYS and showed `q_need` as a heading. Ignored once sections exist, because
   * a scaffolded grant carries every question as a section.
   */
  funderQuestions: unknown = null,
): GrantContentSnapshot {
  if (sections.length === 0) {
    return {
      questionAnswers: legacyQuestionAnswers,
      nofoParsedQuestions:
        Array.isArray(funderQuestions) && funderQuestions.length > 0 ? funderQuestions : null,
    };
  }

  const ordered = [...sections].sort((a, b) => a.order_index - b.order_index);
  const questionAnswers: Record<string, SectionAnswerValue> = {};
  const nofoParsedQuestions: SectionQuestionValue[] = [];

  for (const section of ordered) {
    const content = section.draft_content ?? '';
    questionAnswers[section.id] = {
      content,
      word_count: countWords(content),
    };
    nofoParsedQuestions.push({
      id: section.id,
      text: section.question_text?.trim() || section.title,
      section: section.title,
      requirements: section.source_context,
      // NOT section.char_limit. This field is consumed as a WORD limit by the
      // answer model, and a character cap passed here would read as roughly six
      // times more room than the funder allows. The NOFO's own parsed questions
      // are the source of a real word limit; a section carries only characters.
      word_limit: null,
      critical: false,
    });
  }

  return { questionAnswers, nofoParsedQuestions };
}
