import React, { useEffect, useMemo, useState } from 'react';
import { assistantActions } from '@api';
import * as workspaceDataModule from '@contexts/WorkspaceDataContext';
import { useGoals } from '@hooks/useGoals';
import {
  buildDirectedSetupDonorDraft,
  buildDirectedSetupDonorMessages,
  buildSidePortalSetupPreview,
  defaultSetupValues,
  parseDollarAmount,
  resolveWorkspaceSetupSpec,
  type SidePortalWorkspaceSetupContext,
} from './sidePortalModel';
import { setupViewStyles } from './sidePortalSetupStyles';
import { sidePortalStyles } from './sidePortalStyles';
import {
  openSidePortal,
  type SidePortalLiveDraftPayload,
  type SidePortalSetupKind,
} from './sidePortalTypes';

export interface SidePortalSetupViewProps {
  kind: SidePortalSetupKind;
  nonprofitId: string;
  activeScreenTab: string;
  user?: { id?: string; email?: string | null; name?: string | null } | null;
  onOpenLiveDraft?: (draft: SidePortalLiveDraftPayload) => void;
}

function useOptionalWorkspaceData(): workspaceDataModule.WorkspaceData | null {
  const readContext = workspaceDataModule.useWorkspaceData;
  try {
    return readContext();
  } catch {
    return null;
  }
}

const asRec = (v: unknown): Record<string, unknown> | null =>
  v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : null;
const str = (v: unknown): string => (typeof v === 'string' ? v.trim() : '');

