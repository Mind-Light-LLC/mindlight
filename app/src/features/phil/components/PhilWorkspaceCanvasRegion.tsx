import React from 'react';
import { PhilCanvasCompactBar } from './PhilCanvasCompactBar';
import { PhilCanvasDock } from './PhilCanvasDock';
import { PhilCanvasPanel } from './PhilCanvasPanel';
import type {
  CampaignLaunchDraft,
  PhilApprovalPacket,
  PhilCanvasEntity,
  PhilCommunicationBundle,
  PhilIntakeFormV1,
  PhilExpenseRequestDraftV1,
  PhilProgramArtifactDraftV1,
  PhilTaskPlan,
  PhilVendorArtifactDraftV1,
  PhilVendorInvoiceDraftV1,
} from '../types';
import type { PhilLastTurnArtifactSummary } from '../utils/philCanvasDerived';
import { PhilCanvasInternalDebugStrip } from './PhilCanvasInternalDebugStrip';

type PhilWorkspaceCanvasRegionProps = {
  hasMessages: boolean;
  hasCanvasData: boolean;
  /** Thread has campaign/comms/approval/task/entities — show full panel (not intake-only compact strip). */
  hasHeavyArtifacts: boolean;
  isQueueProcessing: boolean;
  isStacked: boolean;
  dockEntities: PhilCanvasEntity[];
  activeSelections: PhilCanvasEntity[];
  onSelectEntity: (entity: PhilCanvasEntity) => void;
  activeEntities: PhilCanvasEntity[];
  campaignDraft: CampaignLaunchDraft | null;
  communicationBundle: PhilCommunicationBundle | null;
  taskPlan: PhilTaskPlan | null;
  approvalPacket: PhilApprovalPacket | null;
  intakeForm: PhilIntakeFormV1 | null;
  programArtifactDraft: PhilProgramArtifactDraftV1 | null;
  vendorArtifactDraft: PhilVendorArtifactDraftV1 | null;
  expenseRequestDraft: PhilExpenseRequestDraftV1 | null;
  vendorInvoiceDraft: PhilVendorInvoiceDraftV1 | null;
  nonprofitId?: string | null;
  /** Staff shell: transcript-adjacent LAM / artifact debug (no extra fetches). */
  internalStaffSurface?: boolean;
  lastTurnArtifactSummary?: PhilLastTurnArtifactSummary | null;
  assistantRuntime?: unknown;
};

/** Dock + panel stack with max-height scroll (layout-only; data from `usePhilCanvas`). */
export function PhilWorkspaceCanvasRegion({
  hasMessages,
  hasCanvasData,
  hasHeavyArtifacts,
  isQueueProcessing,
  isStacked,
  dockEntities,
  activeSelections,
  onSelectEntity,
  activeEntities,
  campaignDraft,
  communicationBundle,
  taskPlan,
  approvalPacket,
  intakeForm,
  programArtifactDraft,
  vendorArtifactDraft,
  expenseRequestDraft,
  vendorInvoiceDraft,
  nonprofitId = null,
  internalStaffSurface = false,
  lastTurnArtifactSummary = null,
  assistantRuntime,
}: PhilWorkspaceCanvasRegionProps) {
  const showDock = (hasCanvasData || hasMessages) && dockEntities.length > 0;
  const showFullPanel = hasHeavyArtifacts;
  const showCompactBar = Boolean(intakeForm) && !hasHeavyArtifacts;
  const stack =
    showDock || showFullPanel || showCompactBar ? (
      <div
        style={{
          maxHeight: showFullPanel ? 'min(42vh, 440px)' : 'none',
          overflowY: showFullPanel ? 'auto' : 'visible',
          width: '100%',
          flexShrink: 0,
        }}
      >
        {showDock ? (
          <PhilCanvasDock
            entities={dockEntities}
            activeSelections={activeSelections}
            onSelectEntity={onSelectEntity}
            stacked={isStacked}
          />
        ) : null}
        {showCompactBar && intakeForm ? (
          <PhilCanvasCompactBar intakeForm={intakeForm} isProcessing={isQueueProcessing} />
        ) : null}
        {showFullPanel ? (
          <PhilCanvasPanel
            activeEntities={activeEntities}
            campaignDraft={campaignDraft}
            communicationBundle={communicationBundle}
            taskPlan={taskPlan}
            approvalPacket={approvalPacket}
            intakeForm={intakeForm}
            programArtifactDraft={programArtifactDraft}
            vendorArtifactDraft={vendorArtifactDraft}
            expenseRequestDraft={expenseRequestDraft}
            vendorInvoiceDraft={vendorInvoiceDraft}
            nonprofitId={nonprofitId}
            isProcessing={isQueueProcessing}
          />
        ) : null}
      </div>
    ) : null;

  return (
    <>
      {stack}
      {internalStaffSurface && hasMessages ? (
        <PhilCanvasInternalDebugStrip
          summary={lastTurnArtifactSummary}
          assistantRuntime={assistantRuntime}
        />
      ) : null}
    </>
  );
}
