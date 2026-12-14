import React from 'react';
import { motion } from 'framer-motion';
import { Plus, Store } from 'lucide-react';
import { MlGlassPanel } from '@components/ui';

import VendorCard from '../components/VendorCard';
import type { VendorCardVendor } from '../components/VendorCard';

import {
  FINANCIAL_NEUTRAL_SURFACE,
  FINANCIAL_TAB_ACCENT,
} from '../../../../theme/financialGlassTheme';
export interface VendorDirectorySectionProps {
  vendors: VendorCardVendor[];
  selectedVendorId: string | null;
  onSelectVendor: (vendor: VendorCardVendor) => void;
  onOpenAddVendor: () => void;
}

const VendorDirectorySection = ({
  vendors,
  selectedVendorId,
  onSelectVendor,
  onOpenAddVendor,
}: VendorDirectorySectionProps) => (
  <MlGlassPanel variant="panel" style={{ padding: '1.5rem 1.75rem' }}>
    <div
      style={{
        display: 'flex',
        justifyContent: 'space-between',
        alignItems: 'center',
        marginBottom: '1.25rem',
      }}
    >
      <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
        <div
          style={{
            width: '44px',
            height: '44px',
            borderRadius: '14px',
            background: 'rgba(34, 197, 94,0.08)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <Store size={22} color="#22c55e" />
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
            Vendor Directory
          </h3>
          <p
            style={{
              fontSize: '0.8rem',
              color: 'var(--ml-color-text-muted, #888)',
              margin: '0.15rem 0 0 0',
            }}
          >
            Open a vendor for contacts, W-9, notes, and match history
          </p>
        </div>
      </div>
      <motion.button
        type="button"
        whileHover={{ scale: 1.02 }}
        whileTap={{ scale: 0.98 }}
        onClick={onOpenAddVendor}
        style={{
          padding: '0.6rem 1.25rem',
          borderRadius: '12px',
          border: 'none',
          background: FINANCIAL_TAB_ACCENT,
          color: 'var(--ml-color-text-primary, #111827)',
          fontSize: '0.82rem',
          fontWeight: '700',
          cursor: 'pointer',
          display: 'flex',
          alignItems: 'center',
          gap: '0.4rem',
        }}
      >
        <Plus size={16} /> Add Vendor
      </motion.button>
    </div>

    {vendors.length > 0 ? (
      <div
        style={{
          display: 'flex',
          flexDirection: 'column',
          gap: '0.5rem',
          maxHeight: 420,
          overflowY: 'auto',
          paddingRight: 4,
        }}
      >
        {vendors.map((v) => (
          <VendorCard
            key={v.id}
            vendor={v}
            selected={v.id === selectedVendorId}
            onSelect={onSelectVendor}
          />
        ))}
      </div>
    ) : (
      <div
        style={{
          textAlign: 'center',
          padding: '3rem',
          background: FINANCIAL_NEUTRAL_SURFACE.background,
          borderRadius: '20px',
          border: '2px dashed var(--ml-color-border-subtle, #eee)',
        }}
      >
        <Store size={36} color="#22c55e" style={{ opacity: 0.4, marginBottom: '1rem' }} />
        <h4
          style={{
            fontSize: '1rem',
            fontWeight: '800',
            color: 'var(--ml-color-text-primary, #1a1a1a)',
            margin: '0 0 0.5rem',
          }}
        >
          No Vendors Yet
        </h4>
        <p
          style={{
            fontSize: '0.85rem',
            color: 'var(--ml-color-text-muted, #888)',
            margin: '0 0 1.5rem',
            maxWidth: '380px',
            marginLeft: 'auto',
            marginRight: 'auto',
          }}
        >
          Add your first vendor to start tracking invoices, payments, and manage your spending in
          one place.
        </p>
        <motion.button
          type="button"
          whileHover={{ scale: 1.02 }}
          whileTap={{ scale: 0.98 }}
          onClick={onOpenAddVendor}
          style={{
            padding: '0.65rem 1.5rem',
            borderRadius: '12px',
            border: 'none',
            background: FINANCIAL_NEUTRAL_SURFACE.background,
            color: 'var(--ml-color-text-primary, #111827)',
            fontSize: '0.85rem',
            fontWeight: '700',
            cursor: 'pointer',
            display: 'flex',
            alignItems: 'center',
            gap: '0.5rem',
            margin: '0 auto',
          }}
        >
          <Plus size={16} /> Add Your First Vendor
        </motion.button>
      </div>
    )}
  </MlGlassPanel>
);

export default VendorDirectorySection;