export function SidePortalSetupView({
  kind,
  nonprofitId,
  activeScreenTab,
  user,
  onOpenLiveDraft,
}: SidePortalSetupViewProps) {
  const ws = useOptionalWorkspaceData();
  const { goals, loading: goalsLoading, error: goalsError, addGoal } = useGoals(nonprofitId);

  const currentGoalBaseline = useMemo(() => {
    if (!Array.isArray(goals)) return 0;
    return goals.reduce((sum, g) => {
      const raw = Number((g as Record<string, unknown>).current_amount ?? 0);
      return sum + (Number.isFinite(raw) ? raw : 0);
    }, 0);
  }, [goals]);

  const setupContext = useMemo<SidePortalWorkspaceSetupContext>(() => {
    const np = asRec(ws?.nonprofit);
    const profile = asRec(ws?.profile);
    const budgetRaw = Number(np?.annual_budget ?? np?.revenue ?? 0);
    const team = Array.isArray(ws?.team) ? ws.team : [];
    const selfRow = team.map(asRec).find((m) => m && user?.id && m.profile_id === user.id);
    const signerName = str(user?.name) || str(profile?.full_name) || str(np?.executive_director);
    const signerRole =
      str(selfRow?.title) || str(selfRow?.role).replace(/_/g, ' ') || 'Executive Director';
    return {
      orgName: str(np?.name) || null,
      annualBudget: Number.isFinite(budgetRaw) && budgetRaw > 0 ? budgetRaw : null,
      currentGoalBaseline,
      donations: Array.isArray(ws?.donations) ? ws.donations : undefined,
      team,
      rsvpCount: Array.isArray(ws?.rsvps) ? ws.rsvps.length : 0,
      volunteerCount: Array.isArray(ws?.volunteers) ? ws.volunteers.length : 0,
      signerName: signerName || null,
      signerRole,
    };
  }, [currentGoalBaseline, user?.id, user?.name, ws]);

  const spec = useMemo(() => resolveWorkspaceSetupSpec(kind, setupContext), [kind, setupContext]);
  const [values, setValues] = useState<Record<string, string>>(() =>
    defaultSetupValues(kind, setupContext),
  );
  const [customTitle, setCustomTitle] = useState('');
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [receiptMsg, setReceiptMsg] = useState<string | null>(null);

  useEffect(() => {
    setValues(defaultSetupValues(kind, setupContext));
    setCustomTitle('');
    setErrorMsg(null);
    setReceiptMsg(null);
  }, [kind, setupContext]);

  const preview = useMemo(
    () => buildSidePortalSetupPreview(kind, values, currentGoalBaseline, setupContext),
    [currentGoalBaseline, kind, setupContext, values],
  );
  const approverLabel =
    setupContext.signerName || str(user?.name) || str(user?.email) || 'Authorized Team Member';

  const handleConfirm = async () => {
    setBusy(true);
    setErrorMsg(null);
    try {
      if (kind === 'goal') {
        await addGoal({
          name: customTitle.trim() || `${values.goalCategory ?? 'Workspace'} Goal`,
          goal_type: 'grants_and_gifts',
          target_amount: parseDollarAmount(values.targetAmount, 100_000),
          current_amount: currentGoalBaseline,
          target_date: values.horizon?.split('·')[0]?.trim() || null,
          description: `Configured via Side Portal (${values.horizon ?? 'Q1'})`,
        });
        setReceiptMsg(`Goal confirmed by ${approverLabel} and saved to workspace goals.`);
        return;
      }
      const batch =
        kind === 'donor_email'
          ? buildDirectedSetupDonorMessages(values.segment, customTitle, setupContext)
          : null;
      const audit = {
        userId: user?.id,
        userName: approverLabel,
        ...(batch?.messages.length ? { assistantKey: 'mailer' } : {}),
      };
      const res = batch?.messages.length
        ? await assistantActions.execute(
            'mailer-send',
            {
              source: 'side_portal',
              title: batch.subject,
              audienceLabel: batch.audienceLabel,
              subject: batch.subject,
              messages: batch.messages,
            },
            nonprofitId,
            audit,
          )
        : spec.actionName
          ? await assistantActions.execute(
              spec.actionName,
              {
                source: 'side_portal',
                setupKind: kind,
                title: customTitle.trim() || spec.title,
                ...(setupContext.orgName ? { orgName: setupContext.orgName } : {}),
                ...values,
              },
              nonprofitId,
              audit,
            )
          : { success: true, message: spec.title };
      if (!res.success) {
        setErrorMsg(res.message || 'Could not stage this setup right now.');
        return;
      }
      setReceiptMsg(`Staged receipt recorded by ${approverLabel}: ${res.message || spec.title}`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to save setup.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      data-testid="side-portal-setup-view"
      style={{ padding: '16px', display: 'flex', flexDirection: 'column', gap: '14px' }}
    >
      <div>
        <span style={setupViewStyles.eyebrow}>
          {spec.domainLabel} Setup · Active Alongside {activeScreenTab.split(':')[0] || 'Workspace'}
        </span>
        <h3 style={setupViewStyles.titleHeading}>{spec.title}</h3>
      </div>

      <div style={setupViewStyles.stackWell}>
        <div style={setupViewStyles.eyebrow}>1. Needed From You For This Setup</div>
        <label style={setupViewStyles.labelColumn}>
          <span>Title (optional override)</span>
          <input
            type="text"
            value={customTitle}
            onChange={(e) => {
              setCustomTitle(e.target.value);
              setReceiptMsg(null);
            }}
            placeholder={spec.title}
            style={setupViewStyles.inputBox}
          />
        </label>

        {spec.fields.map((field) => (
          <div key={field.key} style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
            <span style={{ fontSize: '12px', fontWeight: 700 }}>{field.label}</span>
            <div
              style={{
                display: 'grid',
                gridTemplateColumns: `repeat(${field.choices.length}, minmax(0, 1fr))`,
                gap: '6px',
              }}
            >
              {field.choices.map((choice) => (
                <button
                  key={choice}
                  type="button"
                  onClick={() => {
                    setValues((prev) => ({ ...prev, [field.key]: choice }));
                    setReceiptMsg(null);
                  }}
                  style={setupViewStyles.choiceBtn(values[field.key] === choice)}
                >
                  {choice}
                </button>
              ))}
            </div>
          </div>
        ))}
      </div>

      <div style={setupViewStyles.previewCard}>
        <div style={setupViewStyles.eyebrow}>2. Live Staged Preview ({preview.eyebrow})</div>
        {kind === 'goal' && goalsLoading ? (
          <div role="status" style={{ fontSize: '12px', color: 'var(--ml-color-text-muted)' }}>
            Loading verified goal baseline...
          </div>
        ) : null}
        {kind === 'goal' && goalsError ? (
          <div role="alert" style={{ fontSize: '12px', color: 'var(--ml-color-danger-ink)' }}>
            Could not read current goal baseline; preview shows $0 starting balance.
          </div>
        ) : null}
        <div style={{ fontFamily: 'Fraunces, Georgia, serif', fontSize: '16px', fontWeight: 600 }}>
          {customTitle.trim() || preview.headline}
        </div>
        {typeof preview.progressPercent === 'number' ? (
          <div style={setupViewStyles.progressTrack}>
            <div
              style={{ ...setupViewStyles.progressFill, width: `${preview.progressPercent}%` }}
            />
          </div>
        ) : null}
        {preview.summaryLines.map((line) => (
          <div
            key={line}
            style={{ fontSize: '12px', color: 'var(--ml-color-text-muted)', lineHeight: 1.45 }}
          >
            {line}
          </div>
        ))}
        <div style={{ fontSize: '11px', color: 'var(--ml-color-text-muted)', paddingTop: '4px' }}>
          Cited: {preview.citations.join(' · ')}
        </div>
      </div>

      <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
        <div style={setupViewStyles.approverRow}>
          <span>{spec.destinationLabel}</span>
          <span>Approver: {approverLabel}</span>
        </div>
        <button
          type="button"
          data-testid="side-portal-confirm-action"
          disabled={busy}
          onClick={() => void handleConfirm()}
          style={{ ...sidePortalStyles.primaryActionBtn, opacity: busy ? 0.7 : 1 }}
        >
          {busy ? 'Recording confirmation...' : spec.confirmLabel}
        </button>

        {kind === 'donor_email' ? (
          <button
            type="button"
            data-testid="side-portal-open-live-donor-draft"
            onClick={() => {
              const payload = buildDirectedSetupDonorDraft(
                values.segment,
                customTitle,
                preview.citations,
                setupContext,
              );
              if (onOpenLiveDraft) onOpenLiveDraft(payload);
              else openSidePortal({ liveDraft: payload });
            }}
            style={setupViewStyles.liveDraftLaunchBtn}
          >
            Draft Live Email with Phil
          </button>
        ) : null}

        {receiptMsg ? (
          <div
            role="status"
            data-testid="side-portal-receipt"
            style={{ ...sidePortalStyles.wellBox, fontSize: '12px', fontWeight: 600 }}
          >
            {receiptMsg}
          </div>
        ) : null}
        {errorMsg ? (
          <div
            role="alert"
            style={{ fontSize: '12px', fontWeight: 600, color: 'var(--ml-color-danger-ink)' }}
          >
            {errorMsg}
          </div>
        ) : null}
      </div>
    </div>
  );
}
