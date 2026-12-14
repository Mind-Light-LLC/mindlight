import { getQuestionAnswerValues, type PhilAskFirstQuestion } from './philAskFirstHelpers';
import { recommendedOptionIndex } from './philAskFirstDraft';
import styles from './philAskFirst.module.css';

/**
 * Selections after "Use my usual": every question still unanswered that
 * carries a usual answer (`recommended`) gets it. Questions with no usual,
 * and anything already answered, are left for the person. Nothing is sent.
 */
export function fillUsualAnswers(
  questions: ReadonlyArray<PhilAskFirstQuestion>,
  selectedByIdx: Record<number, string[]>,
  customByIdx: Record<number, string>,
): Record<number, string[]> {
  const next: Record<number, string[]> = { ...selectedByIdx };
  questions.forEach((question, idx) => {
    if (getQuestionAnswerValues(idx, selectedByIdx, customByIdx).length > 0) return;
    const recommended = recommendedOptionIndex(question);
    const option = recommended === null ? undefined : question.options[recommended];
    if (option) next[idx] = [option.label];
  });
  return next;
}

/** How many unanswered questions "Use my usual" would fill. */
export function countUsualToFill(
  questions: ReadonlyArray<PhilAskFirstQuestion>,
  selectedByIdx: Record<number, string[]>,
  customByIdx: Record<number, string>,
): number {
  return questions.reduce(
    (count, question, idx) =>
      getQuestionAnswerValues(idx, selectedByIdx, customByIdx).length === 0 &&
      recommendedOptionIndex(question) !== null
        ? count + 1
        : count,
    0,
  );
}

interface PhilAskFirstDefaultsProps {
  questions: ReadonlyArray<PhilAskFirstQuestion>;
  selectedByIdx: Record<number, string[]>;
  customByIdx: Record<number, string>;
  disabled: boolean;
  onFill: (nextSelected: Record<number, string[]>) => void;
}

/**
 * "Use my usual for the rest": fills the remaining questions that have a usual
 * answer and leaves every answer editable until the person sends. Hidden when
 * nothing is left to fill.
 */
export function PhilAskFirstDefaults({
  questions,
  selectedByIdx,
  customByIdx,
  disabled,
  onFill,
}: PhilAskFirstDefaultsProps) {
  const fillable = countUsualToFill(questions, selectedByIdx, customByIdx);
  if (fillable === 0) return null;
  return (
    <div className={styles.defaultsRow}>
      <button
        type="button"
        className={styles.defaultsButton}
        disabled={disabled}
        onClick={() => onFill(fillUsualAnswers(questions, selectedByIdx, customByIdx))}
      >
        Use my usual for the rest
      </button>
      <span className={styles.defaultsHint}>
        {fillable === 1 ? 'Fills 1 answer' : `Fills ${fillable} answers`}. You can change them
        before sending.
      </span>
    </div>
  );
}
