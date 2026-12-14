import React, { useMemo, useState } from 'react';
import { CheckCircle2, FileCheck2, Sparkles } from 'lucide-react';
import {
  RELAY_DESTINATION_OPTIONS,
  type CatalogIconName,
  type StakeholderCardDefinition,
  type TeamVolunteerShiftHold,
  type WorkspaceStakeholderKind,
} from '@api';
import { Modal } from '@components/ui/Modal';
import { useToast } from '@components/ui/Toast';
import {
  PhilActionReviewModal,
  PhilUndoToastBar,
  type VolunteerOnboardingSubmission,
} from '@features/phil';
import type { CardPopupFilter } from '../grid/cardCapture';
import { cardSize, defineCard } from '../grid/cardSizes';
import { ExpandedStencilSurface } from '../grid/stencils/expanded/ExpandedStencilSurface';
import type { ExpandedStencilContext } from '../grid/stencils/expanded/expandedTypes';
import { CardActionFormSheet } from './cardActions/CardActionFormSheet';
import {
  CardAppendedRowsProvider,
  type CardActionExecutionContext,
} from './cardActions/cardActionTypes';
import { useCardActionRunner } from './cardActions/useCardActionRunner';
import { iconForStakeholderCard } from './StakeholderCardFace';
import { StakeholderWaiverModal } from './StakeholderWaiverModal';
import { createStakeholderExpandedStencil } from './stakeholderExpandedStencil';
import { PAGE_BY_DISCIPLINE } from './stakeholderStencilAdapter';
import {
  StakeholderSideInspector,
  type SideInspectorTab,
  type StakeholderRelayEvent,
} from './StakeholderSideInspector';
import { StakeholderPassSimulatorBox } from './StakeholderSurfaceParts';
import type { StakeholderCardResolvedData } from './useStakeholderRoomData';
import styles from './stakeholderGrid.module.css';

export interface StakeholderCardWorkbookPopupProps {
  principalKind?: WorkspaceStakeholderKind;
  principalId?: string | null;
  workspaceScopeId?: string | null;
  targetNonprofitId?: string | null;
  card: StakeholderCardDefinition | null;
  roomIconName: CatalogIconName;
  data: StakeholderCardResolvedData | null;
  orgName: string;
  initialTab?: SideInspectorTab;
  initialFilter?: CardPopupFilter;
  latestRecordUpdatedAtIso?: string;
  onClose: () => void;
  onSwitchCard: (cardKey: string) => void;
  onAskPhil: (card: StakeholderCardDefinition) => void;
  onHoldApproved?: (updated: TeamVolunteerShiftHold) => void;
  onRelaySent?: (event: StakeholderRelayEvent) => void;
  onOpenGridPublisher?: () => void;
  expandedStencil?: boolean;
}

