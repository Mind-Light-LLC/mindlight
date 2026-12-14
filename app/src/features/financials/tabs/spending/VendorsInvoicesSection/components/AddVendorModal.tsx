import React, { useEffect, useId, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { motion, AnimatePresence } from 'framer-motion';
import { Store, X } from 'lucide-react';
import CustomSelect from '@components/ui/CustomSelect';
import {
  ModalDepthContext,
  useEscapeToClose,
  useFocusTrap,
  useModalDepth,
  useModalZIndex,
  useOverlayStack,
  useScrollLock,
} from '@components/ui/modal/useModalContract';

import { PAYMENT_TERMS, VENDOR_CATEGORIES } from '../constants';
import { addVendorInputStyle, addVendorLabelStyle } from '../styles/addVendorFormStyles';

import {
  FINANCIAL_NEUTRAL_SURFACE,
  FINANCIAL_TAB_ACCENT,
} from '../../../../theme/financialGlassTheme';
export interface AddVendorFormValues {
  name: string;
  category: string;
  contact_name: string;
  contact_email: string;
  contact_phone: string;
  payment_terms: string;
  notes: string;
}

const emptyForm = (): AddVendorFormValues => ({
  name: '',
  category: 'professional_services',
  contact_name: '',
  contact_email: '',
  contact_phone: '',
  payment_terms: 'net_30',
  notes: '',
});

export interface AddVendorModalProps {
  isOpen: boolean;
  onClose: () => void;
  onAdd: (form: AddVendorFormValues) => void;
  saving: boolean;
}

/**
 * On the Modal contract since 2026-09-02 (D1.1b): portalled to `document.body`,
 * layered on the `modal` rung, labelled by its heading, focus trapped and
 * restored, Escape closes the topmost overlay only. The card is untouched.
 */
const AddVendorModal = ({ isOpen, onClose, onAdd, saving }: AddVendorModalProps) => {
  const [form, setForm] = useState<AddVendorFormValues>(emptyForm);
  const dialogRef = useRef<HTMLDivElement>(null);
  const titleId = useId();
  const depth = useModalDepth();
  const resolvedZIndex = useModalZIndex('modal');
  const overlayId = useOverlayStack(isOpen, depth);
  useScrollLock(isOpen);
  useEscapeToClose(isOpen, overlayId, onClose, true);
  useFocusTrap(isOpen, dialogRef);

  const handleSubmit = () => {
    if (!form.name.trim()) return;
    onAdd(form);
  };

  useEffect(() => {
    if (!isOpen) setForm(emptyForm());
  }, [isOpen]);

  if (!isOpen || typeof document === 'undefined') return null;

  return createPortal(
    <ModalDepthContext.Provider value={depth + 1}>
      <AnimatePresence>
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          style={{
            position: 'fixed',
            inset: 0,
            background: 'var(--ml-glass-overlay-scrim, rgba(0,0,0,0.5))',
            backdropFilter: 'blur(8px)',
            zIndex: resolvedZIndex,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: '2rem',
          }}
          onClick={onClose}
        >
          <motion.div
            ref={dialogRef}
            role="dialog"
            aria-modal="true"
            aria-labelledby={titleId}
            tabIndex={-1}
            initial={{ scale: 0.92, opacity: 0, y: 20 }}
            animate={{ scale: 1, opacity: 1, y: 0 }}
            onClick={(e) => e.stopPropagation()}
            style={{
              background: FINANCIAL_NEUTRAL_SURFACE.background,
              borderRadius: '28px',
              width: '100%',
              maxWidth: '520px',
              maxHeight: '85vh',
              overflow: 'auto',
              boxShadow: '0 40px 100px rgba(0,0,0,0.2)',
              outline: 'none',
            }}
          >
            <div
              style={{
                padding: '1.5rem 2rem',
                borderBottom: '1px solid rgba(0,0,0,0.06)',
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
                <div
                  style={{
                    width: '40px',
                    height: '40px',
                    borderRadius: '12px',
                    background: 'rgba(34, 197, 94,0.08)',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                >
                  <Store size={20} color="#22c55e" />
                </div>
                <div>
                  <h3
                    id={titleId}
                    style={{
                      fontSize: '1.1rem',
                      fontWeight: '800',
                      margin: 0,
                      color: 'var(--ml-color-text-primary, #1a1a1a)',
                    }}
                  >
                    Add Vendor
                  </h3>
                  <p
                    style={{
                      fontSize: '0.75rem',
                      color: 'var(--ml-color-text-muted, #888)',
                      margin: 0,
                    }}
                  >
                    Track payments to contractors & suppliers
                  </p>
                </div>
              </div>
              <motion.button
                whileHover={{ scale: 1.1 }}
                whileTap={{ scale: 0.9 }}
                type="button"
                onClick={onClose}
                aria-label="Close"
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
            </div>

            <div
              style={{
                padding: '1.5rem 2rem',
                display: 'flex',
                flexDirection: 'column',
                gap: '1.25rem',
              }}
            >
              <div>
                <label style={addVendorLabelStyle}>Vendor / Company Name *</label>
                <input
                  value={form.name}
                  onChange={(e) => setForm((p) => ({ ...p, name: e.target.value }))}
                  placeholder="e.g. Acme Video Productions"
                  style={addVendorInputStyle}
                />
              </div>

              <div>
                <label style={addVendorLabelStyle}>Category</label>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem' }}>
                  {VENDOR_CATEGORIES.map((cat) => (
                    <button
                      key={cat.value}
                      type="button"
                      onClick={() => setForm((p) => ({ ...p, category: cat.value }))}
                      style={{
                        padding: '0.45rem 0.85rem',
                        borderRadius: '10px',
                        fontSize: '0.78rem',
                        fontWeight: '600',
                        cursor: 'pointer',
                        border: 'none',
                        background:
                          form.category === cat.value
                            ? FINANCIAL_TAB_ACCENT
                            : FINANCIAL_NEUTRAL_SURFACE.background,
                        color:
                          form.category === cat.value
                            ? '#B8860B'
                            : 'var(--ml-color-text-muted, #666)',
                        outline:
                          form.category === cat.value
                            ? '1.5px solid rgba(34, 197, 94,0.3)'
                            : 'none',
                      }}
                    >
                      {cat.emoji} {cat.label}
                    </button>
                  ))}
                </div>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1rem' }}>
                <div>
                  <label style={addVendorLabelStyle}>Contact Name</label>
                  <input
                    value={form.contact_name}
                    onChange={(e) => setForm((p) => ({ ...p, contact_name: e.target.value }))}
                    placeholder="John Smith"
                    style={addVendorInputStyle}
                  />
                </div>
                <div>
                  <label style={addVendorLabelStyle}>Payment Terms</label>
                  <CustomSelect
                    value={form.payment_terms}
                    onChange={(e) => setForm((p) => ({ ...p, payment_terms: e.target.value }))}
                    style={{ ...addVendorInputStyle }}
                  >
                    {PAYMENT_TERMS.map((t) => (
                      <option key={t.value} value={t.value}>
                        {t.label}
                      </option>
                    ))}
                  </CustomSelect>
                </div>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1rem' }}>
                <div>
                  <label style={addVendorLabelStyle}>Email</label>
                  <input
                    value={form.contact_email}
                    onChange={(e) => setForm((p) => ({ ...p, contact_email: e.target.value }))}
                    placeholder="vendor@example.com"
                    style={addVendorInputStyle}
                    type="email"
                  />
                </div>
                <div>
                  <label style={addVendorLabelStyle}>Phone</label>
                  <input
                    value={form.contact_phone}
                    onChange={(e) => setForm((p) => ({ ...p, contact_phone: e.target.value }))}
                    placeholder=""
                    style={addVendorInputStyle}
                    type="tel"
                  />
                </div>
              </div>

              <div>
                <label style={addVendorLabelStyle}>Notes</label>
                <textarea
                  value={form.notes}
                  onChange={(e) => setForm((p) => ({ ...p, notes: e.target.value }))}
                  placeholder="Any additional details about this vendor..."
                  style={{ ...addVendorInputStyle, minHeight: '70px', resize: 'vertical' }}
                />
              </div>
            </div>

            <div
              style={{
                padding: '1.25rem 2rem',
                borderTop: '1px solid rgba(0,0,0,0.06)',
                display: 'flex',
                justifyContent: 'flex-end',
                gap: '0.75rem',
              }}
            >
              <button
                type="button"
                onClick={onClose}
                style={{
                  padding: '0.65rem 1.5rem',
                  borderRadius: '12px',
                  border: '1px solid var(--ml-color-border-subtle, #eee)',
                  background: FINANCIAL_NEUTRAL_SURFACE.background,
                  fontSize: '0.85rem',
                  fontWeight: '700',
                  cursor: 'pointer',
                  color: 'var(--ml-color-text-muted, #666)',
                }}
              >
                Cancel
              </button>
              <motion.button
                type="button"
                whileHover={{ scale: 1.02 }}
                whileTap={{ scale: 0.98 }}
                onClick={handleSubmit}
                disabled={!form.name.trim() || saving}
                style={{
                  padding: '0.65rem 1.5rem',
                  borderRadius: '12px',
                  border: 'none',
                  background:
                    form.name.trim() && !saving
                      ? FINANCIAL_TAB_ACCENT
                      : FINANCIAL_NEUTRAL_SURFACE.background,
                  color: form.name.trim() && !saving ? '#fff' : 'var(--ml-color-text-muted, #aaa)',
                  fontSize: '0.85rem',
                  fontWeight: '700',
                  cursor: form.name.trim() && !saving ? 'pointer' : 'not-allowed',
                }}
              >
                {saving ? 'Saving...' : 'Add Vendor'}
              </motion.button>
            </div>
          </motion.div>
        </motion.div>
      </AnimatePresence>
    </ModalDepthContext.Provider>,
    document.body,
  );
};

export default AddVendorModal;
