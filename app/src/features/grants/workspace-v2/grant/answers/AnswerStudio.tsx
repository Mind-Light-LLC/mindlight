import React, { useMemo, useState } from 'react';
import {
  GRANT_WORKSPACE_TOKENS as T,
  GRANT_TYPE,
  SECTION_STATUS_COLORS,
  SECTION_STATUS_SOFT,
  URGENT,
} from '../../grantWorkspaceTokens';
import { answerProgress } from '../../portfolio/statusModel';
import type { RosterRow } from '../../hooks/usePortfolioData';
import { useGroundingPillars } from '../../hooks/useGroundingPillars';
import { useAnswerDraft } from '../../hooks/useAnswerDraft';
import QuestionCard, { type InsertSignal } from './QuestionCard';
import { QuestionSwitcherBar } from './QuestionSwitcherBar';
import PillarGroundingPanel from './PillarGroundingPanel';
import CitationCoverageMeter from './CitationCoverageMeter';
import {
  readQuestionAnswers,
  readCitedEvidence,
  readNofoQuestions,
  buildQuestionList,
} from './answerModel';
import { buildCitationCoverage } from './citationCoverageModel';
import type { GroundingFact } from './groundingModel';

export interface AnswerStudioProps {
  applicationId: string;
  nonprofitId?: string | null;
  opportunityId?: string | null;
  roster?: RosterRow[];
  questionAnswers: unknown;
  citedEvidence?: unknown;
  nofoParsedQuestions?: unknown;
  writingProgress?: unknown;
}

