import React, { useMemo } from 'react';
import Modal from '@components/ui/Modal';
import {
  GRANT_WORKSPACE_TOKENS as T,
  GRANTS_ACCENT,
  URGENT,
  URGENT_BORDER,
  URGENT_SOFT,
} from '../grantWorkspaceTokens';
import NofoIntakeSteps from './NofoIntakeSteps';
import NofoVerdictPanel from './NofoVerdictPanel';
import NofoRequirementsSummary from './NofoRequirementsSummary';
import { scoreNofoMatch } from './nofoMatchScore';
import { useGrantEligibilityDecisions } from '../hooks/useGrantEligibilityDecisions';
import {
  NOFO_STEP_FAILURE_COPY,
  nofoScaffoldFailed,
  unfinishedNofoSteps,
  type NofoStepOutcome,
} from '../hooks/nofoStepOutcomes';
import type { IntakeStatus, NofoEligibilitySnapshot } from '../../types/intake';

export interface NofoIntakeModalProps {
  open: boolean;
  status: IntakeStatus;
  fileName: string;
  /** The grant title, once the parse has produced one. */
  grantTitle?: string | null;
  /** Present once intake has created the application row. */
  applicationId?: string | null;
  /**
   * The extractor's own read of the notice: what the funder requires, when it is
   * due, what has to be attached. Rendered under the verdict so the decision is
   * made against the ask, not just against a score.
   */
  eligibility?: NofoEligibilitySnapshot | null;
  /** Set when the eligibility run did not finish. */
  analysisError?: string | null;
  /**
   * Per-step truth for the post-parse pipeline. A failed step means the grant
   * row exists but part of its workspace does not; the window names those parts
   * so a partial scaffold is a stated fact, not a silent one.
   */
  stepOutcomes?: NofoStepOutcome[] | null;
  /** Set when intake itself failed. */
  intakeError?: string | null;
  onDiscard: () => void;
  onCreateWorkspace: () => void;
  onRetry?: () => void;
}

/**
 * One window, from the moment a NOFO is dropped to the decision about it.
 *
 * WHY IT OPENS IMMEDIATELY. The eligibility verdict used to arrive in a modal
 * only AFTER intake finished, while the run itself narrated in a strip somewhere
 * else. So the most consequential moment in the flow, "may we even apply for
 * this", showed up in a window the person had no reason to expect, detached from
 * the wait that produced it. Opening on drop makes the whole thing one continuous
 * act: this is your notice, this is what we are reading, here is the answer.
 *
 * THE DECISION IS THE POINT. A grant a nonprofit is disqualified from is worse
 * than no grant at all, because it costs a week to find out. So the modal does
 * not close itself on success; it ends on an explicit fork. Discard removes the
 * application that intake already created, which is why it says so plainly
 * rather than reading as "close".
 *
 * IT IS THE ONLY VERDICT WINDOW, AND THAT IS NEW. Until 2026-08-25 a SECOND
 * modal, `GrantNofoEligibilityModal`, was rendered by `GrantWorkspaceV2` off the
 * same completion callback, on the same `workspaceWindow` layer rung, at the
 * same instant. Two windows described one notice with contradictory verbs:
 * "Discard this grant / Create workspace" underneath "Back to portfolio / Open
 * application workspace". Dismissing the top one revealed the other, so the
 * first thing a nonprofit ever did in Grants was answer the same question twice
 * and have no way to tell which answer counted. The second modal is gone; the
 * content it carried that this one lacked (deadlines, required documents, the
 * funder's stated criteria) moved into `NofoRequirementsSummary` below the
 * verdict, so nothing was thrown away with the window.
 */