export function StakeholderCardWorkbookPopup({
  principalKind = 'nonprofit',
  principalId = null,
  workspaceScopeId = null,
  targetNonprofitId = null,
  card,
  roomIconName,
  data,
  orgName,
  initialTab = 'records',
  initialFilter,
  latestRecordUpdatedAtIso,
  onClose,
  onSwitchCard,
  onAskPhil,
  onHoldApproved,
  onRelaySent,
  onOpenGridPublisher,
  expandedStencil = false,
}: StakeholderCardWorkbookPopupProps): React.ReactElement {
  const toast = useToast();
  const [waiverOpen, setWaiverOpen] = useState(false);
  const [waiverLang, setWaiverLang] = useState<'en' | 'es'>('en');

  const runner = useCardActionRunner({
    principalKind,
    principalId,
    workspaceScopeId,
    targetNonprofitId,
    card,
    data,
    orgName,
    latestRecordUpdatedAtIso,
    onHoldApproved,
  });

  const holdId = data?.stagedShiftHold?.id ?? 'hold-staged-1';
  const isVolunteerCard = Boolean(
    card &&
    [
      'my-hours',
      'reserve-volunteer-shift',
      'donor-digital-waivers',
      'shift-holds',
      'needs-you',
    ].includes(card.key),
  );
  const isPassCard = Boolean(
    card && ['pass-balance', 'pantry-slot-reservation', 'supporter-wallet-pass'].includes(card.key),
  );

  const handleWaiverSubmit = (submission: VolunteerOnboardingSubmission) => {
    setWaiverOpen(false);
    toast.success(
      submission.isMinor
        ? 'Guardian e-sign link queued for volunteer shift.'
        : 'Volunteer waiver signed and recorded.',
    );
  };

  const handleRelay = (ev: StakeholderRelayEvent) => {
    const label =
      RELAY_DESTINATION_OPTIONS.find((opt) => opt.kind === ev.destination)?.label ?? 'recipient';
    toast.success(`Shared "${ev.documentTitle}" with ${label} with verified provenance.`);
    onRelaySent?.(ev);
  };

  const surfaceModel = useMemo(() => {
    if (!card) return null;
    const targetPage = PAGE_BY_DISCIPLINE[principalKind] ?? 'programs';
    const v8Card = defineCard({
      key: card.key.toLowerCase().replace(/[^a-z0-9.-]/g, '-'),
      title: card.title,
      page: targetPage,
      group: 'programs',
      hasSummaryFace: true,
      size: { min: cardSize(1, 1), max: cardSize(4, 2), defaultSize: cardSize(2, 1) },
    });
    const Icon = iconForStakeholderCard(card.key, roomIconName);
    const labelCtx: CardActionExecutionContext = {
      principalKind,
      principalId,
      workspaceScopeId,
      targetNonprofitId,
      orgName,
      card,
      data,
      formValues: runner.formValues,
      latestRecordUpdatedAtIso,
    };

    const expanded = createStakeholderExpandedStencil({
      card,
      data,
      domainActions: runner.domainActions,
      labelContext: labelCtx,
      onTriggerAction: runner.triggerAction,
      onAskPhil,
    });

    return { v8Card, Icon, labelCtx, expanded };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- runner methods read latest state
  }, [
    card,
    data,
    latestRecordUpdatedAtIso,
    onAskPhil,
    orgName,
    principalId,
    principalKind,
    roomIconName,
    runner.domainActions,
    runner.formValues,
    targetNonprofitId,
    workspaceScopeId,
  ]);

  const expandedContext = useMemo<ExpandedStencilContext | null>(() => {
    if (!surfaceModel) return null;
    return {
      card: surfaceModel.v8Card,
      page: surfaceModel.v8Card.page,
      visibility: 'full',
      initialFilter,
      orgKey: workspaceScopeId ?? targetNonprofitId,
      collapse: onClose,
      open: onSwitchCard,
    };
  }, [initialFilter, surfaceModel, onClose, onSwitchCard, targetNonprofitId, workspaceScopeId]);

  const showExpandedSurface = Boolean(
    expandedStencil && initialTab === 'records' && card && surfaceModel && expandedContext,
  );

  return (
    <>
      {showExpandedSurface && card && surfaceModel && expandedContext ? (
        <ExpandedStencilSurface
          stencil={surfaceModel.expanded}
          context={expandedContext}
          title={card.title}
          icon={surfaceModel.Icon}
          page={surfaceModel.v8Card.page}
        />
      ) : card && surfaceModel ? (
        <Modal isOpen onClose={onClose} size="lg" aria-label={card.title}>
          <Modal.Header title={card.title} subtitle={card.source} onClose={onClose} />
          <Modal.Body>
            <CardAppendedRowsProvider value={runner.appendedRows}>
              {runner.formAction && runner.formAction.fields ? (
                <CardActionFormSheet
                  action={runner.formAction}
                  fields={runner.formAction.fields}
                  values={runner.formValues}
                  onChangeField={(k, v) => runner.setFormValues((prev) => ({ ...prev, [k]: v }))}
                  onSubmit={runner.submitForm}
                  onCancel={() => runner.setFormAction(null)}
                />
              ) : null}
              <StakeholderSideInspector
                kind={principalKind}
                card={card}
                data={data}
                orgName={orgName}
                initialTab={initialTab}
                initialFilter={initialFilter}
                onRelaySent={handleRelay}
                onOpenGridPublisher={onOpenGridPublisher}
                topActions={
                  <>
                    {runner.domainActions.map((action) => (
                      <button
                        key={action.id}
                        type="button"
                        className={
                          action.variant === 'primary'
                            ? styles.primaryActionBtn
                            : styles.secondaryActionBtn
                        }
                        data-testid={action.testId ?? `card-action-btn-${action.id}`}
                        onClick={() => runner.triggerAction(action)}
                      >
                        <CheckCircle2 size={14} aria-hidden="true" />
                        <span>{action.buttonLabel(surfaceModel.labelCtx)}</span>
                      </button>
                    ))}
                    {isVolunteerCard ? (
                      <button
                        type="button"
                        className={styles.secondaryActionBtn}
                        data-testid="open-volunteer-waiver-trigger"
                        onClick={() => setWaiverOpen(true)}
                      >
                        <FileCheck2 size={14} aria-hidden="true" />
                        <span>Sign up for volunteer shift</span>
                      </button>
                    ) : null}
                    <button
                      type="button"
                      className={styles.secondaryActionBtn}
                      data-testid="ask-phil-card-btn"
                      onClick={() => {
                        onClose();
                        onAskPhil(card);
                      }}
                    >
                      <Sparkles size={14} aria-hidden="true" />
                      <span>Ask Phil about this card</span>
                    </button>
                  </>
                }
                extraPanels={
                  isPassCard ? (
                    <StakeholderPassSimulatorBox
                      activePassAllowance={data?.activePassAllowance ?? null}
                    />
                  ) : null
                }
              />
            </CardAppendedRowsProvider>
          </Modal.Body>
        </Modal>
      ) : null}
      {runner.reviewAction && runner.reviewEnvelope ? (
        <PhilActionReviewModal
          envelope={runner.reviewEnvelope}
          latestRecordUpdatedAtIso={latestRecordUpdatedAtIso}
          auditNote="Governed write: authenticated Mind Light verification records a verified SHA-256 digest in the workspace audit trail."
          onCancel={() => runner.setReviewAction(null)}
          onConfirm={runner.confirmReview}
        />
      ) : null}
      {waiverOpen ? (
        <StakeholderWaiverModal
          shiftId={holdId}
          orgName={orgName}
          waiverLang={waiverLang}
          onChangeLang={setWaiverLang}
          onSubmit={handleWaiverSubmit}
          onClose={() => setWaiverOpen(false)}
        />
      ) : null}
      {runner.undoSummary ? (
        <PhilUndoToastBar
          summary={runner.undoSummary}
          onUndo={runner.undoLatest}
          onDismiss={() => runner.setUndoSummary(null)}
        />
      ) : null}
    </>
  );
}
