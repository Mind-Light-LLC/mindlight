import React from 'react';
import { motion } from 'framer-motion';
import { ChevronRight } from 'lucide-react';

import { VENDOR_CATEGORIES, w9StatusLabel } from '../constants';
import type { VendorRecord } from '../types';
import { fmtCents } from '../utils/fmtCents';

import { FINANCIAL_NEUTRAL_SURFACE } from '../../../../theme/financialGlassTheme';
export type VendorCardVendor = VendorRecord;

export interface VendorCardProps {
  vendor: VendorCardVendor;
  selected?: boolean;
  onSelect: (vendor: VendorCardVendor) => void;
}

const VendorCard = ({ vendor, selected, onSelect }: VendorCardProps) => {
  const cat =
    VENDOR_CATEGORIES.find((c) => c.value === vendor.category) ||
    VENDOR_CATEGORIES[VENDOR_CATEGORIES.length - 1];
  return (
    <motion.div
      whileHover={{ y: -2, boxShadow: '0 8px 24px rgba(0,0,0,0.06)' }}
      onClick={() => onSelect(vendor)}
      style={{
        background: selected ? 'rgba(34, 197, 94,0.06)' : FINANCIAL_NEUTRAL_SURFACE.background,
        border: selected ? '1.5px solid rgba(34, 197, 94,0.45)' : '1px solid rgba(0,0,0,0.06)',
        borderRadius: '20px',
        padding: '1.25rem',
        cursor: 'pointer',
        display: 'flex',
        alignItems: 'center',
        gap: '1rem',
      }}
    >
      <div
        style={{
          width: '44px',
          height: '44px',
          borderRadius: '14px',
          background: FINANCIAL_NEUTRAL_SURFACE.background,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          fontSize: '1.25rem',
          flexShrink: 0,
        }}
      >
        {cat.emoji}
      </div>
      <div style={{ flex: 1, minWidth: 0 }}>
        <div
          style={{
            fontSize: '0.9rem',
            fontWeight: '700',
            color: 'var(--ml-color-text-primary, #1a1a1a)',
            marginBottom: '0.2rem',
          }}
        >
          {vendor.name}
        </div>
        <div
          style={{
            fontSize: '0.75rem',
            color: 'var(--ml-color-text-muted, #888)',
            display: 'flex',
            alignItems: 'center',
            gap: '0.5rem',
            flexWrap: 'wrap',
          }}
        >
          <span>{cat.label}</span>
          <span
            style={{
              width: '3px',
              height: '3px',
              borderRadius: '50%',
              background: FINANCIAL_NEUTRAL_SURFACE.background,
            }}
          />
          <span>W-9: {w9StatusLabel(vendor.w9_status)}</span>
          {(vendor.invoice_count ?? 0) > 0 && (
            <>
              <span
                style={{
                  width: '3px',
                  height: '3px',
                  borderRadius: '50%',
                  background: FINANCIAL_NEUTRAL_SURFACE.background,
                }}
              />
              <span>{vendor.invoice_count} invoices</span>
            </>
          )}
        </div>
      </div>
      <div style={{ textAlign: 'right' }}>
        <div
          style={{
            fontSize: '0.95rem',
            fontWeight: '800',
            color: 'var(--ml-color-text-primary, #1a1a1a)',
          }}
        >
          {fmtCents(vendor.total_spent)}
        </div>
        <div
          style={{
            fontSize: '0.65rem',
            color: 'var(--ml-color-text-muted, #aaa)',
            fontWeight: '600',
          }}
        >
          TOTAL PAID
        </div>
      </div>
      <ChevronRight size={16} color="var(--ml-color-border-subtle, #ccc)" />
    </motion.div>
  );
};

export default VendorCard;
