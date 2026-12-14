import React from 'react';
import { motion } from 'framer-motion';
import { FileText, Search } from 'lucide-react';
import { colors, typography, radius } from '@styles/tokens';
import { GlassCard } from '@components/ui/glass';
import { DataListPager, type DataListPagerProps } from '@components/ui/dataList';
import { DONORS_ACCENT, DONORS_ACCENT_SOFT_BG } from '../donorsAccent';
import { DONOR_WORKSPACE_TOKENS } from '../donorWorkspaceTokens';

/** The page of the list model the parent owns; the selector only draws it. */
type PickerPage = Pick<
  DataListPagerProps,
  'page' | 'totalPages' | 'rangeStart' | 'rangeEnd' | 'total' | 'onPrev' | 'onNext'
>;

interface DonorSelectorProps {
  searchQuery: string;
  onSearchChange: (value: string) => void;
  filteredDonors;
  pager: PickerPage;
  selectedDonor;
  onSelectDonor: (donor) => void;
}

export const DonorSelector = ({
  searchQuery,
  onSearchChange,
  filteredDonors,
  pager,
  selectedDonor,
  onSelectDonor,
}: DonorSelectorProps) => (
  <GlassCard
    accent={DONORS_ACCENT}
    padding="1.5rem"
    style={{
      flex: '1 1 260px',
      maxWidth: '340px',
      display: 'flex',
      flexDirection: 'column',
      gap: '1rem',
      maxHeight: '75vh',
      overflowY: 'auto',
    }}
  >
    <h4
      style={{
        margin: 0,
        fontSize: typography.lg,
        fontWeight: typography.bold,
        display: 'flex',
        alignItems: 'center',
        gap: '0.5rem',
      }}
    >
      <FileText size={18} color={DONORS_ACCENT} /> Donor Briefs
    </h4>
    <p style={{ margin: 0, fontSize: typography.sm, color: 'var(--ml-color-text-muted, #888)' }}>
      Select a donor to generate a pre-meeting intelligence brief
    </p>

    {/* Search */}
    <div style={{ position: 'relative' }}>
      <Search
        size={14}
        style={{
          position: 'absolute',
          left: '10px',
          top: '50%',
          transform: 'translateY(-50%)',
          color: DONOR_WORKSPACE_TOKENS.faint,
        }}
      />
      <input
        type="text"
        placeholder="Search donor..."
        value={searchQuery}
        onChange={(e) => onSearchChange(e.target.value)}
        style={{
          width: '100%',
          padding: '0.5rem 0.5rem 0.5rem 2rem',
          borderRadius: radius.base,
          border: `1px solid ${colors.overlay8}`,
          fontSize: typography.base,
          outline: 'none',
          boxSizing: 'border-box',
        }}
      />
    </div>

    {/* Donor list */}
    <div style={{ display: 'flex', flexDirection: 'column', gap: '0.35rem' }}>
      {filteredDonors.map((donor) => {
        const isSelected = selectedDonor?.id === donor.id;
        return (
          <motion.button
            key={donor.id}
            whileHover={{ x: 4 }}
            onClick={() => onSelectDonor(donor)}
            aria-pressed={isSelected}
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              padding: '0.65rem 0.8rem',
              borderRadius: radius.base,
              border: 'none',
              background: isSelected ? DONORS_ACCENT_SOFT_BG : 'transparent',
              cursor: 'pointer',
              textAlign: 'left',
              width: '100%',
              transition: 'all 0.15s',
            }}
          >
            <div>
              <div
                style={{
                  fontSize: typography.base,
                  fontWeight: typography.bold,
                  color: 'var(--ml-color-text-primary, #1a1a1a)',
                }}
              >
                {donor.name || donor.email || 'Anonymous'}
              </div>
              <div style={{ fontSize: typography.xs, color: DONOR_WORKSPACE_TOKENS.faint }}>
                {donor.giftCount} gifts
              </div>
            </div>
            <span
              style={{
                fontSize: typography.base,
                fontWeight: typography.extrabold,
                color: 'var(--ml-color-text-primary, #1a1a1a)',
              }}
            >
              ${donor.totalGiven.toLocaleString(undefined, { maximumFractionDigits: 0 })}
            </span>
          </motion.button>
        );
      })}
    </div>
    {pager.totalPages > 1 && (
      <DataListPager
        page={pager.page}
        totalPages={pager.totalPages}
        rangeStart={pager.rangeStart}
        rangeEnd={pager.rangeEnd}
        total={pager.total}
        onPrev={pager.onPrev}
        onNext={pager.onNext}
        accent={DONORS_ACCENT}
        noun="donors"
        style={{ padding: '0.6rem 0 0' }}
      />
    )}
  </GlassCard>
);
