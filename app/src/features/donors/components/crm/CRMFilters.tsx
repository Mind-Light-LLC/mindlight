import React from 'react';
import { Search } from 'lucide-react';
import { colors, typography, radius } from '@styles/tokens';
import {
  DONORS_ACCENT,
  DONORS_ACCENT_SOFT_BG,
  DONORS_ACCENT_SOFT_BORDER,
} from '../../donorsAccent';
import { getSourceConfig } from '../../utils/sourceConfig';

interface CRMFiltersProps {
  searchQuery: string;
  setSearchQuery: (value: string) => void;
  setPage: (page: number) => void;
  sourceFilter: string;
  setSourceFilter: (value: string) => void;
  donors: unknown[];
  sourceBreakdown: Record<string, number>;
}

const CRMFilters = ({
  searchQuery,
  setSearchQuery,
  setPage,
  sourceFilter,
  setSourceFilter,
  donors,
  sourceBreakdown,
}: CRMFiltersProps) => {
  return (
    <div style={{ display: 'flex', gap: '1rem', alignItems: 'center', flexWrap: 'wrap' }}>
      <div style={{ position: 'relative', flex: 1, minWidth: '200px', maxWidth: '320px' }}>
        <Search
          size={16}
          style={{
            position: 'absolute',
            left: '12px',
            top: '50%',
            transform: 'translateY(-50%)',
            color: 'var(--ml-color-text-muted, #999)',
          }}
        />
        <input
          type="text"
          placeholder="Search donors by name, email, or campaign..."
          value={searchQuery}
          onChange={(e) => {
            setSearchQuery(e.target.value);
            setPage(0);
          }}
          style={{
            width: '100%',
            padding: '0.6rem 0.6rem 0.6rem 2.4rem',
            borderRadius: radius.base,
            border: `1px solid ${colors.overlay8}`,
            fontSize: typography.base,
            outline: 'none',
          }}
        />
      </div>

      <div style={{ display: 'flex', gap: '0.4rem', flexWrap: 'wrap' }}>
        <button
          onClick={() => {
            setSourceFilter('all');
            setPage(0);
          }}
          style={{
            padding: '0.4rem 0.8rem',
            borderRadius: radius.md,
            border:
              sourceFilter === 'all'
                ? `1px solid ${DONORS_ACCENT_SOFT_BORDER}`
                : `1px solid ${colors.overlay8}`,
            background: sourceFilter === 'all' ? DONORS_ACCENT_SOFT_BG : 'transparent',
            color: sourceFilter === 'all' ? DONORS_ACCENT : 'var(--ml-color-text-tertiary, #888)',
            fontSize: typography.sm,
            fontWeight: typography.bold,
            cursor: 'pointer',
          }}
        >
          All ({donors.length})
        </button>
        {Object.entries(sourceBreakdown).map(([source, count]) => {
          const config = getSourceConfig(source);
          return (
            <button
              key={source}
              onClick={() => {
                setSourceFilter(source);
                setPage(0);
              }}
              style={{
                padding: '0.4rem 0.8rem',
                borderRadius: radius.md,
                border:
                  sourceFilter === source
                    ? `1px solid ${config.color}`
                    : `1px solid ${colors.overlay8}`,
                background: sourceFilter === source ? config.bg : 'transparent',
                color:
                  sourceFilter === source ? config.color : 'var(--ml-color-text-tertiary, #888)',
                fontSize: typography.sm,
                fontWeight: typography.bold,
                cursor: 'pointer',
                display: 'flex',
                alignItems: 'center',
                gap: '0.3rem',
              }}
            >
              {config.label} ({count})
            </button>
          );
        })}
      </div>
    </div>
  );
};

export default CRMFilters;
