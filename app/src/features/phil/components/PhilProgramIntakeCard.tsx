/**
 * PhilProgramIntakeCard: the approve -> create affordance for a staged
 * `program_intake` draft (the edge skill stages `toCreateData(draft)` through
 * the mirrored blueprint contract; this card is the client half that finally
 * renders it).
 *
 * Governance contract (load-bearing, same as PhilStagedCommitCard):
 *   - Rendering executes NOTHING. Only the explicit human click on the approve
 *     button calls `onApprove`, which routes to the governed `program-create`
 *     assistant action. Reject calls no endpoint and writes nothing.
 *   - The card lists the starting tools approval will compose, derived from the
 *     SAME deterministic proposer the approval path runs, so what is shown is
 *     what is written.
 *   - Still-open fields the skill named are listed honestly instead of guessed.
 *
 * Kept as its own component rather than another branch in PhilStagedCommitCard,
 * which already sits at the modularity cap. Mind Light tokens (gold approve,
 * emerald program accents). No `any`. No em dashes.
 */

import React from 'react';
import { ShieldCheck, Check, AlertCircle, Pencil, X } from 'lucide-react';
import type { PhilCommitOutcome } from '@api';
import { neutralGlass, accentGlass } from '@styles/accentGlass';
import { brand } from '@styles/palette';
import { describeStagedCommit, type StagedCommitAction } from '../runtime/stagedCommitAction';
import { proposeProgramIntakeTools } from '../runtime/programIntakeSurface';
import {
  PROGRAM_INLINE_EDIT_FIELDS,
  applyInlineProgramEdits,
  computeOpenProgramFields,
  readProgramInlineEdits,
  type ProgramInlineEdits,
} from '../runtime/stagedProgramChecklist';
import type { PhilStagedCommitApprover } from '../hooks/usePhilStagedCommitApproval';

const GOLD = '#D4AF37';
const EMERALD = '#059669';

const INLINE_BDR = '1px solid var(--ml-color-border-subtle)';
const EDIT_ST = {
  border: INLINE_BDR,
  background: 'var(--ml-color-surface-card)',
  color: 'var(--ml-color-text-primary)',
} as const;
const MISSING_ST = {
  border: '1px solid rgba(0,0,0,0.10)',
  color: 'var(--ml-color-text-muted, #64748b)',
} as const;

type ProgramIntakeAction = Extract<StagedCommitAction, { kind: 'program_intake' }>;

export interface PhilProgramIntakeCardProps {
  action: ProgramIntakeAction;
  /** False in read-only shared threads: the approve affordance is disabled. */
  allowApprove: boolean;
  /** Injected executor (usePhilStagedCommitApproval). */
  onApprove: PhilStagedCommitApprover;
  'data-testid'?: string;
}

type Phase = 'idle' | 'working' | 'done' | 'rejected';

const surface: React.CSSProperties = {
  borderRadius: 14,
  background: String(neutralGlass().background),
  border: '1px solid rgba(0,0,0,0.06)',
  marginTop: '0.6rem',
  maxWidth: 480,
  overflow: 'hidden',
};

function renderInlineFields(
  edits: ProgramInlineEdits,
  fieldValues: Record<keyof ProgramInlineEdits, string>,
  setEdits: React.Dispatch<React.SetStateAction<ProgramInlineEdits>>,
) {
  return (
    <div className="mt-sm grid gap-xs" style={{ borderTop: INLINE_BDR, paddingTop: '0.5rem' }}>
      {PROGRAM_INLINE_EDIT_FIELDS.map((field) => (
        <label
          key={field.key}
          className="grid gap-xs text-xs"
          style={{ color: 'var(--ml-color-text-muted)' }}
        >
          {field.label}
          <input
            type="text"
            value={edits[field.key] ?? fieldValues[field.key]}
            placeholder={field.placeholder}
            onChange={(e) => setEdits((prev) => ({ ...prev, [field.key]: e.target.value }))}
            data-testid={`phil-program-intake-input-${field.key}`}
            className="w-full rounded px-sm text-xs"
            style={{ ...EDIT_ST, paddingTop: '0.25rem', paddingBottom: '0.25rem' }}
          />
        </label>
      ))}
    </div>
  );
}

