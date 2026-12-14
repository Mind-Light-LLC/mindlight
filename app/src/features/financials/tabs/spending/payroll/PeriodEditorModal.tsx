import React, { useEffect, useState } from 'react';
import { Wallet } from 'lucide-react';
import DatePicker from '@components/ui/DatePicker';
import { Modal } from '@components/ui/Modal';
import { inputStyle, labelStyle } from '../../../components/formSurfaceStyles';
import { colors } from '@styles/tokens';
import {
  FINANCIAL_NEUTRAL_SURFACE,
  FINANCIAL_TAB_ACCENT,
} from '../../../theme/financialGlassTheme';
import { SplitLinesEditor } from './SplitLinesEditor';
import type { ProgramOption } from './SplitLinesEditor';
import {
  DRAFT_ERROR_COPY,
  buildSplitInserts,
  defaultDraftLines,
  sumAllocationPct,
  validatePeriodDraft,
  type PeriodDraft,
  type SplitDraftLine,
} from './payrollPeriodModel';

export type { ProgramOption };

type Props = {
  isOpen: boolean;
  initial?: PeriodDraft | null;
  programs: ProgramOption[];
  onClose: () => void;
  onSave: (draft: PeriodDraft, inserts: ReturnType<typeof buildSplitInserts>) => Promise<void>;
};

function emptyDraft(): PeriodDraft {
  return {
    period_start: '',
    period_end: '',
    employee_ref: '',
    total_gross: 0,
    lines: defaultDraftLines(),
  };
}

export function PeriodEditorModal({ isOpen, initial, programs, onClose, onSave }: Props) {
  const [draft, setDraft] = useState<PeriodDraft>(emptyDraft);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    setDraft(initial ?? emptyDraft());
    setError(null);
  }, [isOpen, initial]);

  const totalPct = sumAllocationPct(draft.lines);

  const updateLine = (key: string, patch: Partial<SplitDraftLine>) => {
    setDraft((prev) => ({
      ...prev,
      lines: prev.lines.map((line) => (line.key === key ? { ...line, ...patch } : line)),
    }));
  };

  const handleSave = async () => {
    const code = validatePeriodDraft(draft);
    if (code) {
      setError(DRAFT_ERROR_COPY[code]);
      return;
    }
    setSaving(true);
    setError(null);
    try {
      await onSave(draft, buildSplitInserts(draft));
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save payroll period');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      size="md"
      aria-label={initial ? 'Edit payroll period' : 'Add payroll period'}
    >
      <Modal.Header
        title={initial ? 'Edit payroll period' : 'Add payroll period'}
        icon={Wallet}
        onClose={onClose}
      />
      <Modal.Body padding="md">
        <p
          style={{
            margin: '0 0 1rem',
            fontSize: '0.78rem',
            color: 'var(--ml-color-text-muted, #888)',
          }}
        >
          Splits must total 100%. Inbox can match ADP-like ACH to these dates.
        </p>

        <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.75rem' }}>
            <label style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
              <span style={labelStyle}>Period start</span>
              <DatePicker
                aria-label="Period start"
                value={draft.period_start}
                onChange={(period_start) => setDraft((d) => ({ ...d, period_start }))}
              />
            </label>
            <label style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
              <span style={labelStyle}>Period end</span>
              <DatePicker
                aria-label="Period end"
                value={draft.period_end}
                onChange={(period_end) => setDraft((d) => ({ ...d, period_end }))}
              />
            </label>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.75rem' }}>
            <label style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
              <span style={labelStyle}>Gross payroll ($)</span>
              <input
                type="number"
                min={0}
                step="0.01"
                value={draft.total_gross || ''}
                onChange={(e) =>
                  setDraft((d) => ({ ...d, total_gross: Number(e.target.value) || 0 }))
                }
                style={inputStyle}
              />
            </label>
            <label style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
              <span style={labelStyle}>Employee / crew (optional)</span>
              <input
                type="text"
                value={draft.employee_ref}
                onChange={(e) => setDraft((d) => ({ ...d, employee_ref: e.target.value }))}
                placeholder="e.g. All staff"
                style={inputStyle}
              />
            </label>
          </div>

          <SplitLinesEditor
            lines={draft.lines}
            programs={programs}
            totalPct={totalPct}
            onUpdate={updateLine}
            onRemove={(key) =>
              setDraft((d) => ({ ...d, lines: d.lines.filter((l) => l.key !== key) }))
            }
            onAdd={() =>
              setDraft((d) => ({
                ...d,
                lines: [
                  ...d.lines,
                  {
                    key: `line-${Date.now()}`,
                    function_type: 'program',
                    program_id: null,
                    allocation_pct: 0,
                  },
                ],
              }))
            }
          />

          {error ? (
            <p
              style={{ margin: 0, fontSize: '0.8rem', color: colors.warningDark, fontWeight: 600 }}
            >
              {error}
            </p>
          ) : null}
        </div>
      </Modal.Body>
      <Modal.Footer align="end">
        <button
          type="button"
          onClick={onClose}
          style={{
            padding: '0.65rem 1.1rem',
            borderRadius: 12,
            border: '1px solid rgba(0,0,0,0.08)',
            background: FINANCIAL_NEUTRAL_SURFACE.background,
            fontWeight: 700,
            fontSize: '0.82rem',
            cursor: 'pointer',
          }}
        >
          Cancel
        </button>
        <button
          type="button"
          onClick={handleSave}
          disabled={saving}
          style={{
            padding: '0.65rem 1.25rem',
            borderRadius: 12,
            border: 'none',
            background: FINANCIAL_TAB_ACCENT,
            color: 'var(--ml-color-text-primary, #111827)',
            fontWeight: 700,
            fontSize: '0.82rem',
            cursor: saving ? 'wait' : 'pointer',
            opacity: saving ? 0.7 : 1,
          }}
        >
          {saving ? 'Saving…' : 'Save period'}
        </button>
      </Modal.Footer>
    </Modal>
  );
}
