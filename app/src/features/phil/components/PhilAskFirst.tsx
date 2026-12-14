import React from 'react';
import type { PhilCreationDraft } from '@/types/philEnvelope';
import type { PhilUiAction } from '../runtime/philEnvelope';
import {
  ASK_FIRST_PLACEHOLDER,
  buildCombinedAskFirstPrompt,
  computeOptionSelectionOutcome,
  detectAskFirstDateTimeMode,
  getQuestionAnswerValues,
  resolveAskFirstAccent,
  resolveCustomEnterAction,
  singleQuestionHint,
  type PhilAskFirstQuestion,
} from './philAskFirstHelpers';
import {
  applyDateTimeAnswer,
  resolveAskFirstTurnVisuals,
  useAskFirstNumberKeys,
  useAskFirstTurnState,
} from './philAskFirstDraft';
import {
  PhilAskFirstCarouselFooter,
  PhilAskFirstCarouselHeader,
  PhilAskFirstOptions,
} from './PhilAskFirstChrome';
import { PhilAskFirstDefaults } from './PhilAskFirstDefaults';
import { PhilCreationDraftCard } from './PhilCreationDraftCard';
import styles from './philAskFirst.module.css';

export { ASK_FIRST_PLACEHOLDER, resolveAskFirstAccent, type PhilAskFirstQuestion };

interface PhilAskFirstProps {
  /** All upfront questions Phil needs answered in this turn (1 to 6). */
  questions?: ReadonlyArray<PhilAskFirstQuestion>;
  /** Backward-compatible single-question prop for existing callers and tests. */
  question?: PhilAskFirstQuestion;
  /** Deprecated: kept optional for caller compatibility. */
  laterCount?: number;
  /** Active domain/workspace key (e.g. 'grants', 'financials') for accent coloring. */
  domainRoom?: string | null;
  /** Phil is still working, so answers wait. */
  disabled?: boolean;
  /** The composer: a number key picks an answer while it is empty. */
  composerRef?: React.RefObject<HTMLTextAreaElement | null>;
  onExecuteUiAction?: ((action: PhilUiAction) => void | Promise<void>) | null;
  /** The record this turn is drafting; shown live under the questions when present. */
  creationDraft?: PhilCreationDraft | null;
}

/**
 * Ask-first: renders clarifying questions above the composer in the active
 * domain's workspaceAccent. Single-question single-select retains instant
 * 1-tap and number-key submit; multi-question turns render as a 1-question
 * stepped carousel with auto-advance and submit in `Header: value` format.
 */
