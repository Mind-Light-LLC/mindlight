import React from 'react';
import { Plus, Trash2 } from 'lucide-react';
import CustomSelect from '@components/ui/CustomSelect';
import { inputStyle, labelStyle } from '../../../components/formSurfaceStyles';
import { colors } from '@styles/tokens';
import {
  FINANCIAL_NEUTRAL_SURFACE,
  FINANCIAL_TAB_ACCENT,
} from '../../../theme/financialGlassTheme';
import {
  FUNCTION_LABELS,
  FUNCTION_TYPES,
  type PayrollFunctionType,
  type SplitDraftLine,
} from './payrollPeriodModel';
export type ProgramOption = { id: string; name: string };

const cancelBtn: React.CSSProperties = {
  padding: '0.65rem 1.1rem',
  borderRadius: 12,
  border: '1px solid rgba(0,0,0,0.08)',
  background: FINANCIAL_NEUTRAL_SURFACE.background,
  fontWeight: 700,
  fontSize: '0.82rem',
  cursor: 'pointer',
};

export function SplitLinesEditor({
  lines,
  programs,
  totalPct,
  onUpdate,
  onRemove,
  onAdd,
}: {
  lines: SplitDraftLine[];
  programs: ProgramOption[];
  totalPct: number;
  onUpdate: (key: string, patch: Partial<SplitDraftLine>) => void;
  onRemove: (key: string) => void;
  onAdd: () => void;
}) {
  return (
    <div>
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          marginBottom: '0.6rem',
        }}
      >
        <span style={{ ...labelStyle, margin: 0 }}>Functional split</span>
        <span
          style={{
            fontSize: '0.75rem',
            fontWeight: 700,
            color: Math.abs(totalPct - 100) <= 0.02 ? FINANCIAL_TAB_ACCENT : colors.warningDark,
          }}
        >
          {totalPct.toFixed(1)}% / 100%
        </span>
      </div>

      <div style={{ display: 'flex', flexDirection: 'column', gap: '0.55rem' }}>
        {lines.map((line) => (
          <div
            key={line.key}
            style={{
              display: 'grid',
              gridTemplateColumns: '1.1fr 1.2fr 0.7fr auto',
              gap: '0.45rem',
              alignItems: 'center',
            }}
          >
            <CustomSelect
              value={line.function_type}
              onChange={(e) =>
                onUpdate(line.key, {
                  function_type: e.target.value as PayrollFunctionType,
                  program_id: e.target.value === 'program' ? line.program_id : null,
                })
              }
              style={{ ...inputStyle }}
            >
              {FUNCTION_TYPES.map((ft) => (
                <option key={ft} value={ft}>
                  {FUNCTION_LABELS[ft]}
                </option>
              ))}
            </CustomSelect>
            {line.function_type === 'program' ? (
              <CustomSelect
                value={line.program_id ?? ''}
                onChange={(e) => onUpdate(line.key, { program_id: e.target.value || null })}
                style={{ ...inputStyle }}
              >
                <option value="">Select program</option>
                {programs.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </CustomSelect>
            ) : (
              <div
                style={{
                  fontSize: '0.75rem',
                  color: 'var(--ml-color-text-muted, #999)',
                  paddingLeft: 4,
                }}
              >
                Org-wide
              </div>
            )}
            <input
              type="number"
              min={0}
              max={100}
              step="0.01"
              value={line.allocation_pct}
              onChange={(e) => onUpdate(line.key, { allocation_pct: Number(e.target.value) || 0 })}
              style={{ ...inputStyle, padding: '0.55rem 0.65rem' }}
              aria-label="Allocation percent"
            />
            <button
              type="button"
              aria-label="Remove split"
              onClick={() => onRemove(line.key)}
              style={{ ...cancelBtn, padding: 8, color: 'var(--ml-color-text-muted, #888)' }}
            >
              <Trash2 size={14} />
            </button>
          </div>
        ))}
      </div>

      <button
        type="button"
        onClick={onAdd}
        style={{
          marginTop: '0.75rem',
          display: 'inline-flex',
          alignItems: 'center',
          gap: 6,
          border: 'none',
          background: 'transparent',
          color: FINANCIAL_TAB_ACCENT,
          fontWeight: 700,
          fontSize: '0.8rem',
          cursor: 'pointer',
          padding: 0,
        }}
      >
        <Plus size={14} /> Add split line
      </button>
    </div>
  );
}