export function PhilProgramIntakeCard({
  action,
  allowApprove,
  onApprove,
  'data-testid': testId = 'phil-program-intake-card',
}: PhilProgramIntakeCardProps) {
  const [phase, setPhase] = React.useState<Phase>('idle');
  const [receipt, setReceipt] = React.useState<PhilCommitOutcome | null>(null);
  const [editing, setEditing] = React.useState(false);
  const [edits, setEdits] = React.useState<ProgramInlineEdits>({});

  const effectivePayload = React.useMemo(
    () => applyInlineProgramEdits(action.payload, edits),
    [action.payload, edits],
  );
  const effectiveName =
    typeof effectivePayload.name === 'string' && effectivePayload.name.trim().length > 0
      ? effectivePayload.name.trim()
      : action.name;
  const desc = React.useMemo(
    () => describeStagedCommit({ ...action, name: effectiveName, payload: effectivePayload }),
    [action, effectiveName, effectivePayload],
  );
  const fieldValues = React.useMemo(
    () => readProgramInlineEdits(effectivePayload),
    [effectivePayload],
  );
  const openFields = React.useMemo(
    () => computeOpenProgramFields(effectivePayload, action.missing),
    [effectivePayload, action.missing],
  );

  // Same deterministic proposer the approval path merges, so this list IS the
  // write. Recomputes deterministically when inline edits update payload fields.
  const tools = React.useMemo(
    () => proposeProgramIntakeTools(effectivePayload),
    [effectivePayload],
  );

  const canApprove = allowApprove && phase === 'idle';

  const onApproveClick = React.useCallback(async () => {
    if (!canApprove) return;
    setEditing(false);
    setPhase('working');
    try {
      const result = await onApprove({ kind: 'program_intake', payload: effectivePayload });
      setReceipt(result);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'The action could not be completed.';
      setReceipt({ ok: false, disabled: false, text: message });
    } finally {
      setPhase('done');
    }
  }, [canApprove, onApprove, effectivePayload]);

  return (
    <div style={surface} data-testid={testId} data-commit-kind="program_intake" data-phase={phase}>
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: '0.6rem',
          padding: '0.85rem 1rem',
          borderBottom: '1px solid rgba(0,0,0,0.05)',
        }}
      >
        <div
          style={{
            width: 34,
            height: 34,
            borderRadius: 9,
            background: `${GOLD}14`,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            flexShrink: 0,
          }}
        >
          <ShieldCheck size={17} color={GOLD} />
        </div>
        <div style={{ flex: 1, minWidth: 0 }}>
          <div
            style={{
              fontSize: '0.84rem',
              fontWeight: 700,
              color: 'var(--ml-color-text-primary, #1a1a1a)',
            }}
          >
            {desc.title}
          </div>
          <div
            style={{ display: 'flex', alignItems: 'center', gap: '0.35rem', marginTop: '0.1rem' }}
          >
            <Check size={11} color="#22C55E" />
            <span
              style={{
                fontSize: '0.72rem',
                color: 'var(--ml-color-text-muted, #6B7280)',
                fontWeight: 500,
              }}
            >
              Staged for your approval
            </span>
          </div>
        </div>
        {phase === 'idle' ? (
          <button
            type="button"
            data-testid="phil-program-intake-edit"
            onClick={() => setEditing((v) => !v)}
            className="inline-flex cursor-pointer items-center gap-xs rounded-md px-sm text-xs font-medium"
            style={{
              border: INLINE_BDR,
              background: 'transparent',
              color: 'var(--ml-color-text-muted)',
              paddingTop: '0.2rem',
              paddingBottom: '0.2rem',
            }}
          >
            <Pencil size={11} aria-hidden />
            <span>{editing ? 'Done' : 'Edit'}</span>
          </button>
        ) : null}
      </div>

      <div style={{ padding: '0.75rem 1rem' }}>
        <div
          style={{
            fontSize: '0.76rem',
            color: 'var(--ml-color-text-muted, #57534e)',
            lineHeight: 1.5,
          }}
        >
          {desc.summary}
        </div>

        {tools ? (
          <div style={{ marginTop: '0.7rem' }} data-testid="phil-program-intake-tools">
            <div
              style={{
                fontSize: '0.74rem',
                fontWeight: 800,
                color: 'var(--ml-color-text-primary, #1a1a1a)',
                marginBottom: '0.3rem',
              }}
            >
              Suggested tools
            </div>
            <ul
              style={{
                margin: 0,
                paddingLeft: '1.05rem',
                display: 'flex',
                flexDirection: 'column',
                gap: 2,
              }}
            >
              {tools.rationale.map((line) => (
                <li
                  key={line}
                  style={{ fontSize: '0.74rem', color: 'var(--ml-color-text-muted, #57534e)' }}
                >
                  <span style={{ color: EMERALD, fontWeight: 700 }}>
                    {line.split(':')[0] ?? line}
                  </span>
                  {line.includes(':') ? `:${line.slice(line.indexOf(':') + 1)}` : null}
                </li>
              ))}
            </ul>
          </div>
        ) : null}

        {openFields.length > 0 ? (
          <div className="mt-sm flex flex-wrap gap-1" data-testid="phil-program-intake-missing">
            {openFields.map((field) => (
              <span
                key={field}
                className="rounded-full px-sm text-xs font-bold"
                style={{ ...MISSING_ST, paddingTop: '0.15rem', paddingBottom: '0.15rem' }}
              >
                Still open: {field}
              </span>
            ))}
          </div>
        ) : null}

        {editing && phase === 'idle' ? renderInlineFields(edits, fieldValues, setEdits) : null}

        {phase === 'done' && receipt ? (
          <div
            data-testid="phil-program-intake-receipt"
            style={{
              marginTop: '0.7rem',
              padding: '0.55rem 0.7rem',
              borderRadius: 10,
              background: String(neutralGlass().background),
              border: `1px solid ${receipt.ok ? 'rgba(34,197,94,0.3)' : 'rgba(212,175,55,0.3)'}`,
              display: 'flex',
              gap: '0.4rem',
              alignItems: 'flex-start',
            }}
          >
            {receipt.ok ? (
              <Check size={13} color="#16A34A" style={{ marginTop: 2, flexShrink: 0 }} />
            ) : (
              <AlertCircle
                size={13}
                color="var(--ml-color-danger-ink, #B45309)"
                style={{ marginTop: 2, flexShrink: 0 }}
              />
            )}
            <span
              style={{
                fontSize: '0.74rem',
                color: receipt.ok
                  ? 'var(--ml-color-success-ink, #166534)'
                  : 'var(--ml-color-danger-ink, #92400E)',
              }}
            >
              {receipt.text ||
                (receipt.ok ? 'Done.' : 'Nothing was written. Please review and try again.')}
            </span>
          </div>
        ) : null}

        {phase === 'rejected' ? (
          <div
            data-testid="phil-program-intake-rejected"
            style={{
              marginTop: '0.7rem',
              fontSize: '0.74rem',
              color: 'var(--ml-color-text-primary, #6B7280)',
              fontStyle: 'italic',
            }}
          >
            Not approved. Nothing was written.
          </div>
        ) : null}

        {phase === 'idle' || phase === 'working' ? (
          <div style={{ display: 'flex', gap: '0.5rem', marginTop: '0.8rem' }}>
            <button
              type="button"
              data-testid="phil-program-intake-approve"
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
                color: canApprove ? '#1a1a1a' : 'var(--ml-color-text-muted, #A8A29E)',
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
              data-testid="phil-program-intake-reject"
              onClick={() => setPhase('rejected')}
              disabled={phase !== 'idle'}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '0.3rem',
                padding: '0.45rem 0.75rem',
                borderRadius: 9,
                border: '1px solid rgba(20,18,13,0.14)',
                background: String(neutralGlass().background),
                color: 'var(--ml-color-text-primary, #57534e)',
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
              marginTop: '0.5rem',
              fontSize: '0.72rem',
              color: 'var(--ml-color-text-muted, #94a3b8)',
              fontStyle: 'italic',
            }}
          >
            Approval is disabled in read-only shared threads.
          </div>
        ) : null}
      </div>
    </div>
  );
}
