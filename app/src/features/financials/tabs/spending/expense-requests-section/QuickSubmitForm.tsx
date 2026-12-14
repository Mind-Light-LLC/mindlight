import { useId, useRef, useState } from 'react';
import { uploadWorkspaceFile } from '@api';
import { motion } from 'framer-motion';
import { Send, DollarSign, X } from 'lucide-react';
import DatePicker from '@components/ui/DatePicker';
import { inputStyle, labelStyle } from '../../../components/formSurfaceStyles';

import {
  EXPENSE_CATEGORIES,
  EXPENSE_FORM_GRID_STYLE,
  EXPENSE_FORM_ICON_STYLE,
  expenseSubmitButtonStyle,
  type QuickSubmitFormProps,
} from './helpers';
import { ReceiptField } from './ReceiptField';
import { useExpenseSubmission } from './useExpenseSubmission';

import { FINANCIAL_NEUTRAL_SURFACE } from '../../../theme/financialGlassTheme';
export const QuickSubmitForm = ({ onSubmit, onCancel, nonprofitId }: QuickSubmitFormProps) => {
  const formId = useId();
  const [receiptFile, setReceiptFile] = useState<File | null>(null);
  const uploadedReceipt = useRef<{ file: File; nonprofitId: string; url: string } | null>(null);
  const {
    form,
    updateForm,
    uploadError,
    submitError,
    runSubmission,
    isPending,
    clearUploadError,
    isSubmitting,
    uploading,
  } = useExpenseSubmission();
  const canSubmit = Boolean(form.description.trim() && form.amount) && !isSubmitting;

  const handlePickReceipt = (file: File | null) => {
    if (isPending()) return;
    uploadedReceipt.current = null;
    setReceiptFile(file);
    clearUploadError();
  };

  const handleSubmit = () =>
    runSubmission(async (setPhase) => {
      let receiptUrl: string | null = null;
      if (receiptFile && nonprofitId) {
        setPhase('uploading');
        const cached = uploadedReceipt.current;
        if (cached?.file === receiptFile && cached.nonprofitId === nonprofitId) {
          receiptUrl = cached.url;
        } else {
          const uploaded = await uploadWorkspaceFile({
            nonprofitId,
            file: receiptFile,
            source: 'expense_receipt',
            discipline: 'finances',
            title: `Receipt: ${form.description.trim()}`,
          });
          if (uploaded.error || !uploaded.data?.publicUrl) {
            throw new Error(uploaded.error?.message || 'Could not attach the receipt.');
          }
          receiptUrl = uploaded.data.publicUrl;
          uploadedReceipt.current = { file: receiptFile, nonprofitId, url: receiptUrl };
        }
      }
      setPhase('saving');
      await onSubmit({
        description: form.description.trim(),
        amount: Math.round(parseFloat(form.amount) * 100),
        category: form.category,
        expense_date: form.date,
        notes: form.notes || null,
        receipt_url: receiptUrl,
      });
      uploadedReceipt.current = null;
      setReceiptFile(null);
    });

  return (
    <motion.div
      aria-busy={isSubmitting}
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      style={{
        background: FINANCIAL_NEUTRAL_SURFACE.background,
        border: '1px solid rgba(0,0,0,0.06)',
        borderRadius: '24px',
        padding: '2rem',
      }}
    >
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          marginBottom: '1.5rem',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
          <div style={EXPENSE_FORM_ICON_STYLE}>
            <Send size={22} color="#22c55e" />
          </div>
          <div>
            <h3
              style={{
                fontSize: '1.1rem',
                fontWeight: '800',
                margin: 0,
                color: 'var(--ml-color-text-primary, #1a1a1a)',
              }}
            >
              Submit an Expense
            </h3>
            <p
              style={{
                fontSize: '0.8rem',
                color: 'var(--ml-color-text-muted, #888)',
                margin: '0.15rem 0 0 0',
              }}
            >
              Enter the details and attach your receipt.
            </p>
          </div>
        </div>
        {onCancel && (
          <motion.button
            whileHover={{ scale: 1.1 }}
            whileTap={{ scale: 0.9 }}
            onClick={onCancel}
            disabled={isSubmitting}
            aria-label="Cancel expense"
            style={{
              width: '32px',
              height: '32px',
              borderRadius: '50%',
              border: '1px solid rgba(0,0,0,0.08)',
              background: FINANCIAL_NEUTRAL_SURFACE.background,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              cursor: 'pointer',
            }}
          >
            <X size={16} color="var(--ml-color-border-subtle, #666)" />
          </motion.button>
        )}
      </div>

      <fieldset
        disabled={isSubmitting}
        aria-label="Expense details"
        style={{ border: 0, padding: 0, margin: 0, minWidth: 0 }}
      >
        <div style={EXPENSE_FORM_GRID_STYLE}>
          <div style={{ minWidth: 0 }}>
            <label htmlFor={`${formId}-description`} style={labelStyle}>
              What did you spend on? *
            </label>
            <input
              id={`${formId}-description`}
              value={form.description}
              onChange={(e) => updateForm({ description: e.target.value })}
              placeholder="e.g. Office supplies from Staples"
              style={inputStyle}
            />
          </div>
          <div style={{ minWidth: 0 }}>
            <label htmlFor={`${formId}-amount`} style={labelStyle}>
              Amount *
            </label>
            <div style={{ position: 'relative' }}>
              <DollarSign
                size={14}
                color="var(--ml-color-border-subtle, #888)"
                style={{
                  position: 'absolute',
                  left: '12px',
                  top: '50%',
                  transform: 'translateY(-50%)',
                }}
              />
              <input
                id={`${formId}-amount`}
                value={form.amount}
                onChange={(e) => updateForm({ amount: e.target.value })}
                placeholder="0.00"
                type="number"
                step="0.01"
                style={{ ...inputStyle, paddingLeft: '2rem' }}
              />
            </div>
          </div>
        </div>

        <div style={EXPENSE_FORM_GRID_STYLE}>
          <div style={{ minWidth: 0 }}>
            <label style={labelStyle}>Category</label>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.4rem' }}>
              {EXPENSE_CATEGORIES.map((cat) => (
                <button
                  key={cat.id}
                  onClick={() => updateForm({ category: cat.id })}
                  aria-pressed={form.category === cat.id}
                  style={{
                    padding: '0.4rem 0.7rem',
                    borderRadius: '9px',
                    fontSize: '0.72rem',
                    fontWeight: '600',
                    cursor: 'pointer',
                    border: 'none',
                    background:
                      form.category === cat.id
                        ? `${cat.color}14`
                        : FINANCIAL_NEUTRAL_SURFACE.background,
                    color:
                      form.category === cat.id ? cat.color : 'var(--ml-color-text-muted, #888)',
                    outline: form.category === cat.id ? `1.5px solid ${cat.color}40` : 'none',
                  }}
                >
                  {cat.label}
                </button>
              ))}
            </div>
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem', minWidth: 0 }}>
            <div>
              <label htmlFor={`${formId}-date`} style={labelStyle}>
                Date of Expense
              </label>
              <DatePicker
                id={`${formId}-date`}
                disabled={isSubmitting}
                value={form.date}
                onChange={(value) => updateForm({ date: value })}
                style={inputStyle}
              />
            </div>
            <ReceiptField
              receiptName={receiptFile?.name || ''}
              uploadError={uploadError}
              onPick={handlePickReceipt}
            />
          </div>
        </div>

        <div style={{ marginBottom: '1.25rem' }}>
          <label htmlFor={`${formId}-notes`} style={labelStyle}>
            Notes (optional)
          </label>
          <input
            id={`${formId}-notes`}
            value={form.notes}
            onChange={(e) => updateForm({ notes: e.target.value })}
            placeholder="Any additional context for your approver..."
            style={inputStyle}
          />
        </div>

        {submitError && (
          <p
            role="alert"
            style={{ color: 'var(--ml-color-text-primary, #1a1a1a)', lineHeight: 1.5 }}
          >
            {submitError} Your draft is still here. Try again.
          </p>
        )}
        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.75rem' }}>
          <motion.button
            whileHover={{ scale: 1.02 }}
            whileTap={{ scale: 0.98 }}
            onClick={handleSubmit}
            disabled={!canSubmit}
            style={expenseSubmitButtonStyle(canSubmit, isSubmitting)}
          >
            <Send size={16} />
            {uploading
              ? 'Uploading receipt...'
              : isSubmitting
                ? 'Submitting...'
                : 'Submit for Approval'}
          </motion.button>
        </div>
      </fieldset>
    </motion.div>
  );
};
