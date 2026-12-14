import React from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { CalendarClock } from 'lucide-react';
import { typography } from '@styles/tokens';
import { SectionToggle, FilterChip } from './FilterControls';

/**
 * Single-select, unlike the tier and source chips above it. A donor cannot be
 * both lapsed-last-year and current, so a multi-select here would let someone
 * build a selection that always returns zero rows and looks like a data problem.
 */
const FISCAL_STATUSES = [
  { value: 'lybunt', label: 'LYBUNT' },
  { value: 'sybunt', label: 'SYBUNT' },
  { value: 'current', label: 'Gave this year' },
] as const;

interface FiscalYearSectionProps {
  filters;
  setFilters;
  expandedSection: string;
  sectionProps;
}

/**
 * The LYBUNT / SYBUNT selector.
 *
 * Split out of `FilterPanel` rather than inlined: the panel was already at the
 * 300-line soft target and this section is self-contained state, so extracting
 * it keeps the ratchet honest instead of buying a suppression.
 */
const FiscalYearSection = ({
  filters,
  setFilters,
  expandedSection,
  sectionProps,
}: FiscalYearSectionProps) => (
  <>
    <SectionToggle id="fiscal" label="Fiscal Year Status" icon={CalendarClock} {...sectionProps} />
    <AnimatePresence>
      {expandedSection === 'fiscal' && (
        <motion.div
          initial={{ height: 0, opacity: 0 }}
          animate={{ height: 'auto', opacity: 1 }}
          exit={{ height: 0, opacity: 0 }}
          style={{ overflow: 'hidden', padding: '0.75rem 0' }}
        >
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.4rem' }}>
            {FISCAL_STATUSES.map((status) => (
              <FilterChip
                key={status.value}
                label={status.label}
                active={filters.givingRecency === status.value}
                onClick={() =>
                  setFilters((prev) => ({
                    ...prev,
                    givingRecency: prev.givingRecency === status.value ? null : status.value,
                  }))
                }
                onRemove={() => setFilters((prev) => ({ ...prev, givingRecency: null }))}
              />
            ))}
          </div>
          <div
            style={{
              marginTop: '0.6rem',
              fontSize: typography.xs,
              color: 'var(--ml-color-text-muted, #888)',
            }}
          >
            Measured against your fiscal year, not the last 365 days. SYBUNT includes the LYBUNT
            donors.
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  </>
);

export default FiscalYearSection;