export function PhilAskFirst({
  questions,
  question,
  domainRoom = null,
  disabled = false,
  composerRef,
  onExecuteUiAction,
  creationDraft = null,
}: PhilAskFirstProps) {
  const resolvedQuestions = React.useMemo<ReadonlyArray<PhilAskFirstQuestion>>(() => {
    if (questions && questions.length > 0) return questions;
    return question ? [question] : [];
  }, [questions, question]);

  const rootRef = React.useRef<HTMLDivElement | null>(null);
  const { state, setState, setActiveIndex, submitPrompt } = useAskFirstTurnState(
    resolvedQuestions,
    disabled,
    onExecuteUiAction,
  );
  const { used, activeIndex, selectedByIdx, customByIdx, dateByIdx, timeByIdx } = state;

  const total = resolvedQuestions.length;
  const safeIndex = total > 0 ? Math.min(activeIndex, total - 1) : 0;
  const activeQuestion = resolvedQuestions[safeIndex];
  const isCarousel = total > 1;
  const isBatchMode = isCarousel || Boolean(resolvedQuestions[0]?.multiSelect);

  const submitWithState = React.useCallback(
    (nextSelected: Record<number, string[]>, nextCustom: Record<number, string>) => {
      const prompt = buildCombinedAskFirstPrompt(resolvedQuestions, nextSelected, nextCustom);
      if (prompt) submitPrompt(prompt);
    },
    [resolvedQuestions, submitPrompt],
  );

  const handleOptionSelect = React.useCallback(
    (qIdx: number, label: string, isMulti: boolean) => {
      const target = resolvedQuestions[qIdx];
      if (disabled || used || !target) return;
      if (!isBatchMode) {
        submitPrompt(`${target.header}: ${label}`);
        return;
      }
      const outcome = computeOptionSelectionOutcome({
        qIdx,
        label,
        isMulti,
        isCarousel,
        resolvedQuestions,
        selectedByIdx,
        customByIdx,
      });
      setState((prev) => ({
        ...prev,
        selectedByIdx: outcome.nextSelected,
        activeIndex: outcome.nextActiveIndex ?? prev.activeIndex,
      }));
      if (outcome.nextActiveIndex === null && outcome.shouldSubmit) {
        submitWithState(outcome.nextSelected, customByIdx);
      }
    },
    [
      disabled,
      used,
      resolvedQuestions,
      isBatchMode,
      isCarousel,
      selectedByIdx,
      customByIdx,
      setState,
      submitPrompt,
      submitWithState,
    ],
  );

  useAskFirstNumberKeys({
    enabled: !used && !disabled && Boolean(onExecuteUiAction),
    activeQuestion,
    safeIndex,
    rootRef,
    composerRef,
    onSelect: handleOptionSelect,
  });

  if (used || !onExecuteUiAction || !activeQuestion) return null;

  const isMulti = Boolean(activeQuestion.multiSelect);
  const selected = selectedByIdx[safeIndex] ?? [];
  const customValue = customByIdx[safeIndex] ?? '';
  const showCustom = activeQuestion.allowCustom !== false;
  const isStepAnswered = (idx: number) =>
    getQuestionAnswerValues(idx, selectedByIdx, customByIdx).length > 0;
  const answeredCount = resolvedQuestions.filter((_q, idx) => isStepAnswered(idx)).length;

  const handleCustomEnter = () => {
    const action = resolveCustomEnterAction({
      isBatchMode,
      isCarousel,
      safeIndex,
      total,
      header: activeQuestion.header,
      customValue,
      answeredCount,
      isStepAnswered,
    });
    if (!action) return;
    if (action.kind === 'prompt') submitPrompt(action.prompt);
    else if (action.kind === 'step') setActiveIndex(action.index);
    else submitWithState(selectedByIdx, customByIdx);
  };

  const handleUseUsual = (nextSelected: Record<number, string[]>) => {
    const firstOpen = resolvedQuestions.findIndex(
      (_q, idx) => getQuestionAnswerValues(idx, nextSelected, customByIdx).length === 0,
    );
    setState((prev) => ({
      ...prev,
      selectedByIdx: nextSelected,
      activeIndex: firstOpen >= 0 ? firstOpen : prev.activeIndex,
    }));
  };

  const { why, liveDraft, rootStyle } = resolveAskFirstTurnVisuals({
    activeQuestion,
    creationDraft,
    resolvedQuestions,
    selectedByIdx,
    customByIdx,
    safeIndex,
    domainRoom,
  });
  const dateTimeMode = detectAskFirstDateTimeMode(activeQuestion);
  const pickedDate = dateByIdx[safeIndex] ?? '';
  const pickedTime = timeByIdx[safeIndex] ?? '';

  return (
    <div ref={rootRef} className={styles.askFirst} style={rootStyle} data-testid="phil-ask-first">
      {isCarousel ? (
        <PhilAskFirstCarouselHeader
          questions={resolvedQuestions}
          activeIndex={safeIndex}
          disabled={disabled}
          isStepAnswered={isStepAnswered}
          onSelectStep={setActiveIndex}
        />
      ) : null}

      <div className={styles.questionBlock} role={isCarousel ? 'tabpanel' : undefined}>
        <div className={styles.questionHeaderRow}>
          <p className={styles.question}>{activeQuestion.question}</p>
          {isMulti ? <span className={styles.multiHint}>Select any</span> : null}
        </div>
        {why ? <p className={styles.why}>{why}</p> : null}

        <PhilAskFirstOptions
          question={activeQuestion}
          selected={selected}
          disabled={disabled}
          isBatchMode={isBatchMode}
          onPick={(label) => handleOptionSelect(safeIndex, label, isMulti)}
        />

        {dateTimeMode ? (
          <div className={styles.customRow} data-testid="phil-ask-first-datetime">
            {dateTimeMode === 'date' || dateTimeMode === 'datetime' ? (
              <input
                type="date"
                className={styles.customInput}
                disabled={disabled}
                value={pickedDate}
                aria-label={`Date for ${activeQuestion.question}`}
                onChange={(e) =>
                  setState((prev) =>
                    applyDateTimeAnswer(prev, safeIndex, e.target.value, pickedTime),
                  )
                }
              />
            ) : null}
            {dateTimeMode === 'time' || dateTimeMode === 'datetime' ? (
              <input
                type="time"
                className={styles.customInput}
                disabled={disabled}
                value={pickedTime}
                aria-label={`Time for ${activeQuestion.question}`}
                onChange={(e) =>
                  setState((prev) =>
                    applyDateTimeAnswer(prev, safeIndex, pickedDate, e.target.value),
                  )
                }
              />
            ) : null}
          </div>
        ) : null}

        {showCustom ? (
          <div className={styles.customRow}>
            <input
              type="text"
              className={styles.customInput}
              disabled={disabled}
              value={customValue}
              placeholder={
                isBatchMode ? 'Other / Type your own...' : 'Other / Type your own answer'
              }
              aria-label={`Custom answer for ${activeQuestion.question}`}
              onChange={(e) =>
                setState((prev) => ({
                  ...prev,
                  customByIdx: { ...prev.customByIdx, [safeIndex]: e.target.value },
                }))
              }
              onKeyDown={(e) => {
                if (e.key !== 'Enter') return;
                e.preventDefault();
                handleCustomEnter();
              }}
            />
            {!isBatchMode ? (
              <button
                type="button"
                className={styles.customSendButton}
                disabled={disabled || !customValue.trim()}
                onClick={() => submitPrompt(`${activeQuestion.header}: ${customValue.trim()}`)}
              >
                Send
              </button>
            ) : null}
          </div>
        ) : null}
      </div>

      {isCarousel ? (
        <PhilAskFirstDefaults
          questions={resolvedQuestions}
          selectedByIdx={selectedByIdx}
          customByIdx={customByIdx}
          disabled={disabled}
          onFill={handleUseUsual}
        />
      ) : null}

      {isCarousel ? (
        <PhilAskFirstCarouselFooter
          activeIndex={safeIndex}
          total={total}
          answeredCount={answeredCount}
          disabled={disabled}
          onBack={() => setActiveIndex((prev) => Math.max(0, prev - 1))}
          onNext={() => setActiveIndex((prev) => Math.min(total - 1, prev + 1))}
          onSubmit={() => submitWithState(selectedByIdx, customByIdx)}
        />
      ) : isBatchMode ? (
        <div className={styles.batchFooter}>
          <p className={styles.hint}>Select all that apply, then send your answer.</p>
          <button
            type="button"
            className={styles.submitBatchButton}
            disabled={disabled || answeredCount === 0}
            onClick={() => submitWithState(selectedByIdx, customByIdx)}
          >
            Send answers
          </button>
        </div>
      ) : (
        <p className={styles.hint}>{singleQuestionHint((activeQuestion.options ?? []).length)}</p>
      )}

      {liveDraft ? <PhilCreationDraftCard draft={liveDraft} /> : null}
    </div>
  );
}
