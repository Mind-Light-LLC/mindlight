import { useRef } from 'react';
import { Upload, AlertCircle, X } from 'lucide-react';
import { labelStyle } from '../../../components/formSurfaceStyles';

import { FINANCIAL_NEUTRAL_SURFACE } from '../../../theme/financialGlassTheme';
export type ReceiptFieldProps = {
  /** Filename currently shown on the control, or '' when nothing is attached. */
  receiptName: string;
  /**
   * Set when the upload failed. Non-null means the request was NOT submitted,
   * so this component owes the staff member a visible reason.
   */
  uploadError: string | null;
  /** Called with the picked File, or null to detach the current one. */
  onPick: (file: File | null) => void;
};

// ─── Receipt Control ───────────────────────────────────────────────
// Split out of QuickSubmitForm so the failure has somewhere to live. The form
// was at 295 effective lines against a 300 soft cap, so the alert below could
// not be added until the control owned its own file.
export const ReceiptField = ({ receiptName, uploadError, onPick }: ReceiptFieldProps) => {
  const fileInputRef = useRef<HTMLInputElement>(null);
  return (
    <div>
      <label style={labelStyle}>Receipt (optional)</label>
      <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
        <button
          type="button"
          aria-label="Choose receipt"
          onClick={() => fileInputRef.current?.click()}
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: '0.5rem',
            flex: 1,
            minWidth: 0,
            padding: '0.65rem 0.9rem',
            borderRadius: '12px',
            // The dropzone itself turns red, so the alert is not the only signal
            // that the filename sitting in this control was never stored.
            border: uploadError ? '2px dashed rgba(239,68,68,0.5)' : '2px dashed rgba(0,0,0,0.08)',
            background: FINANCIAL_NEUTRAL_SURFACE.background,
            cursor: 'pointer',
            fontSize: '0.82rem',
            fontFamily: 'inherit',
            textAlign: 'left',
            outlineOffset: 2,
            color: 'var(--ml-color-text-muted, #888)',
            fontWeight: '500',
          }}
        >
          <Upload size={16} style={{ flexShrink: 0 }} />
          <span
            style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}
            title={receiptName || undefined}
          >
            {receiptName || 'Upload photo or PDF'}
          </span>
        </button>
        <input
          ref={fileInputRef}
          type="file"
          accept="image/*,.pdf"
          aria-label="Receipt upload"
          style={{ display: 'none' }}
          onChange={(e) => {
            onPick(e.target.files?.[0] ?? null);
            // Resetting allows a failed upload to retry the same file.
            e.target.value = '';
          }}
        />
        {receiptName && (
          <button
            type="button"
            onClick={() => onPick(null)}
            aria-label="Remove receipt"
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              flexShrink: 0,
              width: '32px',
              height: '32px',
              borderRadius: '10px',
              border: '1px solid rgba(0,0,0,0.08)',
              background: FINANCIAL_NEUTRAL_SURFACE.background,
              color: 'var(--ml-color-text-muted, #888)',
              cursor: 'pointer',
            }}
          >
            <X size={14} />
          </button>
        )}
      </div>
      {uploadError && (
        <div
          role="alert"
          style={{
            display: 'flex',
            alignItems: 'flex-start',
            gap: '0.4rem',
            marginTop: '0.45rem',
            padding: '0.5rem 0.65rem',
            borderRadius: '10px',
            background: 'rgba(239,68,68,0.08)',
            color: '#ef4444',
            fontSize: '0.75rem',
            fontWeight: '600',
            lineHeight: 1.45,
          }}
        >
          <AlertCircle size={14} style={{ flexShrink: 0, marginTop: '0.1rem' }} />
          <span>
            {uploadError} Your request was not submitted. Try the receipt again, or remove it to
            submit without one.
          </span>
        </div>
      )}
    </div>
  );
};
