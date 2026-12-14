import React, { useEffect, useState } from 'react';
import { Sparkles } from 'lucide-react';
import {
  GRANT_WORKSPACE_TOKENS as T,
  ICON_BRONZE,
  URGENT,
} from '../../workspace-v2/grantWorkspaceTokens';
import { DraftReveal, type PassageSelection } from './DraftReveal';
import { PassagePopover } from './PassagePopover';
import {
  accentSoft,
  accentVar,
  buttonStyle,
  GroundedCitationsRow,
  StatusPill,
} from './drafterBits';
import { phaseLabel } from '../../hooks/philDraftSession';
import type {
  PhilSectionDraftContext,
  UsePhilSectionDraftResult,
} from '../../hooks/usePhilSectionDraft';
import styles from './philDrafter.module.css';

/** The slice of a draft session the drafter reads and drives. */
export type PhilDraftSessionView = Pick<
  UsePhilSectionDraftResult,
  | 'draft'
  | 'marks'
  | 'isDrafting'
  | 'isRevising'
  | 'error'
  | 'phase'
  | 'progress'
  | 'sectionId'
  | 'generateDraft'
  | 'revise'
  | 'retry'
  | 'clearDraft'
>;

export interface PhilSectionDrafterProps {
  nonprofitId: string;
  sectionTitle: string;
  questionText: string;
  applicationName?: string;
  funderName?: string;
  /** The grant OPPORTUNITY id (not the application id). Without it Phil refuses, and says so. */
  opportunityId?: string | null;
  /** The section row (or NOFO question) id being drafted, so Phil answers this one. */
  sectionId?: string | null;
  /** The session: shared across the workspace, or local to this card. */
  session: PhilDraftSessionView;
  onApproveDraft: (draftText: string) => void;
  /** Called when the user edits the revealed draft text inline. */
  onInlineEdit?: (updatedText: string) => void;
  /** Advances to the next section or Review & Submit step. */
  onNextSection?: () => void;
  /** Optional word limit for the bottom action bar counter. */
  wordLimit?: number | null;
  /** `sheet` is the writing surface; `card` the compact Answer Studio question card. */
  variant?: 'sheet' | 'card';
  /** When set, the door renders disabled with this as the reason. */
  unavailableReason?: string | null;
  needShownInRail?: boolean;
}

function countDraftWords(text: string): number {
  const trimmed = text.trim();
  if (!trimmed) return 0;
  return trimmed.split(/\s+/).length;
}

/**
 * PhilSectionDrafter: the one "Draft with Phil" door, inside the writing surface.
 */
