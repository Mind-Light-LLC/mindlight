/**
 * PhilSurfaceEditCard: the approve -> apply affordance for a staged
 * `surface_edit` (Phil proposing ONE closed-set tool onto the open program's
 * home). Same governance contract as the other staged cards: rendering
 * executes NOTHING, only the explicit human click calls `onApprove` (which
 * routes to the governed `program-surface-edit` assistant action), and Reject
 * writes nothing. Own component because the staged card sits at the modularity
 * cap. Mind Light tokens (gold approve, emerald program accent). No `any`.
 * No em dashes.
 */

import React from 'react';
import { ShieldCheck, Check, AlertCircle, X } from 'lucide-react';
import type { PhilCommitOutcome } from '@api';
import { neutralGlass, accentGlass } from '@styles/accentGlass';
import { brand, semantic, tint, workspaceAccent } from '@styles/palette';
import { PROGRAM_SURFACE_MODULE_LABELS } from '@/lib/programSurfaceV1';
import { describeStagedCommit, type StagedCommitAction } from '../runtime/stagedCommitAction';
import type { PhilStagedCommitApprover } from '../hooks/usePhilStagedCommitApproval';
import { PhilCardShell } from './PhilCardShell';

type SurfaceEditAction = Extract<StagedCommitAction, { kind: 'surface_edit' }>;

export interface PhilSurfaceEditCardProps {
  action: SurfaceEditAction;
  /** False in read-only shared threads: the approve affordance is disabled. */
  allowApprove: boolean;
  /** Injected executor (usePhilStagedCommitApproval). */
  onApprove: PhilStagedCommitApprover;
  'data-testid'?: string;
}

type Phase = 'idle' | 'working' | 'done' | 'rejected';

const INK = 'var(--scene-ink, var(--ml-color-text-primary))';
const INK_MUTED = 'var(--scene-ink-muted, var(--ml-color-text-muted))';
const BORDER = 'var(--scene-border, var(--ml-color-border-subtle))';
const BORDER_STRONG = 'var(--scene-border, var(--ml-color-border-strong))';

