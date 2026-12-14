import React, { useMemo, useState } from 'react';
import { GRANT_WORKSPACE_TOKENS as T } from '../grantWorkspaceTokens';
import type { EnrichedApplicationRow, RosterRow } from '../hooks/usePortfolioData';
import { applicationTitle } from '../portfolio/applicationDisplay';
import { toDisplayStatus, answerProgress } from '../portfolio/statusModel';
import { AnswerStudio } from './answers';
import { GrantTopBar } from './GrantTopBar';
import AuditPanel from './audit/AuditPanel';
import ExportPanel from './export/ExportPanel';
import EligibilityPanel from './eligibility/EligibilityPanel';
import TimelinePanel from './timeline/TimelinePanel';
import { RequirementsPanel } from './requirements';
import { ReviewApprovalPanel } from './review';
import {
  DEFAULT_STAGE,
  GRANT_STAGES,
  normalizeGrantStage,
  type GrantStage,
} from './grantStageModel';
import StageProgressRail from './StageProgressRail';
import { useGrantEligibilityDecisions } from '../hooks/useGrantEligibilityDecisions';
import { deriveMissingDataFromDecisions } from '../../eligibility';
import { useGrantSections } from '../../hooks/useGrantSections';
import { useGrantRequirements } from '../hooks/useGrantRequirements';
import { resolveGrantContent } from './sectionAnswerAdapter';
import { useFunderQuestions } from '../hooks/useFunderQuestions';

export type { GrantStage } from './grantStageModel';

export interface GrantScreenProps {
  application: EnrichedApplicationRow | null;
  applicationId: string;
  onBack: () => void;
  nonprofitId?: string | null;
  roster?: RosterRow[];
  initialStage?: GrantStage;
  stage?: GrantStage;
  onStageChange?: (stage: GrantStage) => void;
}

function formatSubtitle(
  application: EnrichedApplicationRow | null,
  deadline: string | null,
): string | null {
  if (!application) return null;
  const parts: string[] = [];
  if (typeof application.amount_requested === 'number' && application.amount_requested > 0) {
    parts.push(`$${application.amount_requested.toLocaleString('en-US')}`);
  }
  const rawDue = deadline ?? application.grant_opportunity?.deadline ?? null;
  if (typeof rawDue === 'string' && rawDue.trim().length > 0) {
    const due = new Date(rawDue);
    if (!Number.isNaN(due.getTime())) {
      const monthDay = due.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
      parts.push(`Due ${monthDay}`);
      const days = Math.round((due.getTime() - Date.now()) / (24 * 60 * 60 * 1000));
      if (days >= 0) parts.push(`${days}d`);
    }
  }
  return parts.length > 0 ? parts.join(' · ') : null;
}

function formatDeadlinePill(
  application: EnrichedApplicationRow | null,
  deadline: string | null,
): string | null {
  const rawDue = deadline ?? application?.grant_opportunity?.deadline ?? null;
  if (typeof rawDue !== 'string' || rawDue.trim().length === 0) return null;
  const due = new Date(rawDue);
  if (Number.isNaN(due.getTime())) return null;
  const monthDay = due.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
  const days = Math.round((due.getTime() - Date.now()) / (24 * 60 * 60 * 1000));
  if (days < 0) return `Overdue ${Math.abs(days)}d`;
  if (days === 0) return 'Due today';
  return `Due ${monthDay} (${days}d)`;
}

