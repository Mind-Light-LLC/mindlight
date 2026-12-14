import React, { useEffect, useRef, useState } from 'react';
import {
  GRANT_TYPE,
  GRANT_WORKSPACE_TOKENS as T,
  ON_ACCENT,
  SECTION_STATUS_COLORS,
  SECTION_STATUS_SOFT,
  URGENT,
} from '../../grantWorkspaceTokens';
import ReviewerReadinessChecklist from './ReviewerReadinessChecklist';
import AnswerSourceBadge from './AnswerSourceBadge';
import { QuestionCitationsStrip, RequirementChips, WordBudgetMeter } from './QuestionCardParts';
import { PhilSectionDrafter } from '../../../components/PhilSectionDrafter';
import { usePhilSectionDraft } from '../../../hooks/usePhilSectionDraft';
import { countWords, type EvidenceRefView, type NofoQuestionView } from './answerModel';

export interface InsertSignal {
  text: string;
  nonce: number;
}

export interface QuestionCardProps {
  applicationId: string;
  nonprofitId?: string | null;
  opportunityId?: string | null;
  question: NofoQuestionView;
  initialContent: string;
  citations?: EvidenceRefView[];
  onSave: (questionId: string, content: string) => Promise<void>;
  saving?: boolean;
  insertSignal?: InsertSignal | null;
  onFocusForInsert?: (questionId: string) => void;
  questionNumber?: string;
  onNextQuestion?: (() => void) | null;
}

