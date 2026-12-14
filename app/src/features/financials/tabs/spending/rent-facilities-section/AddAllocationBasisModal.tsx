import React, { useEffect, useState } from 'react';
import { PieChart } from 'lucide-react';
import CustomSelect from '@components/ui/CustomSelect';
import DatePicker from '@components/ui/DatePicker';
import Modal from '@components/ui/Modal';
import { inputStyle, labelStyle } from '../../../components/formSurfaceStyles';
import { FINANCIAL_TAB_ACCENT } from '../../../theme/financialGlassTheme';
import {
  ALLOCATION_BASIS_OPTIONS,
  draftFromAllocationBasis,
  emptyAllocationBasisDraft,
  parseSplit,
  validateAllocationBasisDraft,
  type AllocationBasisDraft,
  type AllocationBasisRow,
  type AllocationBasisSavePayload,
} from './allocationBasisModel';
import { cancelBtnStyle } from './helpers';

export interface AddAllocationBasisModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSave: (draft: AllocationBasisSavePayload) => Promise<void>;
  initialBasis?: AllocationBasisRow | null;
}

export const AddAllocationBasisModal = ({
  isOpen,
  onClose,
  onSave,
  initialBasis = null,
}: AddAllocationBasisModalProps) => {
  const [form, setForm] = useState<AllocationBasisDraft>(() =>
    initialBasis ? draftFromAllocationBasis(initialBasis) : emptyAllocationBasisDraft(),
  );
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    setForm(initialBasis ? draftFromAllocationBasis(initialBasis) : emptyAllocationBasisDraft());
    setError(null);
  }, [isOpen, initialBasis]);

  const handleSubmit = async () => {
    const reason = validateAllocationBasisDraft(form);
    if (reason) {
      setError(reason);
      return;
    }
    const split = parseSplit(form);
    if (!split) return;
    setSaving(true);
    setError(null);
    try {
      await onSave({
        name: form.name,
        basis_type: form.basis_type,
        effective_from: form.effective_from,
        note: form.note,
        ...split,
      });
      setForm(emptyAllocationBasisDraft());
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save allocation basis');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal isOpen={isOpen} onClose={onClose} size="md">
      <Modal.Header
        title={initialBasis ? 'Edit allocation basis' : 'Allocation basis'}
        icon={PieChart}
        onClose={onClose}
      />
      <Modal.Body>
        <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
          <div>
            <label style={labelStyle}>Name *</label>
            <input
              aria-label="Basis name"
              value={form.name}
              onChange={(e) => setForm((p) => ({ ...p, name: e.target.value }))}
              placeholder="e.g. HQ occupancy by sq ft"
              style={inputStyle}
            />
          </div>
          <div>
            <label style={labelStyle}>Basis type</label>
            <CustomSelect
              aria-label="Basis type"
              value={form.basis_type}
              onChange={(e) =>
                setForm((p) => ({
                  ...p,
                  basis_type: e.target.value as AllocationBasisDraft['basis_type'],
                }))
              }
              style={{ ...inputStyle }}
            >
              {ALLOCATION_BASIS_OPTIONS.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.label}
                </option>
              ))}
            </CustomSelect>
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '0.75rem' }}>
            {(
              [
                ['program_pct', 'Program %'],
                ['management_pct', 'Management %'],
                ['fundraising_pct', 'Fundraising %'],
              ] as const
            ).map(([key, label]) => (
              <div key={key}>
                <label style={labelStyle}>{label}</label>
                <input
                  aria-label={label}
                  type="number"
                  step="0.01"
                  value={form[key]}
                  onChange={(e) => setForm((p) => ({ ...p, [key]: e.target.value }))}
                  style={inputStyle}
                />
              </div>
            ))}
          </div>
          <div>
            <label style={labelStyle}>Effective from</label>
            <DatePicker
              aria-label="Effective from"
              value={form.effective_from}
              onChange={(effective_from) => setForm((p) => ({ ...p, effective_from }))}
            />
          </div>
          <div>
            <label style={labelStyle}>Note</label>
            <input
              aria-label="Basis note"
              value={form.note}
              onChange={(e) => setForm((p) => ({ ...p, note: e.target.value }))}
              placeholder="Auditor rationale, floor plan, FTE count"
              style={inputStyle}
            />
          </div>
          {error ? (
            <p
              style={{
                margin: 0,
                fontSize: '0.8rem',
                color: 'var(--ml-color-danger)',
                fontWeight: 600,
              }}
            >
              {error}
            </p>
          ) : null}
        </div>
      </Modal.Body>
      <Modal.Footer align="end">
        <button type="button" onClick={onClose} style={cancelBtnStyle}>
          Cancel
        </button>
        <button
          type="button"
          onClick={() => void handleSubmit()}
          disabled={saving}
          style={{
            padding: '0.65rem 1.5rem',
            borderRadius: '12px',
            border: 'none',
            background: FINANCIAL_TAB_ACCENT,
            color: 'var(--ml-color-text-inverse, #fff)',
            fontSize: '0.85rem',
            fontWeight: 700,
            cursor: saving ? 'wait' : 'pointer',
            opacity: saving ? 0.7 : 1,
          }}
        >
          {saving ? 'Saving...' : initialBasis ? 'Save changes' : 'Save basis'}
        </button>
      </Modal.Footer>
    </Modal>
  );
};