const GrantScreen: React.FC<GrantScreenProps> = ({
  application,
  applicationId,
  onBack,
  nonprofitId = null,
  roster = [],
  initialStage = DEFAULT_STAGE,
  stage: controlledStage,
  onStageChange,
}) => {
  const [localStage, setLocalStage] = useState<GrantStage>(initialStage);
  const stage = normalizeGrantStage(controlledStage ?? localStage) ?? DEFAULT_STAGE;
  const setStage = (next: GrantStage) => {
    setLocalStage(next);
    onStageChange?.(next);
  };
  const deadline =
    typeof application?.reminder_date === 'string' ? application.reminder_date : null;

  const { decisions } = useGrantEligibilityDecisions(applicationId);
  const {
    sections,
    loading: sectionsLoading,
    error: sectionsError,
  } = useGrantSections(applicationId);
  const { requirements } = useGrantRequirements(applicationId);
  const missingData = deriveMissingDataFromDecisions(decisions);
  const funderQuestions = useFunderQuestions(
    applicationId,
    !sectionsLoading && sections.length === 0,
  );
  const grantContent = useMemo(
    () => resolveGrantContent(sections, application?.question_answers ?? null, funderQuestions),
    [application?.question_answers, sections, funderQuestions],
  );
  const answers = useMemo(
    () => answerProgress(grantContent.questionAnswers, application?.writing_progress ?? null),
    [grantContent.questionAnswers, application?.writing_progress],
  );

  const resolvedTitle = useMemo(() => {
    if (!application) return 'Application';
    const base = applicationTitle(application);
    if (base !== 'Untitled application') return base;
    const firstSectionTitle = sections[0]?.title?.trim();
    if (firstSectionTitle) return firstSectionTitle;
    return base;
  }, [application, sections]);

  const activeStageLabel = GRANT_STAGES.find((entry) => entry.key === stage)?.label ?? 'Questions';
  const sectionsDone = sections.filter((section) => section.status === 'done').length;
  const deadlinePill = formatDeadlinePill(application, deadline);

  const readinessLines = useMemo(() => {
    const lines: string[] = [];
    if (answers.total > 0) {
      lines.push(`${answers.answered} of ${answers.total} questions answered`);
    }
    if (requirements.length > 0) {
      lines.push(`${requirements.length} requirements extracted`);
    }
    return lines.length > 0 ? lines : undefined;
  }, [answers.answered, answers.total, requirements.length]);

  return (
    <div
      style={{
        display: 'flex',
        flexDirection: 'column',
        minHeight: 'calc(100vh - 56px)',
        background: T.bgApp,
        fontFamily: T.font,
      }}
    >
      <GrantTopBar
        title={resolvedTitle}
        activeStageLabel={activeStageLabel}
        deadlinePill={deadlinePill}
        statusLabel={application ? toDisplayStatus(application.status).label : null}
        onBack={onBack}
      />

      {!application && (
        <div role="status" style={{ padding: '14px 20px', color: T.muted, fontSize: '0.85rem' }}>
          This application could not be found. It may have been removed.
        </div>
      )}

      <div
        style={{
          flex: 1,
          minHeight: 0,
          display: 'grid',
          gridTemplateColumns: '232px minmax(0, 1fr)',
        }}
      >
        <div
          style={{
            background: T.bgSurface,
            borderRight: `1px solid ${T.borderSubtle}`,
            padding: '14px 10px 88px',
            display: 'flex',
            flexDirection: 'column',
            gap: 12,
          }}
        >
          <StageProgressRail
            activeStage={stage}
            onSelect={setStage}
            applicationTitle={resolvedTitle}
            applicationSubtitle={formatSubtitle(application, deadline)}
            readinessLines={readinessLines}
            readinessFooter={
              <section aria-label="Timeline and readiness" style={{ marginTop: 6 }}>
                <details>
                  <summary
                    style={{
                      cursor: 'pointer',
                      fontSize: '0.76rem',
                      fontWeight: 600,
                      color: T.gold,
                    }}
                  >
                    Timeline and milestones
                  </summary>
                  <div style={{ marginTop: '0.5rem' }}>
                    <TimelinePanel
                      applicationId={applicationId}
                      nonprofitId={nonprofitId}
                      roster={roster}
                    />
                  </div>
                </details>
              </section>
            }
            progress={{
              status: application?.status ?? null,
              requirementCount: requirements.length,
              hasEligibilityTrail: Boolean(application?.eligibility_trail),
              decisionCount: decisions.length,
              questionsTotal: answers.total,
              questionsAnswered: answers.answered,
              sectionsTotal: sections.length,
              sectionsDone,
            }}
          />
        </div>

        <div
          role="tabpanel"
          aria-label={`${stage} stage`}
          style={{
            minWidth: 0,
            background: T.bgApp,
            padding: stage === 'answers' ? 0 : '18px 24px 96px',
          }}
        >
          {stage === 'answers' && sectionsLoading && (
            <div role="status" style={{ padding: 24, color: T.muted, fontSize: '0.85rem' }}>
              Loading the funder&apos;s questions…
            </div>
          )}
          {(stage === 'review' || stage === 'export') && sectionsLoading && (
            <div role="status" style={{ color: T.muted, fontSize: '0.85rem' }}>
              Loading the current draft…
            </div>
          )}
          {(stage === 'review' || stage === 'export') && sectionsError && (
            <div role="alert" style={{ color: T.gold, fontSize: '0.85rem' }}>
              The current draft could not be loaded. Review and export are unavailable until it
              reloads successfully. {sectionsError}
            </div>
          )}
          {stage === 'requirements' && <RequirementsPanel applicationId={applicationId} />}
          {stage === 'eligibility' && (
            <EligibilityPanel
              trail={application?.eligibility_trail ?? null}
              decisions={decisions}
              missingData={missingData}
            />
          )}
          {stage === 'answers' && !sectionsLoading && (
            <AnswerStudio
              applicationId={applicationId}
              nonprofitId={nonprofitId}
              opportunityId={application?.grant_opportunity_id ?? null}
              roster={roster}
              questionAnswers={grantContent.questionAnswers}
              citedEvidence={application?.cited_evidence ?? null}
              nofoParsedQuestions={grantContent.nofoParsedQuestions}
              writingProgress={application?.writing_progress ?? null}
            />
          )}
          {stage === 'review' && !sectionsLoading && !sectionsError && (
            <ReviewApprovalPanel
              applicationId={applicationId}
              questionAnswers={grantContent.questionAnswers}
            />
          )}
          {stage === 'export' && !sectionsLoading && !sectionsError && (
            <ExportPanel
              applicationId={applicationId}
              nonprofitId={nonprofitId}
              title={resolvedTitle}
              questionAnswers={grantContent.questionAnswers}
              nofoParsedQuestions={grantContent.nofoParsedQuestions}
              documentChecklist={application?.document_checklist ?? null}
            />
          )}
          {stage === 'audit' && (
            <div data-testid="audit-shell">
              <AuditPanel applicationId={applicationId} />
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default GrantScreen;
