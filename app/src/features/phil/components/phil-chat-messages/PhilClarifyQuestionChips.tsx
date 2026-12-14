import type { PhilClarifyQuestion } from '@/types/philEnvelope';
import type { PhilUiAction } from '../../runtime/philEnvelope';
import { philAssistantMessageTextStyle } from '../../constants/philChatAssistantTypography';

interface PhilClarifyQuestionChipsProps {
  questions: PhilClarifyQuestion[];
  /**
   * Accepted and ignored: the record never asks. The open questions are asked
   * above the composer by PhilAskFirst, so every in-thread copy is a record.
   */
  interactive?: boolean;
  /** Accepted and ignored for the same reason: the record sends nothing. */
  onExecuteUiAction?: ((action: PhilUiAction) => void | Promise<void>) | null;
}

/**
 * The in-thread record of all questions Phil asked that turn in plain prose.
 * The answers themselves live in the user message that follows.
 */
export const PhilClarifyQuestionChips = ({ questions }: PhilClarifyQuestionChipsProps) => {
  if (!Array.isArray(questions) || questions.length === 0) return null;
  return (
    <div
      data-testid="phil-clarify-record"
      style={{ display: 'flex', flexDirection: 'column', gap: '0.25rem', margin: '0.25rem 0 0' }}
    >
      {questions.map((asked, idx) => (
        <p key={`${asked.header}-${idx}`} style={{ ...philAssistantMessageTextStyle, margin: 0 }}>
          {asked.question}
        </p>
      ))}
    </div>
  );
};
