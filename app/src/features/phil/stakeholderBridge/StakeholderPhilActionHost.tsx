/**
 * Host mounting Phil Phase 2 modals, citation drawers, and undo receipts
 * across V8 stakeholder workspaces and `GenesisSheet`.
 */

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { clearinghouseApi, parseCsv, resolveWorkspaceScope, stakeholderWorkspacesApi } from '@api';
import { Modal } from '@components/ui/Modal';
import { useStakeholderPrincipal } from '@contexts/StakeholderPrincipalContext';
import { useWorkspace } from '@contexts/WorkspaceContext';
import {
  PhilActionReviewModal,
  PhilCitationDrawer,
  PhilCsvMappingModal,
  PhilUndoToastBar,
  PhilVolunteerWaiverModal,
  type CanonicalColumnMapping,
  type VolunteerOnboardingSubmission,
} from '../phase2SurfaceExports';
import {
  STAKEHOLDER_PHIL_ACTION_REVIEW_EVENT,
  STAKEHOLDER_PHIL_CITATION_EVENT,
  STAKEHOLDER_PHIL_CSV_MAPPER_EVENT,
  STAKEHOLDER_PHIL_MODAL_CLOSE_EVENT,
  STAKEHOLDER_PHIL_VOLUNTEER_WAIVER_EVENT,
  type OpenPhilActionReviewRequest,
  type OpenPhilCitationRequest,
  type OpenPhilCsvMapperRequest,
  type OpenVolunteerWaiverRequest,
} from './useStakeholderPhilBridge';

type ActiveModalState =
  | { readonly kind: 'action_review'; readonly request: OpenPhilActionReviewRequest }
  | { readonly kind: 'citation'; readonly request: OpenPhilCitationRequest }
  | { readonly kind: 'volunteer_waiver'; readonly request: OpenVolunteerWaiverRequest }
  | { readonly kind: 'csv_mapper'; readonly request: OpenPhilCsvMapperRequest };

interface UndoReceiptState {
  readonly summary: string;
  readonly undoWindowSeconds: number;
  readonly onUndo?: () => void | Promise<void>;
}

export interface StakeholderPhilActionHostProps {
  readonly workspaceScopeId?: string | null;
  readonly principalName?: string | null;
  readonly clearinghouse?: Pick<
    typeof clearinghouseApi,
    'approveTeamVolunteerShiftHold' | 'activateBeneficiaryPassAllowance'
  >;
  readonly workspaces?: Pick<
    typeof stakeholderWorkspacesApi,
    'importCsvStoreRows' | 'insertStoreRow'
  >;
}

const DEFAULT_WAIVER_TEXT =
  'I voluntarily agree to participate in this community volunteer shift, follow site safety instructions, and release the host organization from ordinary activity risk to the extent permitted by law.';

const ERROR_BAR_STYLE: React.CSSProperties = {
  position: 'sticky',
  bottom: 72,
  width: 'fit-content',
  marginInline: 'auto',
  padding: '0.55rem 0.9rem',
  borderRadius: 10,
  background: 'var(--scene-surface-card, var(--ml-elev-3))',
  color: 'var(--scene-ink, var(--ml-color-text-primary))',
  border: '1px solid var(--scene-border, var(--ml-color-border-subtle))',
  fontSize: '0.82rem',
  display: 'flex',
  alignItems: 'center',
  gap: '0.65rem',
};

function deriveCsvPreview(req: OpenPhilCsvMapperRequest) {
  const parsed = req.headers?.length ? null : req.csvText ? parseCsv(req.csvText) : [];
  const headers = req.headers?.length ? req.headers : (parsed?.[0] ?? []);
  const bodyRows = parsed ? parsed.slice(1) : [];
  const sampleRows = req.sampleRows ?? bodyRows.slice(0, 5);
  const blankCount = bodyRows.filter((r) => r.every((c) => c.trim().length === 0)).length;
  return {
    headers,
    sampleRows,
    rowCount: req.rowCount ?? (parsed ? bodyRows.length : sampleRows.length),
    errorCount: req.errorCount ?? blankCount,
  };
}

