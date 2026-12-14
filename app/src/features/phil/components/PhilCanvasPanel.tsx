import { neutralGlass } from '@styles/accentGlass';
import { CheckCircle2, Mail, ShieldCheck } from 'lucide-react';
import { PhilCanvasGoToTabLink } from './PhilCanvasGoToTabLink';
import { PhilCanvasIntakeSummary } from './PhilCanvasIntakeSummary';
import { PhilCanvasArtifactRouter } from './PhilCanvasArtifactRouter';
import { PhilCanvasEmailPreview, PhilCanvasPanelCard } from './PhilCanvasPanelPrimitives';
import type {
  CampaignLaunchDraft,
  PhilApprovalPacket,
  PhilCanvasEntity,
  PhilCommunicationBundle,
  PhilExpenseRequestDraftV1,
  PhilIntakeFormV1,
  PhilProgramArtifactDraftV1,
  PhilTaskPlan,
  PhilVendorArtifactDraftV1,
  PhilVendorInvoiceDraftV1,
} from '../types';

export const PhilCanvasPanel = ({
  activeEntities,
  campaignDraft,
  communicationBundle,
  taskPlan,
  approvalPacket,
  intakeForm = null,
  programArtifactDraft = null,
  vendorArtifactDraft = null,
  expenseRequestDraft = null,
  vendorInvoiceDraft = null,
  nonprofitId = null,
  isProcessing = false,
}: {
  activeEntities: PhilCanvasEntity[];
  campaignDraft: CampaignLaunchDraft | null;
  communicationBundle: PhilCommunicationBundle | null;
  taskPlan: PhilTaskPlan | null;
  approvalPacket: PhilApprovalPacket | null;
  /** Mirrors `PhilMessage.intakeForm` — use thread form for submission; canvas is a summary. */
  intakeForm?: PhilIntakeFormV1 | null;
  programArtifactDraft?: PhilProgramArtifactDraftV1 | null;
  vendorArtifactDraft?: PhilVendorArtifactDraftV1 | null;
  expenseRequestDraft?: PhilExpenseRequestDraftV1 | null;
  vendorInvoiceDraft?: PhilVendorInvoiceDraftV1 | null;
  nonprofitId?: string | null;
  isProcessing?: boolean;
}) => (
  <div
    style={{
      width: '100%',
      minWidth: 0,
      display: 'grid',
      gap: '0.9rem',
      alignContent: 'start',
      marginTop: '0.25rem',
    }}
  >
    {intakeForm ? (
      <PhilCanvasPanelCard title="Guided intake">
        <PhilCanvasIntakeSummary intakeForm={intakeForm} />
      </PhilCanvasPanelCard>
    ) : null}

    {(programArtifactDraft || vendorArtifactDraft || expenseRequestDraft || vendorInvoiceDraft) && (
      <PhilCanvasPanelCard title="Phil draft">
        <PhilCanvasArtifactRouter
          nonprofitId={nonprofitId}
          programArtifactDraft={programArtifactDraft}
          vendorArtifactDraft={vendorArtifactDraft}
          expenseRequestDraft={expenseRequestDraft}
          vendorInvoiceDraft={vendorInvoiceDraft}
        />
      </PhilCanvasPanelCard>
    )}

    <PhilCanvasPanelCard title="Campaign Draft" isProcessing={isProcessing && !campaignDraft}>
      {campaignDraft ? (
        <>
          <div style={{ display: 'grid', gap: '0.25rem' }}>
            <div
              style={{
                fontSize: '1rem',
                fontWeight: 900,
                color: 'var(--ml-color-text-primary, #111827)',
              }}
            >
              {campaignDraft.name}
            </div>
            <div
              style={{
                fontSize: '0.8rem',
                lineHeight: 1.6,
                color: 'var(--ml-color-text-primary, #5B6472)',
              }}
            >
              {campaignDraft.summary}
            </div>
          </div>
          <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
            <span
              style={{
                fontSize: '0.72rem',
                fontWeight: 700,
                color: 'var(--ml-color-text-muted, #8B6C2F)',
              }}
            >
              {campaignDraft.status}
            </span>
            {campaignDraft.goalAmount ? (
              <span
                style={{
                  fontSize: '0.72rem',
                  color: 'var(--ml-color-text-muted, #4B5563)',
                }}
              >
                ${campaignDraft.goalAmount.toLocaleString()} goal
              </span>
            ) : null}
            <span
              style={{
                fontSize: '0.72rem',
                color: 'var(--ml-color-text-muted, #4B5563)',
              }}
            >
              {campaignDraft.shellCreated ? 'Shell saved' : 'Shell pending'}
            </span>
          </div>
        </>
      ) : (
        <div
          style={{
            fontSize: '0.8rem',
            lineHeight: 1.55,
            color: 'var(--ml-color-text-primary, #6B7280)',
          }}
        >
          Launch a campaign to see the live campaign shell, linked entities, and approval-safe
          drafts.
        </div>
      )}
      <PhilCanvasGoToTabLink modeKey="campaigns" label="Go to Campaigns" />
    </PhilCanvasPanelCard>

    <PhilCanvasPanelCard
      title="Draft Artifacts"
      isProcessing={isProcessing && !communicationBundle}
    >
      {communicationBundle ? (
        <div style={{ display: 'grid', gap: '0.9rem' }}>
          <PhilCanvasEmailPreview label="Staff email" draft={communicationBundle.staffEmailDraft} />
          <PhilCanvasEmailPreview
            label="Community email"
            draft={communicationBundle.communityEmailDraft}
          />
        </div>
      ) : (
        <div
          style={{
            fontSize: '0.8rem',
            lineHeight: 1.55,
            color: 'var(--ml-color-text-primary, #6B7280)',
          }}
        >
          No communication drafts yet.
        </div>
      )}
      <PhilCanvasGoToTabLink modeKey="marketing" label="Go to Marketing" />
    </PhilCanvasPanelCard>

    <PhilCanvasPanelCard title="Approvals" isProcessing={isProcessing && !approvalPacket}>
      {approvalPacket ? (
        <div style={{ display: 'grid', gap: '0.7rem' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.55rem' }}>
            <ShieldCheck size={15} color="var(--ml-color-text-primary, #8B6C2F)" />
            <span
              style={{
                fontSize: '0.82rem',
                fontWeight: 800,
                color: 'var(--ml-color-text-primary, #111827)',
              }}
            >
              {approvalPacket.status === 'ready_for_review'
                ? `Ready for ${approvalPacket.approverLabel}`
                : 'Approval route missing'}
            </span>
          </div>
          <div
            style={{
              fontSize: '0.75rem',
              lineHeight: 1.55,
              color: 'var(--ml-color-text-muted, #5B6472)',
            }}
          >
            Owner: {approvalPacket.ownerLabel}
          </div>
          {approvalPacket.blocker ? (
            <div
              style={{
                fontSize: '0.75rem',
                lineHeight: 1.55,
                color: 'var(--ml-color-danger-ink, #B45309)',
              }}
            >
              {approvalPacket.blocker}
            </div>
          ) : null}
          <div style={{ display: 'flex', gap: '0.55rem', flexWrap: 'wrap' }}>
            {approvalPacket.sendActions.map((action) => (
              <button
                key={action.channel}
                disabled
                style={{
                  borderRadius: '999px',
                  border: '1px solid rgba(15, 23, 42, 0.08)',
                  background: String(neutralGlass().background),
                  color: 'var(--ml-color-text-primary, #4B5563)',
                  fontSize: '0.72rem',
                  fontWeight: 700,
                  padding: '0.45rem 0.7rem',
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '0.35rem',
                }}
              >
                <Mail size={13} />
                {action.channel === 'internal_email' ? 'Send to staff' : 'Send to community'}
              </button>
            ))}
          </div>
        </div>
      ) : (
        <div
          style={{
            fontSize: '0.8rem',
            lineHeight: 1.55,
            color: 'var(--ml-color-text-primary, #6B7280)',
          }}
        >
          Approval state will appear here once Phil prepares a draft packet.
        </div>
      )}
      <PhilCanvasGoToTabLink modeKey="campaigns" label="Go to Campaigns" />
    </PhilCanvasPanelCard>

    <PhilCanvasPanelCard title="Task Plan" isProcessing={isProcessing && !taskPlan}>
      {taskPlan ? (
        <div style={{ display: 'grid', gap: '0.7rem' }}>
          <div
            style={{
              fontSize: '0.75rem',
              lineHeight: 1.55,
              color: 'var(--ml-color-text-muted, #5B6472)',
            }}
          >
            {taskPlan.summary}
          </div>
          {taskPlan.tasks.map((task) => (
            <div key={task.id} style={{ display: 'flex', gap: '0.6rem', alignItems: 'flex-start' }}>
              <CheckCircle2
                size={15}
                color={
                  task.status === 'blocked'
                    ? 'var(--ml-color-text-primary, #9CA3AF)'
                    : 'var(--ml-color-text-primary, #8B6C2F)'
                }
              />
              <div style={{ display: 'grid', gap: '0.2rem' }}>
                <div
                  style={{
                    fontSize: '0.78rem',
                    fontWeight: 700,
                    color: 'var(--ml-color-text-muted, #111827)',
                  }}
                >
                  {task.title}
                </div>
                <div
                  style={{
                    fontSize: '0.72rem',
                    color: 'var(--ml-color-text-muted, #6B7280)',
                  }}
                >
                  {task.ownerLabel} • {task.status}
                </div>
              </div>
            </div>
          ))}
        </div>
      ) : (
        <div
          style={{
            fontSize: '0.8rem',
            lineHeight: 1.55,
            color: 'var(--ml-color-text-primary, #6B7280)',
          }}
        >
          No task plan yet.
        </div>
      )}
      <PhilCanvasGoToTabLink modeKey="programs" label="Go to Programs" />
    </PhilCanvasPanelCard>

    {activeEntities.length > 0 ? (
      <PhilCanvasPanelCard title="Thread Context">
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.45rem' }}>
          {activeEntities.map((entity) => (
            <span
              key={`${entity.kind}:${entity.id}`}
              style={{
                borderRadius: '999px',
                background: 'rgba(139, 108, 47, 0.08)',
                color: 'var(--ml-color-text-primary, #8B6C2F)',
                fontSize: '0.7rem',
                fontWeight: 800,
                padding: '0.4rem 0.65rem',
              }}
            >
              {entity.kind}: {entity.title}
            </span>
          ))}
        </div>
      </PhilCanvasPanelCard>
    ) : null}
  </div>
);
