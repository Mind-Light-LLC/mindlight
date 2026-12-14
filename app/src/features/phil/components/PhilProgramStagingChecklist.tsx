/**
 * PhilProgramStagingChecklist: multi-program staged review card for 2+ staged
 * `program_intake` drafts or `program-create` task actions. Zero `any`.
 */

import React from 'react';
import { AlertCircle, Check, Pencil, ShieldCheck, Wrench, X } from 'lucide-react';
import type { PhilCommitOutcome } from '@api';
import Checkbox from '@components/ui/Checkbox';
import { accentGlass, neutralGlass } from '@styles/accentGlass';
import { brand } from '@styles/palette';
import { proposeProgramIntakeTools } from '../runtime/programIntakeSurface';
import * as cl from '../runtime/stagedProgramChecklist';
import type { PhilStagedCommitApprover } from '../hooks/usePhilStagedCommitApproval';

export interface PhilProgramStagingChecklistProps {
  items: cl.StagedProgramDraftItem[];
  allowApprove: boolean;
  onApprove: PhilStagedCommitApprover;
  'data-testid'?: string;
}

type Phase = 'idle' | 'working' | 'done' | 'rejected';

const BDR = '1px solid var(--ml-color-border-subtle)';
const INK = 'var(--ml-color-text-primary)';
const MUTED = 'var(--ml-color-text-muted)';
const GOLD = 'var(--ml-color-accent-gold)';
const PILL = {
  border: BDR,
  background: 'var(--ml-color-surface-card)',
  color: MUTED,
  padding: '0.15rem 0.5rem',
};
const BOX = { border: BDR, background: 'var(--ml-color-surface-card)', color: INK };
const EDIT_BTN = {
  border: BDR,
  background: 'transparent',
  color: MUTED,
  padding: '0.15rem 0.5rem',
};
const META_ROW = 'mt-xs flex flex-wrap items-center gap-xs';
const BTN_CLS = 'rounded-lg px-sm py-2 text-xs font-semibold';
const tid = (suffix: string) => `phil-program-checklist-${suffix}`;

function buildRow(item: cl.StagedProgramDraftItem, edits: cl.ProgramInlineEdits, checked: boolean) {
  const payload = cl.applyInlineProgramEdits(item.payload, edits);
  const fields = cl.readProgramInlineEdits(payload);
  const bene = fields.targetBeneficiaries ? `For ${fields.targetBeneficiaries}` : '';
  const meta = [fields.category, fields.location, bene].filter(Boolean).join(' · ');
  return {
    id: item.id,
    fields,
    payload,
    checked,
    displayName: fields.name || item.name,
    summary: [fields.description, meta].filter(Boolean),
    tools: proposeProgramIntakeTools(payload),
    open: cl.computeOpenProgramFields(payload, item.missing),
  };
}

function renderStatus(tone: 'ok' | 'fail' | 'muted', text: string, id: string, boxed = false) {
  const color =
    tone === 'ok' ? 'var(--ml-color-success)' : tone === 'fail' ? 'var(--ml-color-danger)' : MUTED;
  const Icon = tone === 'ok' ? Check : tone === 'fail' ? AlertCircle : X;
  const cls = `flex items-center gap-xs text-xs ${boxed ? 'rounded-lg px-sm py-2' : 'mt-xs'}`;
  return (
    <div data-testid={id} className={cls} style={boxed ? { border: BDR, color } : { color }}>
      <Icon size={13} aria-hidden />
      {text}
    </div>
  );
}

function renderFooterStatus(phase: Phase, receiptsById: Record<string, PhilCommitOutcome>) {
  if (phase === 'rejected') {
    return renderStatus(
      'muted',
      'Dismissed. Nothing was written to your workspace.',
      tid('rejected'),
    );
  }
  const list = Object.values(receiptsById);
  if (phase !== 'done' || list.length === 0) return null;
  const ok = list.filter((r) => r.ok).length;
  const allOk = ok === list.length;
  const msg = allOk
    ? `Created ${ok} ${ok === 1 ? 'program' : 'programs'}.`
    : `Created ${ok} of ${list.length} selected programs (${list.length - ok} failed).`;
  return renderStatus(allOk ? 'ok' : 'fail', msg, tid('receipt'), true);
}