export function StakeholderPhilActionHost({
  workspaceScopeId: explicitScopeId,
  principalName,
  clearinghouse = clearinghouseApi,
  workspaces = stakeholderWorkspacesApi,
}: StakeholderPhilActionHostProps = {}): React.ReactElement | null {
  const sp = useStakeholderPrincipal();
  const ws = useWorkspace() as { nonprofitId?: string | null };
  const scopeId = useMemo(
    () =>
      explicitScopeId ??
      resolveWorkspaceScope({
        nonprofitId: ws.nonprofitId,
        activePrincipalId: sp.activePrincipal?.id,
        targetNonprofitId: sp.targetNonprofitId,
      }).workspaceScopeId,
    [explicitScopeId, sp.activePrincipal?.id, sp.targetNonprofitId, ws.nonprofitId],
  );

  const [active, setActive] = useState<ActiveModalState | null>(null);
  const [undoReceipt, setUndoReceipt] = useState<UndoReceiptState | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  useEffect(() => {
    if (typeof window === 'undefined') return undefined;
    const openWith =
      <K extends ActiveModalState['kind']>(kind: K) =>
      (e: Event) => {
        const detail = (e as CustomEvent<Extract<ActiveModalState, { kind: K }>['request']>).detail;
        if (!detail) return;
        setErrorMessage(null);
        setActive({ kind, request: detail } as ActiveModalState);
      };
    const handlers: ReadonlyArray<[string, (e: Event) => void]> = [
      [STAKEHOLDER_PHIL_ACTION_REVIEW_EVENT, openWith('action_review')],
      [STAKEHOLDER_PHIL_CITATION_EVENT, openWith('citation')],
      [STAKEHOLDER_PHIL_VOLUNTEER_WAIVER_EVENT, openWith('volunteer_waiver')],
      [STAKEHOLDER_PHIL_CSV_MAPPER_EVENT, openWith('csv_mapper')],
      [STAKEHOLDER_PHIL_MODAL_CLOSE_EVENT, () => setActive(null)],
    ];
    for (const [name, fn] of handlers) window.addEventListener(name, fn);
    return () => {
      for (const [name, fn] of handlers) window.removeEventListener(name, fn);
    };
  }, []);

  const closeActive = useCallback(() => setActive(null), []);

  const runAction = useCallback(async (work: () => Promise<UndoReceiptState>, fallback: string) => {
    try {
      setErrorMessage(null);
      const receipt = await work();
      setActive(null);
      setUndoReceipt(receipt);
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : fallback);
    }
  }, []);

  const handleConfirmAction = useCallback(
    (req: OpenPhilActionReviewRequest, draft?: string) =>
      runAction(async () => {
        if (req.target?.kind === 'approve_shift_hold') {
          const res = await clearinghouse.approveTeamVolunteerShiftHold({
            holdId: req.target.holdId,
            ab488Verified: req.target.ab488Verified,
            governedActionId: req.target.governedActionId ?? req.envelope.id,
          });
          if (res.error) throw res.error;
        } else if (req.target?.kind === 'activate_beneficiary_pass') {
          const res = await clearinghouse.activateBeneficiaryPassAllowance(req.target.allowanceId);
          if (res.error) throw res.error;
        }
        await req.onConfirm?.(draft);
        return {
          summary: req.undoSummary ?? `${req.envelope.title} confirmed`,
          undoWindowSeconds: req.envelope.undoWindowSeconds || 30,
          onUndo: req.onUndo,
        };
      }, 'Action could not be completed.'),
    [clearinghouse, runAction],
  );

  const handleRefreshDiff = useCallback(async (req: OpenPhilActionReviewRequest) => {
    const nextIso =
      (await req.onRefreshDiff?.()) || req.latestRecordUpdatedAtIso || new Date().toISOString();
    setActive({
      kind: 'action_review',
      request: {
        ...req,
        latestRecordUpdatedAtIso: nextIso,
        envelope: { ...req.envelope, recordUpdatedAtIso: nextIso },
      },
    });
  }, []);

  const handleSubmitWaiver = useCallback(
    (req: OpenVolunteerWaiverRequest, sub: VolunteerOnboardingSubmission) =>
      runAction(async () => {
        const effectiveScope = req.workspaceScopeId ?? scopeId;
        if (req.workspaceId && effectiveScope) {
          await workspaces.insertStoreRow({
            workspaceId: req.workspaceId,
            workspaceScopeId: effectiveScope,
            sourceOrigin: 'phil',
            provenanceRef: `waiver:${sub.shiftId}@${sub.waiverTemplateVersion}`,
            rowData: {
              shift_id: sub.shiftId,
              tshirt_size: sub.tshirtSize,
              dietary_preference: sub.dietaryPreference,
              is_minor: String(sub.isMinor),
              ab506_status: sub.ab506Status,
              photo_release: String(sub.photoReleaseOptIn),
            },
          });
        }
        await req.onSubmitted?.(sub);
        const summary = sub.isMinor
          ? 'Guardian waiver e-sign link staged'
          : 'Volunteer waiver signed and recorded';
        return { summary, undoWindowSeconds: 30 };
      }, 'Could not record volunteer waiver.'),
    [runAction, scopeId, workspaces],
  );

  const handleConfirmCsv = useCallback(
    (req: OpenPhilCsvMapperRequest, mappings: CanonicalColumnMapping[]) =>
      runAction(async () => {
        if (req.workspace && req.csvText) {
          await workspaces.importCsvStoreRows({
            workspace: req.workspace,
            csvText: req.csvText,
            fileName: req.fileName,
          });
        }
        await req.onConfirm?.(mappings);
        const s = mappings.length === 1 ? '' : 's';
        return {
          summary: `Imported ${mappings.length} mapped column${s} from ${req.fileName}`,
          undoWindowSeconds: 30,
        };
      }, 'CSV import failed.'),
    [runAction, workspaces],
  );

  if (!active && !undoReceipt && !errorMessage) return null;
  const csvPreview = active?.kind === 'csv_mapper' ? deriveCsvPreview(active.request) : null;

  return (
    <>
      {active?.kind === 'action_review' ? (
        <PhilActionReviewModal
          envelope={active.request.envelope}
          latestRecordUpdatedAtIso={active.request.latestRecordUpdatedAtIso}
          draftBody={active.request.draftBody}
          recipients={active.request.recipients}
          auditNote={active.request.auditNote}
          onCancel={closeActive}
          onRefreshDiff={() => void handleRefreshDiff(active.request)}
          onConfirm={(draft) => void handleConfirmAction(active.request, draft)}
        />
      ) : null}
      {active?.kind === 'citation' ? (
        <PhilCitationDrawer open {...active.request} onClose={closeActive} />
      ) : null}
      {active?.kind === 'volunteer_waiver' ? (
        <Modal isOpen onClose={closeActive} size="lg" aria-label="Volunteer waiver and onboarding">
          <PhilVolunteerWaiverModal
            shiftId={active.request.shiftId}
            orgName={active.request.orgName || principalName || 'Partner organization'}
            waiverTemplateText={active.request.waiverTemplateText ?? DEFAULT_WAIVER_TEXT}
            waiverTemplateVersion={active.request.waiverTemplateVersion ?? '2026.1'}
            onCancel={closeActive}
            onSubmit={(sub) => void handleSubmitWaiver(active.request, sub)}
          />
        </Modal>
      ) : null}
      {active?.kind === 'csv_mapper' && csvPreview ? (
        <PhilCsvMappingModal
          isOpen
          fileName={active.request.fileName}
          domain={active.request.domain ?? 'donors'}
          {...csvPreview}
          initialMapping={active.request.initialMapping}
          onClose={closeActive}
          onConfirm={(mappings) => void handleConfirmCsv(active.request, mappings)}
        />
      ) : null}
      {errorMessage ? (
        <div role="alert" data-testid="stakeholder-phil-error-banner" style={ERROR_BAR_STYLE}>
          <span>{errorMessage}</span>
          <button type="button" onClick={() => setErrorMessage(null)}>
            Dismiss
          </button>
        </div>
      ) : null}
      {undoReceipt ? (
        <PhilUndoToastBar
          summary={undoReceipt.summary}
          undoWindowSeconds={undoReceipt.undoWindowSeconds}
          onUndo={() => {
            void undoReceipt.onUndo?.();
            setUndoReceipt(null);
          }}
          onDismiss={() => setUndoReceipt(null)}
        />
      ) : null}
    </>
  );
}