const AnswerStudio: React.FC<AnswerStudioProps> = ({
  applicationId,
  nonprofitId = null,
  opportunityId = null,
  roster = [],
  questionAnswers,
  citedEvidence = null,
  nofoParsedQuestions = null,
  writingProgress,
}) => {
  const answers = useMemo(() => readQuestionAnswers(questionAnswers), [questionAnswers]);
  const evidence = useMemo(() => readCitedEvidence(citedEvidence), [citedEvidence]);
  const questions = useMemo(
    () => buildQuestionList(readNofoQuestions(nofoParsedQuestions), answers),
    [nofoParsedQuestions, answers],
  );
  const titles = useMemo(
    () => new Map(questions.map((question) => [question.id, question.text] as const)),
    [questions],
  );

  const coverage = useMemo(
    () =>
      buildCitationCoverage(
        questionAnswers,
        citedEvidence,
        questions.map((q) => q.id),
      ),
    [questionAnswers, citedEvidence, questions],
  );

  const progress = useMemo(
    () => answerProgress(questionAnswers, writingProgress),
    [questionAnswers, writingProgress],
  );

  const grounding = useGroundingPillars(nonprofitId, roster);
  const {
    saveAnswer,
    saving,
    error: saveError,
  } = useAnswerDraft(applicationId, nonprofitId, questionAnswers);

  const [activeQuestionId, setActiveQuestionId] = useState<string | null>(null);
  const [showAllQuestions, setShowAllQuestions] = useState(false);
  const [insertSignal, setInsertSignal] = useState<InsertSignal | null>(null);

  const selectedId =
    activeQuestionId && questions.some((q) => q.id === activeQuestionId)
      ? activeQuestionId
      : (questions[0]?.id ?? null);

  const activeIndex = questions.findIndex((q) => q.id === selectedId);

  const handleSelectQuestion = (id: string) => {
    setActiveQuestionId(id);
    setShowAllQuestions(false);
  };

  const handleInsertFact = (fact: GroundingFact) => {
    const targetId = selectedId ?? questions[0]?.id ?? null;
    if (!targetId) return;
    if (activeQuestionId !== targetId) setActiveQuestionId(targetId);
    setInsertSignal((prev) => ({ text: fact.text, nonce: (prev?.nonce ?? 0) + 1 }));
  };

  const visibleQuestions =
    showAllQuestions || questions.length <= 1
      ? questions
      : questions.filter((q) => q.id === selectedId);

  const openCount = Math.max(0, progress.total - progress.answered);

  return (
    <section
      aria-label="Answer Studio"
      data-application-id={applicationId}
      style={{
        fontFamily: T.font,
        display: 'grid',
        gridTemplateColumns: 'minmax(0, 1fr) 316px',
        minHeight: 'calc(100vh - 108px)',
        background: T.bgApp,
      }}
    >
      <div
        style={{
          padding: '18px 24px 104px',
          display: 'flex',
          flexDirection: 'column',
          gap: '0.75rem',
          minWidth: 0,
        }}
      >
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            flexWrap: 'wrap',
            gap: 8,
          }}
        >
          <div style={{ display: 'flex', alignItems: 'baseline', gap: 8 }}>
            <h3 style={{ ...GRANT_TYPE.eyebrow, color: T.muted, margin: 0 }}>Questions</h3>
            <span aria-hidden="true" style={{ fontSize: 11, color: T.muted }}>
              ·
            </span>
            <span style={{ ...GRANT_TYPE.eyebrow, color: T.muted }}>
              {progress.total > 0
                ? `${progress.answered} of ${progress.total} answered`
                : 'No questions yet'}
            </span>
          </div>
          <CitationCoverageMeter
            coverage={coverage}
            titles={titles}
            compact
            onSelectQuestion={questions.length > 1 ? handleSelectQuestion : undefined}
          />
        </div>

        <QuestionSwitcherBar
          questions={questions}
          answers={answers}
          evidence={evidence}
          selectedId={selectedId}
          showAll={showAllQuestions}
          onSelect={handleSelectQuestion}
          onToggleShowAll={() => setShowAllQuestions((prev) => !prev)}
        />

        {saveError && (
          <p role="alert" style={{ ...GRANT_TYPE.meta, color: URGENT, margin: 0 }}>
            Could not save: {saveError}
          </p>
        )}

        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
          {questions.length === 0 ? (
            <div
              role="status"
              style={{
                background: T.card,
                border: `1px solid ${T.borderSubtle}`,
                ...GRANT_TYPE.body,
                borderRadius: 16,
                padding: '1.5rem',
                color: T.muted,
                textAlign: 'center',
              }}
            >
              No questions yet for this application. Once the funder&rsquo;s questions are read from
              the notice, they will appear here to answer.
            </div>
          ) : (
            visibleQuestions.map((question) => {
              const qIdx = questions.findIndex((q) => q.id === question.id);
              const nextQuestion =
                !showAllQuestions && activeIndex >= 0 && activeIndex < questions.length - 1
                  ? questions[activeIndex + 1]
                  : null;
              return (
                <QuestionCard
                  key={question.id}
                  applicationId={applicationId}
                  nonprofitId={nonprofitId}
                  opportunityId={opportunityId}
                  question={question}
                  questionNumber={
                    questions.length > 1 ? `Q${qIdx + 1} of ${questions.length}` : undefined
                  }
                  initialContent={answers.get(question.id)?.content ?? ''}
                  citations={evidence.get(question.id) ?? []}
                  onSave={saveAnswer}
                  saving={saving}
                  insertSignal={selectedId === question.id ? insertSignal : null}
                  onFocusForInsert={setActiveQuestionId}
                  onNextQuestion={nextQuestion ? () => handleSelectQuestion(nextQuestion.id) : null}
                />
              );
            })
          )}
        </div>

        <p style={{ ...GRANT_TYPE.meta, color: T.muted, margin: '0.15rem 0 0', fontSize: 11.5 }}>
          Phil can draft for you; nothing is saved until you keep it.
        </p>

        {openCount > 0 && (
          <div
            style={{
              padding: '10px 14px',
              borderRadius: 12,
              background: SECTION_STATUS_SOFT.drafting ?? T.bgSurface,
              border: `1px solid ${T.borderSubtle}`,
              fontSize: 12,
              color: SECTION_STATUS_COLORS.drafting,
            }}
          >
            <strong>
              Phil can answer {openCount} open {openCount === 1 ? 'question' : 'questions'}
            </strong>{' '}
            from your saved records. Use Draft with Phil above.
          </div>
        )}
      </div>

      <div
        style={{
          background: T.card,
          borderLeft: `1px solid ${T.borderSubtle}`,
          padding: '16px 14px 104px',
          minWidth: 0,
        }}
      >
        <PillarGroundingPanel
          pillars={grounding.pillars}
          loading={grounding.loading}
          error={grounding.error}
          onInsertFact={handleInsertFact}
        />
      </div>
    </section>
  );
};

export default AnswerStudio;