const NofoIntakeModal: React.FC<NofoIntakeModalProps> = ({
  open,
  status,
  fileName,
  grantTitle,
  applicationId,
  eligibility = null,
  analysisError = null,
  stepOutcomes = null,
  intakeError = null,
  onDiscard,
  onCreateWorkspace,
  onRetry,
}) => {
  const running = status === 'uploading' || status === 'parsing' || status === 'writing';
  const settled = status === 'done';

  const unfinished = useMemo(() => unfinishedNofoSteps(stepOutcomes), [stepOutcomes]);
  const scaffoldFailed = nofoScaffoldFailed(stepOutcomes);

  // Only asked for once the application exists. The decisions are written during
  // intake, so before that there is nothing to read and nothing to score.
  const { decisions } = useGrantEligibilityDecisions(settled ? (applicationId ?? null) : null);

  const score = useMemo(() => scoreNofoMatch(decisions ?? []), [decisions]);
  const openQuestions = useMemo(
    () =>
      (decisions ?? [])
        .filter((decision) => decision.status === 'needs_review')
        .map((decision) => decision.criterionLabel)
        .filter((label): label is string => Boolean(label))
        .slice(0, 6),
    [decisions],
  );

  const heading = settled ? (grantTitle ?? fileName) : 'Reading your notice';

  return (
    <Modal isOpen={open} onClose={onDiscard} size="md">
      <Modal.Header
        title={heading}
        subtitle={
          running
            ? 'This takes a moment. You can watch it, or come back to the card on your board.'
            : intakeError
              ? 'The notice could not be read.'
              : 'Checked against everything we know about your organization.'
        }
        onClose={onDiscard}
      />

      <Modal.Body>
        {running ? <NofoIntakeSteps status={status} fileName={fileName} /> : null}

        {intakeError ? (
          <p
            role="alert"
            style={{ margin: 0, fontSize: '0.88rem', color: URGENT, fontFamily: T.font }}
          >
            {intakeError}
          </p>
        ) : null}

        {settled && !intakeError ? (
          <>
            <NofoVerdictPanel
              score={score}
              openQuestions={openQuestions}
              analysisError={analysisError}
            />

            {/* A partial scaffold, stated. Every step here failed after the
                grant row was created; the grant is real, these parts of its
                workspace are not, and pretending otherwise is what used to
                send people to DraftStagePanel's disabled "Open workspace". */}
            {unfinished.length > 0 ? (
              <div
                data-testid="nofo-unfinished-steps"
                role="status"
                style={{
                  marginTop: '1.1rem',
                  padding: '0.85rem 1rem',
                  borderRadius: '0.65rem',
                  border: `1px solid ${URGENT_BORDER}`,
                  background: URGENT_SOFT,
                }}
              >
                <span
                  style={{
                    display: 'block',
                    fontSize: '0.68rem',
                    fontWeight: 700,
                    letterSpacing: '0.1em',
                    textTransform: 'uppercase',
                    color: URGENT,
                    marginBottom: '0.5rem',
                    fontFamily: T.font,
                  }}
                >
                  What did not finish
                </span>
                <ul
                  style={{
                    margin: 0,
                    paddingLeft: '1.05rem',
                    display: 'grid',
                    gap: '0.35rem',
                    fontFamily: T.font,
                  }}
                >
                  {unfinished.map((outcome) => (
                    <li
                      key={outcome.step}
                      style={{ fontSize: '0.85rem', color: T.ink, lineHeight: 1.5 }}
                    >
                      {NOFO_STEP_FAILURE_COPY[outcome.step]}
                    </li>
                  ))}
                </ul>
              </div>
            ) : null}

            <NofoRequirementsSummary analysis={eligibility} />
          </>
        ) : null}
      </Modal.Body>

      <Modal.Footer align="end">
        {intakeError && onRetry ? (
          <button
            type="button"
            onClick={onRetry}
            style={{
              padding: '0.55rem 0.95rem',
              borderRadius: '0.55rem',
              border: `1px solid ${T.borderSubtle}`,
              background: T.card,
              cursor: 'pointer',
              fontSize: '0.85rem',
              fontFamily: T.font,
            }}
          >
            Try again
          </button>
        ) : null}

        <button
          type="button"
          onClick={onDiscard}
          data-testid="nofo-discard"
          style={{
            padding: '0.55rem 0.95rem',
            borderRadius: '0.55rem',
            border: `1px solid ${T.borderSubtle}`,
            background: T.card,
            cursor: 'pointer',
            fontSize: '0.85rem',
            fontFamily: T.font,
            color: T.ink,
          }}
        >
          {/* Named for what it does. Intake has already written the application
              row, so "Close" would quietly leave a grant on the board that the
              person believed they had rejected. */}
          {settled ? 'Discard this grant' : 'Cancel'}
        </button>

        {settled && !intakeError ? (
          <button
            type="button"
            onClick={onCreateWorkspace}
            data-testid="nofo-create-workspace"
            style={{
              padding: '0.55rem 1.05rem',
              borderRadius: '0.55rem',
              border: 'none',
              background: GRANTS_ACCENT,
              color: '#ffffff',
              cursor: 'pointer',
              fontSize: '0.85rem',
              fontWeight: 600,
              fontFamily: T.font,
            }}
          >
            {/* The other half of the fork, named as the commitment it is. "Create
                workspace" described what the software would do; this describes
                what the nonprofit is deciding, which is the thing they are being
                asked. Discard on the left, accept on the right, one window.
                When the scaffold failed, the button says so: the grant row is
                real either way, but promising a workspace with deliverables in
                it would be a lie the person discovers one screen later. */}
            {scaffoldFailed ? 'Accept and open empty workspace' : 'Accept and open workspace'}
          </button>
        ) : null}
      </Modal.Footer>
    </Modal>
  );
};

export default NofoIntakeModal;