export function PhilSurfaceEditCard({
  action,
  allowApprove,
  onApprove,
  'data-testid': testId = 'phil-surface-edit-card',
}: PhilSurfaceEditCardProps) {
  const desc = describeStagedCommit(action);
  const [phase, setPhase] = React.useState<Phase>('idle');
  const [receipt, setReceipt] = React.useState<PhilCommitOutcome | null>(null);
  const canApprove = allowApprove && phase === 'idle';
  const kindLabel = PROGRAM_SURFACE_MODULE_LABELS[action.moduleType];

  const onApproveClick = React.useCallback(async () => {
    if (!canApprove) return;
    setPhase('working');
    try {
      const result = await onApprove({
        kind: 'surface_edit',
        programId: action.programId,
        moduleType: action.moduleType,
        moduleTitle: action.moduleTitle,
      });
      setReceipt(result);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'The action could not be completed.';
      setReceipt({ ok: false, disabled: false, text: message });
    } finally {
      setPhase('done');
    }
  }, [canApprove, onApprove, action.programId, action.moduleType, action.moduleTitle]);

  const showControls = phase === 'idle' || phase === 'working';
  const footer =
    showControls || !allowApprove ? (
      <div style={{ width: '100%' }}>
        {showControls ? (
          <div style={{ display: 'flex', gap: '0.5rem' }}>
            <button
              type="button"
              data-testid="phil-surface-edit-approve"
              onClick={() => void onApproveClick()}
              disabled={!canApprove}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '0.35rem',
                padding: '0.45rem 0.85rem',
                borderRadius: 9,
                border: 'none',
                background: String(accentGlass(brand.gold).background),
                color: canApprove ? INK : INK_MUTED,
                fontSize: '0.76rem',
                fontWeight: 700,
                cursor: canApprove ? 'pointer' : 'not-allowed',
              }}
            >
              <ShieldCheck size={13} />
              {phase === 'working' ? 'Working…' : desc.approveLabel}
            </button>
            <button
              type="button"
              data-testid="phil-surface-edit-reject"
              onClick={() => setPhase('rejected')}
              disabled={phase !== 'idle'}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '0.3rem',
                padding: '0.45rem 0.75rem',
                borderRadius: 9,
                border: `1px solid ${BORDER_STRONG}`,
                background: String(neutralGlass().background),
                color: INK,
                fontSize: '0.76rem',
                fontWeight: 600,
                cursor: phase !== 'idle' ? 'not-allowed' : 'pointer',
              }}
            >
              <X size={13} />
              Reject
            </button>
          </div>
        ) : null}

        {!allowApprove ? (
          <div
            style={{
              marginTop: showControls ? '0.5rem' : 0,
              fontSize: '0.72rem',
              color: INK_MUTED,
              fontStyle: 'italic',
            }}
          >
            Approval is disabled in read-only shared threads.
          </div>
        ) : null}
      </div>
    ) : undefined;

  return (
    <PhilCardShell
      testId={testId}
      accentHex={workspaceAccent.phil}
      dataAttributes={{ 'data-commit-kind': 'surface_edit', 'data-phase': phase }}
      style={{ marginTop: '0.6rem', maxWidth: 480 }}
      icon={<ShieldCheck size={17} color={workspaceAccent.phil} />}
      title={desc.title}
      subtitle={
        <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.35rem' }}>
          <Check size={11} color={semantic.success} />
          <span style={{ fontWeight: 500 }}>Staged for your approval</span>
        </span>
      }
      footer={footer}
    >
      <div style={{ fontSize: '0.76rem', color: INK_MUTED, lineHeight: 1.5 }}>{desc.summary}</div>

      <div
        style={{ display: 'flex', gap: '0.35rem', marginTop: '0.6rem', flexWrap: 'wrap' }}
        data-testid="phil-surface-edit-module"
      >
        <span
          style={{
            fontSize: '0.72rem',
            fontWeight: 700,
            color: workspaceAccent.programs,
            background: tint(workspaceAccent.programs, 0.08),
            border: `1px solid ${tint(workspaceAccent.programs, 0.25)}`,
            borderRadius: 999,
            padding: '0.18rem 0.6rem',
          }}
        >
          + {action.moduleTitle}
        </span>
        <span
          style={{
            fontSize: '0.72rem',
            fontWeight: 600,
            color: INK_MUTED,
            border: `1px solid ${BORDER}`,
            borderRadius: 999,
            padding: '0.18rem 0.6rem',
          }}
        >
          {kindLabel}
        </span>
      </div>

      {phase === 'done' && receipt ? (
        <div
          data-testid="phil-surface-edit-receipt"
          style={{
            marginTop: '0.7rem',
            padding: '0.55rem 0.7rem',
            borderRadius: 10,
            background: String(neutralGlass().background),
            border: `1px solid ${
              receipt.ok ? tint(semantic.success, 0.3) : tint(workspaceAccent.phil, 0.3)
            }`,
            display: 'flex',
            gap: '0.4rem',
            alignItems: 'flex-start',
          }}
        >
          {receipt.ok ? (
            <Check size={13} color={semantic.success} style={{ marginTop: 2, flexShrink: 0 }} />
          ) : (
            <AlertCircle
              size={13}
              color={`var(--ml-color-warning, ${semantic.warningDeep})`}
              style={{ marginTop: 2, flexShrink: 0 }}
            />
          )}
          <span
            style={{
              fontSize: '0.74rem',
              color: receipt.ok
                ? `var(--ml-color-success, ${semantic.successDeep})`
                : `var(--ml-color-warning, ${semantic.warningDeep})`,
            }}
          >
            {receipt.text ||
              (receipt.ok ? 'Done.' : 'Nothing was written. Please review and try again.')}
          </span>
        </div>
      ) : null}

      {phase === 'rejected' ? (
        <div
          data-testid="phil-surface-edit-rejected"
          style={{
            marginTop: '0.7rem',
            fontSize: '0.74rem',
            color: INK_MUTED,
            fontStyle: 'italic',
          }}
        >
          Not approved. Nothing was written.
        </div>
      ) : null}
    </PhilCardShell>
  );
}
