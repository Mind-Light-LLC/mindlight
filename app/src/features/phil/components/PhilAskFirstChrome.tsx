import React from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import type { PhilAskFirstQuestion } from './philAskFirstHelpers';
import { recommendedOptionIndex } from './philAskFirstDraft';
import styles from './philAskFirst.module.css';

interface CarouselHeaderProps {
  questions: ReadonlyArray<PhilAskFirstQuestion>;
  activeIndex: number;
  disabled: boolean;
  isStepAnswered: (idx: number) => boolean;
  onSelectStep: (idx: number) => void;
}

export function PhilAskFirstCarouselHeader({
  questions,
  activeIndex,
  disabled,
  isStepAnswered,
  onSelectStep,
}: CarouselHeaderProps) {
  const dotRefs = React.useRef<Array<HTMLButtonElement | null>>([]);
  const total = questions.length;

  const handleStepKeyDown = (event: React.KeyboardEvent<HTMLButtonElement>, idx: number) => {
    let nextIdx: number | null = null;
    if (event.key === 'ArrowRight') nextIdx = (idx + 1) % total;
    else if (event.key === 'ArrowLeft') nextIdx = (idx - 1 + total) % total;
    else if (event.key === 'Home') nextIdx = 0;
    else if (event.key === 'End') nextIdx = total - 1;
    if (nextIdx === null) return;
    event.preventDefault();
    onSelectStep(nextIdx);
    dotRefs.current[nextIdx]?.focus();
  };

  return (
    <div className={styles.carouselHeader}>
      <span className={styles.stepCounter} aria-live="polite">
        {activeIndex + 1} of {total}
      </span>
      <div className={styles.stepDots} role="tablist" aria-label="Clarifying questions">
        {questions.map((q, idx) => {
          const isActive = idx === activeIndex;
          const answered = isStepAnswered(idx);
          const pipClass = isActive ? styles.stepDotActive : answered ? styles.stepDotAnswered : '';
          return (
            <button
              key={`${q.header}-${idx}`}
              ref={(el) => {
                dotRefs.current[idx] = el;
              }}
              type="button"
              role="tab"
              aria-selected={isActive}
              aria-label={`Question ${idx + 1} of ${total}: ${q.question}`}
              tabIndex={isActive ? 0 : -1}
              disabled={disabled}
              className={styles.stepDotButton}
              onClick={() => onSelectStep(idx)}
              onKeyDown={(e) => handleStepKeyDown(e, idx)}
            >
              <span className={`${styles.stepDotPip} ${pipClass}`} aria-hidden="true" />
            </button>
          );
        })}
      </div>
    </div>
  );
}

interface CarouselFooterProps {
  activeIndex: number;
  total: number;
  answeredCount: number;
  disabled: boolean;
  onBack: () => void;
  onNext: () => void;
  onSubmit: () => void;
}

export function PhilAskFirstCarouselFooter({
  activeIndex,
  total,
  answeredCount,
  disabled,
  onBack,
  onNext,
  onSubmit,
}: CarouselFooterProps) {
  return (
    <div className={styles.carouselFooter}>
      <div className={styles.navControls}>
        <button
          type="button"
          className={styles.navButton}
          disabled={disabled || activeIndex === 0}
          onClick={onBack}
        >
          <ChevronLeft size={14} strokeWidth={2.2} aria-hidden="true" />
          <span>Back</span>
        </button>
        <button
          type="button"
          className={styles.navButton}
          disabled={disabled || activeIndex >= total - 1}
          onClick={onNext}
        >
          <span>Next</span>
          <ChevronRight size={14} strokeWidth={2.2} aria-hidden="true" />
        </button>
      </div>
      <button
        type="button"
        className={styles.submitBatchButton}
        disabled={disabled || answeredCount === 0}
        onClick={onSubmit}
      >
        Send answers
      </button>
    </div>
  );
}

interface OptionsProps {
  question: PhilAskFirstQuestion;
  selected: ReadonlyArray<string>;
  disabled: boolean;
  isBatchMode: boolean;
  onPick: (label: string) => void;
}

/** The numbered answers to one question; the recommended one carries a Suggested tag. */
export function PhilAskFirstOptions({
  question,
  selected,
  disabled,
  isBatchMode,
  onPick,
}: OptionsProps) {
  const options = question.options ?? [];
  if (options.length === 0) return null;
  const recommended = recommendedOptionIndex(question);
  return (
    <div role="group" aria-label={question.question} className={styles.options}>
      {options.map((option, optIdx) => {
        const isSelected = selected.includes(option.label);
        return (
          <button
            key={option.label}
            type="button"
            className={`${styles.option} ${isSelected ? styles.optionSelected : ''}`}
            disabled={disabled}
            aria-pressed={isBatchMode ? isSelected : undefined}
            aria-keyshortcuts={String(optIdx + 1)}
            onClick={() => onPick(option.label)}
          >
            <span
              className={`${styles.key} ${isSelected ? styles.keySelected : ''}`}
              aria-hidden="true"
            >
              {isBatchMode && isSelected ? '✓' : optIdx + 1}
            </span>
            <span className={styles.label}>{option.label}</span>
            {optIdx === recommended ? <span className={styles.suggestedTag}>Suggested</span> : null}
            {option.description ? (
              <span className={styles.detail}>{option.description}</span>
            ) : null}
          </button>
        );
      })}
    </div>
  );
}