export function PhilSectionDrafter({
  nonprofitId,
  sectionTitle,
  questionText,
  applicationName,
  funderName,
  opportunityId = null,
  sectionId = null,
  session,
  onApproveDraft,
  onInlineEdit,
  onNextSection,
  wordLimit = null,
  variant = 'sheet',
  unavailableReason = null,
  needShownInRail = false,
}: PhilSectionDrafterProps) {
  const mine = session.sectionId === null || session.sectionId === (sectionId ?? null);
  const phase = mine ? session.phase : 'rest';
  const [selection, setSelection] = useState<PassageSelection | null>(null);
  const [editedDraft, setEditedDraft] = useState<string | null>(null);
  const [isUserEdited, setIsUserEdited] = useState(false);

  useEffect(() => {
    setEditedDraft(null);
    setIsUserEdited(false);
  }, [session.draft, sectionId]);

  useEffect(() => {
    if (phase !== 'ready') setSelection(null);
  }, [phase, session.draft]);

  const context: PhilSectionDraftContext = {
    nonprofitId,
    sectionTitle,
    questionText,
    applicationName,
    funderName,
    opportunityId,
    sectionId,
  };
  const handleDraft = () => void session.generateDraft(context);

  const busy = session.isDrafting;
  const showDraft = mine && Boolean(session.draft) && phase !== 'rest' && phase !== 'need';
  const effectiveDraft = editedDraft ?? session.draft;
  const wordCount = countDraftWords(effectiveDraft);

  const pillText =
    busy && session.isRevising
      ? (session.progress ?? 'Phil is revising')
      : phase === 'writing' && session.progress
        ? session.progress
        : phaseLabel(phase, session.marks);

  const handleInlineEdit = (updatedText: string) => {
    setEditedDraft(updatedText);
    setIsUserEdited(true);
    onInlineEdit?.(updatedText);
  };

  return (
    <div
      data-testid="phil-section-drafter"
      data-phil-phase={phase}
      style={{ display: 'flex', flexDirection: 'column', gap: 14, fontFamily: T.font }}
    >
      {phase !== 'rest' && <StatusPill text={pillText} busy={busy} />}

      {showDraft && (
        <>
          <div style={{ position: 'relative' }}>
            <DraftReveal
              text={effectiveDraft}
              dimmed={busy}
              onSelectPassage={phase === 'ready' ? setSelection : undefined}
              onInlineEdit={phase === 'ready' ? handleInlineEdit : undefined}
            />
            {selection && phase === 'ready' && (
              <PassagePopover
                passage={selection.text}
                left={selection.left}
                top={selection.top}
                onClose={() => setSelection(null)}
                onAsk={(instruction) => {
                  const passage = selection.text;
                  setSelection(null);
                  window.getSelection?.()?.removeAllRanges();
                  void session.revise(instruction, passage);
                }}
              />
            )}
          </div>

          <GroundedCitationsRow marks={session.marks} isUserEdited={isUserEdited} />

          {phase === 'ready' && (
            <div
              className={styles.rise}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 10,
                flexWrap: 'wrap',
                paddingTop: 14,
                borderTop: `1px solid ${T.borderSubtle}`,
              }}
            >
              {wordLimit ? (
                <span
                  data-testid="section-word-count"
                  style={{
                    fontSize: 12,
                    color: T.muted,
                    fontVariantNumeric: 'tabular-nums',
                    marginRight: 4,
                  }}
                >
                  {wordCount} / {wordLimit} words
                </span>
              ) : null}
              <button
                type="button"
                data-testid="use-draft-button"
                style={buttonStyle('accent')}
                onClick={() => onApproveDraft(effectiveDraft)}
              >
                Keep this draft
              </button>
              <button
                type="button"
                data-testid="section-next-button"
                style={buttonStyle('primary')}
                onClick={() => {
                  onApproveDraft(effectiveDraft);
                  onNextSection?.();
                }}
              >
                Next →
              </button>
              <button
                type="button"
                data-testid="regenerate-draft-button"
                style={buttonStyle('quiet')}
                onClick={handleDraft}
              >
                Regenerate
              </button>
              <button
                type="button"
                data-testid="discard-draft-button"
                style={buttonStyle('bare')}
                onClick={session.clearDraft}
              >
                Discard
              </button>
              <span style={{ marginLeft: 'auto', fontSize: 11, color: T.muted }}>
                Select any passage to ask Phil to change it.
              </span>
            </div>
          )}
        </>
      )}

      {phase === 'need' && (
        <div style={{ display: 'grid', gap: 10 }}>
          <p
            data-testid="phil-drafter-error"
            role="alert"
            style={{
              margin: 0,
              fontSize: 13,
              lineHeight: 1.55,
              color: needShownInRail ? T.muted : URGENT,
            }}
          >
            {needShownInRail
              ? 'Phil needs one thing before it can write this section. See the Data Library on the right.'
              : session.error}
          </p>
          <div style={{ display: 'flex', gap: 10 }}>
            <button
              type="button"
              data-testid="retry-draft-button"
              style={buttonStyle('quiet')}
              onClick={() => void session.retry()}
            >
              Try again
            </button>
            <button type="button" style={buttonStyle('bare')} onClick={session.clearDraft}>
              Dismiss
            </button>
          </div>
        </div>
      )}

      {phase === 'rest' && (
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
          <button
            type="button"
            data-testid="draft-with-phil-button"
            onClick={handleDraft}
            disabled={Boolean(unavailableReason)}
            title={unavailableReason ?? undefined}
            style={{
              ...accentVar,
              display: 'inline-flex',
              alignItems: 'center',
              gap: 8,
              padding: variant === 'sheet' ? '9px 16px' : '7px 12px',
              borderRadius: 8,
              border: `1px solid ${accentSoft(22)}`,
              background: accentSoft(12),
              color: T.ink,
              fontSize: variant === 'sheet' ? 13 : 12,
              fontWeight: 600,
              fontFamily: T.font,
              cursor: unavailableReason ? 'not-allowed' : 'pointer',
              opacity: unavailableReason ? 0.6 : 1,
            }}
          >
            <Sparkles size={14} aria-hidden style={{ color: ICON_BRONZE }} />
            Draft with Phil
          </button>
          <span style={{ fontSize: 12, color: T.muted }}>
            {unavailableReason ??
              (variant === 'sheet'
                ? 'or start typing. Phil grounds every claim in the library on the right.'
                : 'Phil grounds every claim in your record and writes only after you keep the draft.')}
          </span>
        </div>
      )}
    </div>
  );
}
