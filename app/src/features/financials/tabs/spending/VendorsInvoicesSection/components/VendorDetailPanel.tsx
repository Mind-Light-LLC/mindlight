import React, { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import { ArrowLeft, Plus } from 'lucide-react';
import CustomSelect from '@components/ui/CustomSelect';

import { PAYMENT_TERMS, VENDOR_CATEGORIES, W9_STATUSES } from '../constants';
import { addVendorInputStyle, addVendorLabelStyle } from '../styles/addVendorFormStyles';
import type { MatchHistoryItem, VendorRecord } from '../types';
import { chrome } from '../styles/workplaceChrome';
import { fmtCents } from '../utils/fmtCents';
import VendorMatchHistory from './VendorMatchHistory';

import { FINANCIAL_NEUTRAL_SURFACE } from '../../../../theme/financialGlassTheme';
export interface VendorDetailPanelProps {
  vendor: VendorRecord;
  matchHistory: MatchHistoryItem[];
  saving: boolean;
  onBack: () => void;
  onSave: (updates: Partial<VendorRecord>) => void;
  onAddInvoice: () => void;
}

const VendorDetailPanel = ({
  vendor,
  matchHistory,
  saving,
  onBack,
  onSave,
  onAddInvoice,
}: VendorDetailPanelProps) => {
  const [form, setForm] = useState({
    contact_name: vendor.contact_name || '',
    contact_email: vendor.contact_email || '',
    contact_phone: vendor.contact_phone || '',
    payment_terms: vendor.payment_terms || 'net_30',
    notes: vendor.notes || '',
    w9_status: vendor.w9_status || 'not_collected',
    category: vendor.category || 'other',
  });

  useEffect(() => {
    setForm({
      contact_name: vendor.contact_name || '',
      contact_email: vendor.contact_email || '',
      contact_phone: vendor.contact_phone || '',
      payment_terms: vendor.payment_terms || 'net_30',
      notes: vendor.notes || '',
      w9_status: vendor.w9_status || 'not_collected',
      category: vendor.category || 'other',
    });
  }, [vendor]);

  const cat =
    VENDOR_CATEGORIES.find((c) => c.value === form.category) ||
    VENDOR_CATEGORIES[VENDOR_CATEGORIES.length - 1];

  return (
    <div
      style={{
        background: FINANCIAL_NEUTRAL_SURFACE.background,
        border: '1px solid rgba(0,0,0,0.06)',
        borderRadius: '24px',
        padding: '1.5rem 1.75rem',
      }}
    >
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'flex-start',
          gap: '1rem',
          marginBottom: '1.25rem',
        }}
      >
        <div style={{ display: 'flex', gap: '0.85rem', alignItems: 'center' }}>
          <button
            type="button"
            onClick={onBack}
            aria-label="Back to directory"
            style={{
              width: 36,
              height: 36,
              borderRadius: 12,
              border: '1px solid rgba(0,0,0,0.08)',
              background: chrome.surfaceSunk,
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <ArrowLeft size={16} color="var(--ml-color-border-subtle, #666)" />
          </button>
          <div
            style={{
              width: 44,
              height: 44,
              borderRadius: 14,
              background: chrome.surfaceSunk,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              fontSize: '1.25rem',
            }}
          >
            {cat.emoji}
          </div>
          <div>
            <h3
              style={{
                margin: 0,
                fontSize: '1.1rem',
                fontWeight: 800,
                color: 'var(--ml-color-text-primary, #1a1a1a)',
              }}
            >
              {vendor.name}
            </h3>
            <p style={{ margin: '0.15rem 0 0', fontSize: '0.78rem', color: chrome.textMuted }}>
              {cat.label} · {fmtCents(vendor.total_spent)} paid
            </p>
          </div>
        </div>
        <motion.button
          type="button"
          whileHover={{ scale: 1.02 }}
          whileTap={{ scale: 0.98 }}
          onClick={onAddInvoice}
          style={{
            padding: '0.55rem 1rem',
            borderRadius: 12,
            border: 'none',
            background: chrome.darkSolid,
            color: chrome.darkTextOnSolid,
            fontSize: '0.78rem',
            fontWeight: 700,
            cursor: 'pointer',
            display: 'flex',
            alignItems: 'center',
            gap: '0.35rem',
          }}
        >
          <Plus size={14} /> Draft invoice
        </motion.button>
      </div>

      <div
        style={{
          display: 'grid',
          gridTemplateColumns: '1fr 1fr',
          gap: '1rem',
          marginBottom: '1rem',
        }}
      >
        <div>
          <label style={addVendorLabelStyle}>Contact name</label>
          <input
            value={form.contact_name}
            onChange={(e) => setForm((p) => ({ ...p, contact_name: e.target.value }))}
            style={addVendorInputStyle}
          />
        </div>
        <div>
          <label style={addVendorLabelStyle}>Payment terms</label>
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
        <div>
          <label style={addVendorLabelStyle}>Email</label>
          <input
            type="email"
            value={form.contact_email}
            onChange={(e) => setForm((p) => ({ ...p, contact_email: e.target.value }))}
            style={addVendorInputStyle}
          />
        </div>
        <div>
          <label style={addVendorLabelStyle}>Phone</label>
          <input
            type="tel"
            value={form.contact_phone}
            onChange={(e) => setForm((p) => ({ ...p, contact_phone: e.target.value }))}
            style={addVendorInputStyle}
          />
        </div>
        <div>
          <label style={addVendorLabelStyle}>W-9 status</label>
          <CustomSelect
            value={form.w9_status}
            onChange={(e) => setForm((p) => ({ ...p, w9_status: e.target.value }))}
            style={{ ...addVendorInputStyle }}
          >
            {W9_STATUSES.map((t) => (
              <option key={t.value} value={t.value}>
                {t.label}
              </option>
            ))}
          </CustomSelect>
        </div>
        <div>
          <label style={addVendorLabelStyle}>Category</label>
          <CustomSelect
            value={form.category}
            onChange={(e) => setForm((p) => ({ ...p, category: e.target.value }))}
            style={{ ...addVendorInputStyle }}
          >
            {VENDOR_CATEGORIES.map((c) => (
              <option key={c.value} value={c.value}>
                {c.label}
              </option>
            ))}
          </CustomSelect>
        </div>
      </div>

      <div style={{ marginBottom: '1rem' }}>
        <label style={addVendorLabelStyle}>Notes</label>
        <textarea
          value={form.notes}
          onChange={(e) => setForm((p) => ({ ...p, notes: e.target.value }))}
          style={{ ...addVendorInputStyle, minHeight: 72, resize: 'vertical' }}
          placeholder="Internal notes about this vendor..."
        />
      </div>

      <div style={{ display: 'flex', justifyContent: 'flex-end', marginBottom: '1.5rem' }}>
        <motion.button
          type="button"
          whileHover={{ scale: 1.02 }}
          whileTap={{ scale: 0.98 }}
          disabled={saving}
          onClick={() =>
            onSave({
              contact_name: form.contact_name || null,
              contact_email: form.contact_email || null,
              contact_phone: form.contact_phone || null,
              payment_terms: form.payment_terms,
              notes: form.notes || null,
              w9_status: form.w9_status,
              category: form.category,
            })
          }
          style={{
            padding: '0.6rem 1.25rem',
            borderRadius: 12,
            border: 'none',
            background: saving ? chrome.disabledBg : chrome.accentSolid,
            color: saving ? chrome.disabledText : chrome.accentTextOnSolid,
            fontSize: '0.82rem',
            fontWeight: 700,
            cursor: saving ? 'wait' : 'pointer',
          }}
        >
          {saving ? 'Saving...' : 'Save vendor'}
        </motion.button>
      </div>

      <VendorMatchHistory matchHistory={matchHistory} />
    </div>
  );
};

export default VendorDetailPanel;