export function PhilProgramStagingChecklist({
  items,
  allowApprove,
  onApprove,
  'data-testid': testId = 'phil-program-staging-checklist',
}: PhilProgramStagingChecklistProps) {
  const [checkedById, setCheckedById] = React.useState<Record<string, boolean>>(() =>
    Object.fromEntries(items.map((i) => [i.id, i.checked])),
  );
  const [editsById, setEditsById] = React.useState<Record<string, cl.ProgramInlineEdits>>({});
  const [editingId, setEditingId] = React.useState<string | null>(null);
  const [phase, setPhase] = React.useState<Phase>('idle');
  const [receiptsById, setReceiptsById] = React.useState<Record<string, PhilCommitOutcome>>({});

  const rows = items.map((i) => buildRow(i, editsById[i.id] ?? {}, checkedById[i.id] ?? i.checked));
  const selectedRows = rows.filter((r) => r.checked);
  const idle = phase === 'idle';
  const working = phase === 'working';
  const canApprove = allowApprove && selectedRows.length > 0 && idle;

  const toggleCheck = (id: string) =>
    idle && setCheckedById((p) => ({ ...p, [id]: !(p[id] ?? true) }));
  const setField = (id: string, key: keyof cl.ProgramInlineEdits, val: string) =>
    setEditsById((p) => ({ ...p, [id]: { ...(p[id] ?? {}), [key]: val } }));

  const approveSelected = async () => {
    if (!canApprove) return;
    setEditingId(null);
    setPhase('working');
    const next: Record<string, PhilCommitOutcome> = {};
    for (const row of selectedRows) {
      try {
        next[row.id] = await onApprove({ kind: 'program_intake', payload: row.payload });
      } catch (err) {
        const text = err instanceof Error ? err.message : 'The action could not be completed.';
        next[row.id] = { ok: false, disabled: false, text };
      }
      setReceiptsById({ ...next });
    }
    setPhase('done');
  };

  const approveSt = {
    ...accentGlass(brand.gold),
    border: `1px solid ${GOLD}`,
    color: INK,
    cursor: canApprove ? 'pointer' : 'not-allowed',
    opacity: canApprove ? 1 : 0.55,
  };

  return (
    <div
      data-testid={testId}
      className="mt-sm overflow-hidden rounded-xl"
      style={{ ...neutralGlass(), border: '1px solid var(--ml-color-border-strong)' }}
    >
      <div
        className="flex flex-wrap items-center justify-between gap-2 px-md py-2"
        style={{ ...accentGlass(brand.gold), borderBottom: BDR }}
      >
        <div className="flex items-center gap-xs text-xs font-semibold" style={{ color: INK }}>
          <ShieldCheck size={16} aria-hidden style={{ color: GOLD }} />
          Staged programs ({items.length})
        </div>
        <span className="rounded-full text-xs" style={PILL}>
          Grounded in workspace record. Review before creating.
        </span>
      </div>
      <div className="grid gap-2 p-3">
        {rows.map((row, idx) => {
          const editing = editingId === row.id && idle;
          const receipt = receiptsById[row.id];
          return (
            <div
              key={row.id}
              data-testid={tid(`item-${idx}`)}
              className="flex items-start gap-2 rounded-lg p-3"
              style={{ ...BOX, opacity: row.checked ? 1 : 0.72 }}
            >
              <Checkbox
                checked={row.checked}
                disabled={!idle}
                onChange={() => toggleCheck(row.id)}
                data-testid={tid(`toggle-${idx}`)}
                aria-label={`Select ${row.displayName}`}
                style={{ marginTop: '0.18rem' }}
              />
              <div className="min-w-0 flex-1 text-xs">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold" style={{ color: INK }}>
                    {row.displayName}
                  </span>
                  {idle && (
                    <button
                      type="button"
                      data-testid={tid(`edit-${idx}`)}
                      onClick={() => setEditingId(editing ? null : row.id)}
                      className="inline-flex cursor-pointer items-center gap-1 rounded font-medium"
                      style={EDIT_BTN}
                    >
                      <Pencil size={11} aria-hidden />
                      {editing ? 'Done' : 'Edit'}
                    </button>
                  )}
                </div>
                {row.summary.map((line) => (
                  <div key={line} className="mt-xs" style={{ color: MUTED }}>
                    {line}
                  </div>
                ))}
                {row.tools && (
                  <div
                    data-testid={tid(`tools-${idx}`)}
                    className={META_ROW}
                    style={{ color: INK }}
                  >
                    <Wrench size={11} aria-hidden style={{ color: GOLD, flexShrink: 0 }} />
                    Suggested tools: {row.tools.titles.join(', ')}
                  </div>
                )}
                {row.open.length > 0 && (
                  <div
                    data-testid={tid(`missing-${idx}`)}
                    className={META_ROW}
                    style={{ color: MUTED }}
                  >
                    Still open:
                    {row.open.map((f) => (
                      <span key={f} className="rounded-full" style={PILL}>
                        {f}
                      </span>
                    ))}
                  </div>
                )}
                {editing && (
                  <div
                    className="mt-2 grid gap-xs"
                    style={{ borderTop: BDR, color: MUTED, paddingTop: '0.5rem' }}
                  >
                    {cl.PROGRAM_INLINE_EDIT_FIELDS.map((f) => (
                      <label key={f.key} className="grid gap-xs">
                        {f.label}
                        <input
                          type="text"
                          value={editsById[row.id]?.[f.key] ?? row.fields[f.key]}
                          placeholder={f.placeholder}
                          onChange={(e) => setField(row.id, f.key, e.target.value)}
                          data-testid={tid(`input-${idx}-${f.key}`)}
                          className="w-full rounded px-sm"
                          style={{ ...BOX, paddingTop: '0.25rem', paddingBottom: '0.25rem' }}
                        />
                      </label>
                    ))}
                  </div>
                )}
                {receipt &&
                  renderStatus(receipt.ok ? 'ok' : 'fail', receipt.text, tid(`receipt-${idx}`))}
              </div>
            </div>
          );
        })}
        {(idle || working) && (
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <button
              type="button"
              data-testid={tid('approve')}
              disabled={!canApprove}
              onClick={() => void approveSelected()}
              className={BTN_CLS}
              style={approveSt}
            >
              {working ? 'Creating...' : `Create selected (${selectedRows.length})`}
            </button>
            <button
              type="button"
              data-testid={tid('reject')}
              disabled={working}
              onClick={() => setPhase('rejected')}
              className={BTN_CLS}
              style={{ ...EDIT_BTN, cursor: working ? 'not-allowed' : 'pointer' }}
            >
              Dismiss
            </button>
            {!allowApprove && (
              <span style={{ color: MUTED }}>Requires workspace edit permission.</span>
            )}
          </div>
        )}
        {renderFooterStatus(phase, receiptsById)}
      </div>
    </div>
  );
}
