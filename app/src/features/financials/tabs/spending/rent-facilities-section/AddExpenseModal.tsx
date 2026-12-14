import React, { useEffect, useId, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { motion } from 'framer-motion';
import { Building2, X } from 'lucide-react';
import { financialsApi } from '@api/domains/financials';
import {
  ModalDepthContext,
  useEscapeToClose,
  useFocusTrap,
  useModalDepth,
  useModalZIndex,
  useOverlayStack,
  useScrollLock,
} from '@components/ui/modal/useModalContract';
import {
  FINANCIAL_NEUTRAL_SURFACE,
  FINANCIAL_TAB_ACCENT,
} from '../../../theme/financialGlassTheme';
import {
  AddExpenseFormFields,
  buildInitialExpenseForm,
  type ExpenseFormState,
} from './AddExpenseFormFields';
import {
  calculateNextDue,
  cancelBtnStyle,
  defaultFrequencyForCategory,
  encodeRecurringNotes,
  type AddExpenseModalProps,
  type VendorOption,
} from './helpers';

/**
 * On the Modal contract since 2026-09-02 (D1.1b): portalled to `document.body`,
 * layered on the `modal` rung, labelled by its heading, focus trapped and
 * restored, Escape closes the topmost overlay only.
 */
export const AddExpenseModal = ({
  isOpen,
  onClose,
  onAdd,
  onUpdate,
  initialExpense = null,
  nonprofitId = null,
  vendors,
  category,
}: AddExpenseModalProps) => {
  const initialCategory = category || 'rent';
  const isEdit = Boolean(initialExpense?.id);
  const dialogRef = useRef<HTMLDivElement>(null);
  const titleId = useId();
  const providerListId = useId();
  const depth = useModalDepth();
  const resolvedZIndex = useModalZIndex('modal');
  const overlayId = useOverlayStack(isOpen, depth);
  useScrollLock(isOpen);
  useEscapeToClose(isOpen, overlayId, onClose, true);
  useFocusTrap(isOpen, dialogRef);

  const [form, setForm] = useState<ExpenseFormState>(() =>
    buildInitialExpenseForm(initialExpense, initialCategory),
  );
  const [loadedVendors, setLoadedVendors] = useState<VendorOption[]>([]);

  useEffect(() => {
    if (!isOpen) return;
    setForm(buildInitialExpenseForm(initialExpense, initialCategory));
  }, [isOpen, initialExpense, initialCategory]);

  useEffect(() => {
    if (!isOpen || vendors || !nonprofitId) return undefined;
    let active = true;
    void financialsApi.listVendors(nonprofitId).then((res) => {
      if (!active || !Array.isArray(res.data)) return;
      const mapped = (res.data as Array<{ id?: string; name?: string }>)
        .map((v) => ({ id: String(v.id ?? ''), name: String(v.name ?? '').trim() }))
        .filter((v) => v.id && v.name);
      setLoadedVendors(mapped);
    });
    return () => {
      active = false;
    };
  }, [isOpen, nonprofitId, vendors]);

  const vendorOptions = vendors ?? loadedVendors;

  const setCategory = (next: string) => {
    setForm((p) => ({
      ...p,
      category: next,
      frequency: p.category === next ? p.frequency : defaultFrequencyForCategory(next),
    }));
  };

  const handleSubmit = async () => {
    const parsedAmount = parseFloat(form.amount);
    if (!form.name.trim() || !Number.isFinite(parsedAmount) || parsedAmount <= 0) return;
    const dueDayNum = parseInt(form.dueDay, 10) || 1;
    const payload = {
      name: form.name.trim(),
      amount: Math.round(parsedAmount * 100),
      frequency: form.frequency,
      due_day: dueDayNum,
      category: form.category,
      allocation_basis: form.allocation_basis || null,
      notes: encodeRecurringNotes({
        provider: form.provider,
        quote: form.quote,
        notes: form.notes,
      }),
      status: initialExpense?.status || 'active',
      next_due: calculateNextDue(dueDayNum).split('T')[0],
    };
    if (isEdit && initialExpense?.id && onUpdate) {
      await onUpdate(initialExpense.id, payload);
    } else {
      await onAdd(payload);
    }
    setForm(buildInitialExpenseForm(null, initialCategory));
    onClose();
  };

  if (!isOpen || typeof document === 'undefined') return null;

  const canSubmit = Boolean(form.name.trim() && form.amount && parseFloat(form.amount) > 0);

  return createPortal(
    <ModalDepthContext.Provider value={depth + 1}>
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        style={{
          position: 'fixed',
          inset: 0,
          background: 'var(--ml-glass-overlay-scrim, rgba(0,0,0,0.5))',
          backdropFilter: 'blur(8px)',
          zIndex: resolvedZIndex,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          padding: '1.5rem',
        }}
        onClick={onClose}
      >
        <motion.div
          ref={dialogRef}
          role="dialog"
          aria-modal="true"
          aria-labelledby={titleId}
          tabIndex={-1}
          initial={{ scale: 0.94, opacity: 0, y: 16 }}
          animate={{ scale: 1, opacity: 1, y: 0 }}
          onClick={(e) => e.stopPropagation()}
          style={{
            background: FINANCIAL_NEUTRAL_SURFACE.background,
            borderRadius: '28px',
            width: '100%',
            maxWidth: '540px',
            maxHeight: '90vh',
            overflow: 'auto',
            boxShadow: '0 40px 100px rgba(0,0,0,0.2)',
            outline: 'none',
          }}
        >
          <div
            style={{
              padding: '1.35rem 1.85rem',
              borderBottom: '1px solid var(--ml-color-border-subtle, rgba(0,0,0,0.06))',
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
              <div
                style={{
                  width: 40,
                  height: 40,
                  borderRadius: 12,
                  background: 'rgba(34, 197, 94, 0.1)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <Building2 size={20} color={FINANCIAL_TAB_ACCENT} />
              </div>
              <h3
                id={titleId}
                style={{
                  fontSize: '1.1rem',
                  fontWeight: 800,
                  margin: 0,
                  color: 'var(--ml-color-text-primary)',
                }}
              >
                {isEdit ? 'Edit Recurring Expense' : 'Add Recurring Expense'}
              </h3>
            </div>
            <motion.button
              type="button"
              whileHover={{ scale: 1.1 }}
              whileTap={{ scale: 0.9 }}
              onClick={onClose}
              aria-label="Close"
              style={{
                width: 32,
                height: 32,
                borderRadius: '50%',
                border: '1px solid var(--ml-color-border-subtle, rgba(0,0,0,0.08))',
                background: FINANCIAL_NEUTRAL_SURFACE.background,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                cursor: 'pointer',
              }}
            >
              <X size={16} color="var(--ml-color-text-muted)" />
            </motion.button>
          </div>

          <AddExpenseFormFields
            form={form}
            setForm={setForm}
            setCategory={setCategory}
            vendorOptions={vendorOptions}
            providerListId={providerListId}
          />

          <div
            style={{
              padding: '1.15rem 1.85rem',
              borderTop: '1px solid var(--ml-color-border-subtle, rgba(0,0,0,0.06))',
              display: 'flex',
              justifyContent: 'flex-end',
              gap: '0.75rem',
            }}
          >
            <button type="button" onClick={onClose} style={cancelBtnStyle}>
              Cancel
            </button>
            <motion.button
              type="button"
              whileHover={{ scale: 1.02 }}
              whileTap={{ scale: 0.98 }}
              onClick={() => void handleSubmit()}
              disabled={!canSubmit}
              style={{
                padding: '0.65rem 1.5rem',
                borderRadius: 12,
                border: 'none',
                background: canSubmit ? FINANCIAL_TAB_ACCENT : FINANCIAL_NEUTRAL_SURFACE.background,
                color: canSubmit ? 'var(--text-inverse)' : 'var(--ml-color-text-muted)',
                fontSize: '0.85rem',
                fontWeight: 700,
                cursor: canSubmit ? 'pointer' : 'not-allowed',
              }}
            >
              {isEdit ? 'Save Changes' : 'Add Expense'}
            </motion.button>
          </div>
        </motion.div>
      </motion.div>
    </ModalDepthContext.Provider>,
    document.body,
  );
};