const QuestionCard: React.FC<QuestionCardProps> = ({
  nonprofitId = null,
  opportunityId = null,
  question,
  initialContent,
  citations = [],
  onSave,
  saving = false,
  insertSignal = null,
  onFocusForInsert,
  questionNumber,
  onNextQuestion = null,
}) => {
  const [content, setContent] = useState(initialContent);
  const [dirty, setDirty] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [savedNote, setSavedNote] = useState(false);
  const lastInsertNonce = useRef<number>(insertSignal?.nonce ?? 0);
  const dirtyRef = useRef(dirty);
  dirtyRef.current = dirty;

  useEffect(() => {
    if (!dirtyRef.current) setContent(initialContent);
  }, [initialContent]);

  useEffect(() => {
    if (!insertSignal) return;
    if (insertSignal.nonce === lastInsertNonce.current) return;
    lastInsertNonce.current = insertSignal.nonce;
    setContent((prev) => {
      const sep = prev.trim().length > 0 ? `${prev.trimEnd()}\n` : '';
      return `${sep}${insertSignal.text}`;
    });
    setDirty(true);
    setSavedNote(false);
  }, [insertSignal]);

  const handleSave = async () => {
    setSaveError(null);
    try {
      await onSave(question.id, content);
      setDirty(false);
      setSavedNote(true);
    } catch (err) {
      setSaveError(err instanceof Error ? err.message : 'Could not save the answer.');
    }
  };

  const philDraft = usePhilSectionDraft();
  const handleKeepDraft = async (draftText: string) => {
    setContent(draftText);
    setDirty(true);
    setSavedNote(false);
    setSaveError(null);
    try {
      await onSave(question.id, draftText);
      setDirty(false);
      setSavedNote(true);
      philDraft.clearDraft();
    } catch (err) {
      setSaveError(err instanceof Error ? err.message : 'Could not save the answer.');
    }
  };

  const answered = content.trim().length > 0;

  return (
    <article
      aria-label={`Question: ${question.text}`}
      style={{
        background: T.card,
        border: `1px solid ${T.borderSubtle}`,
        borderRadius: 16,
        boxShadow: T.shadowSoft,
        display: 'flex',
        flexDirection: 'column',
        overflow: 'hidden',
      }}
    >
      <div
        style={{
          padding: '16px 22px 14px',
          borderBottom: `1px solid ${T.borderSubtle}`,
          display: 'flex',
          flexDirection: 'column',
          gap: 9,
        }}
      >
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'flex-start',
            gap: 16,
          }}
        >
          <div style={{ display: 'flex', flexDirection: 'column', gap: 3, minWidth: 0 }}>
            {questionNumber && (
              <span style={{ ...GRANT_TYPE.eyebrow, color: T.muted }}>{questionNumber}</span>
            )}
            <h4
              style={{
                fontFamily: T.serif,
                fontSize: '1.08rem',
                lineHeight: 1.35,
                letterSpacing: '-0.015em',
                fontWeight: 600,
                color: T.ink,
                margin: 0,
              }}
            >
              {question.text}
            </h4>
          </div>
          <AnswerSourceBadge
            answered={answered}
            cited={citations.length > 0}
            citationCount={citations.length}
          />
        </div>
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            gap: 10,
            flexWrap: 'wrap',
          }}
        >
          <RequirementChips question={question} />
          <WordBudgetMeter words={countWords(content)} wordLimit={question.wordLimit} />
        </div>
      </div>

      <div style={{ padding: '16px 22px', display: 'flex', flexDirection: 'column', gap: 12 }}>
        <label style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
          <span className="sr-only">Your answer</span>
          <textarea
            aria-label={`Answer for ${question.text}`}
            value={content}
            rows={10}
            placeholder="Write your answer here, or insert verified records from the right panel..."
            onFocus={() => onFocusForInsert?.(question.id)}
            onChange={(e) => {
              setContent(e.target.value);
              setDirty(true);
              setSavedNote(false);
            }}
            style={{
              background: T.card,
              color: T.ink,
              border: 'none',
              outline: 'none',
              padding: 0,
              fontFamily: T.font,
              fontSize: '0.93rem',
              lineHeight: 1.72,
              minHeight: '15rem',
              width: '100%',
              resize: 'vertical',
            }}
          />
        </label>

        {answered && citations.length === 0 && (
          <div
            style={{
              padding: '9px 12px',
              borderRadius: 10,
              background: SECTION_STATUS_SOFT.drafting ?? T.bgSurface,
              border: `1px solid ${T.borderSubtle}`,
              fontSize: 12,
              color: SECTION_STATUS_COLORS.drafting,
            }}
          >
            Not linked to a record yet. Click <strong>+ Insert</strong> on a record on the right or
            use <strong>Draft with Phil</strong> below.
          </div>
        )}

        <QuestionCitationsStrip citations={citations} />

        <PhilSectionDrafter
          variant="card"
          nonprofitId={nonprofitId ?? ''}
          sectionTitle={question.section ?? question.text}
          questionText={question.text}
          opportunityId={opportunityId}
          sectionId={question.id}
          session={philDraft}
          unavailableReason={
            nonprofitId ? null : 'Open this grant from your workspace to draft with Phil.'
          }
          onApproveDraft={(draftText) => {
            void handleKeepDraft(draftText);
          }}
        />

        {saveError && (
          <p role="alert" style={{ ...GRANT_TYPE.meta, color: URGENT, margin: 0 }}>
            {saveError}
          </p>
        )}

        {answered ? (
          <ReviewerReadinessChecklist
            questionText={`${question.section ?? ''} ${question.text}`}
            answerText={content}
            coverage={{ answered, cited: citations.length > 0 }}
          />
        ) : null}
      </div>

      <footer
        style={{
          padding: '11px 22px',
          borderTop: `1px solid ${T.borderSubtle}`,
          background: T.bgSurface,
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          gap: 12,
          flexWrap: 'wrap',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          {savedNote ? (
            <span role="status" style={{ ...GRANT_TYPE.meta, color: SECTION_STATUS_COLORS.done }}>
              Saved.
            </span>
          ) : (
            <span style={{ fontSize: 11.5, color: T.muted }}>
              {dirty ? 'Unsaved edits' : 'Saved in workspace'}
            </span>
          )}
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <button
            type="button"
            onClick={handleSave}
            disabled={saving || !dirty}
            style={{
              ...GRANT_TYPE.meta,
              background: dirty ? SECTION_STATUS_COLORS.done : T.card,
              color: dirty ? ON_ACCENT : T.muted,
              border: dirty ? 'none' : `1px solid ${T.borderSubtle}`,
              borderRadius: 999,
              height: 32,
              padding: '0 14px',
              fontWeight: 600,
              fontFamily: T.font,
              cursor: saving || !dirty ? 'default' : 'pointer',
            }}
          >
            {saving ? 'Saving...' : 'Save answer'}
          </button>

          {onNextQuestion && (
            <button
              type="button"
              onClick={onNextQuestion}
              style={{
                ...GRANT_TYPE.meta,
                background: T.card,
                color: T.ink,
                border: `1px solid ${T.borderStrong}`,
                borderRadius: 999,
                height: 32,
                padding: '0 13px',
                fontWeight: 600,
                fontFamily: T.font,
                cursor: 'pointer',
              }}
            >
              Next question →
            </button>
          )}
        </div>
      </footer>
    </article>
  );
};

export default QuestionCard;
