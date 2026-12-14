import React from 'react';
import { Search, Plus } from 'lucide-react';
import { FONT } from './constants';

export interface OpportunitiesToolbarProps {
  searchQuery: string;
  setSearchQuery: (query: string) => void;
  onCreate: () => void;
}

/**
 * The heading row (title, create button) and the search toolbar above the
 * serving-dates list. Split from OpportunitiesTable when that file took the
 * kit's header and pager (D1.4a) and crossed the modularity soft target.
 */
export const OpportunitiesToolbar = ({
  searchQuery,
  setSearchQuery,
  onCreate,
}: OpportunitiesToolbarProps) => (
  <>
    <div
      style={{
        padding: '1.25rem 1.5rem',
        display: 'flex',
        justifyContent: 'space-between',
        alignItems: 'center',
        borderBottom: '1px solid rgba(0,0,0,0.06)',
      }}
    >
      <h3
        style={{
          margin: 0,
          fontSize: '1rem',
          color: 'var(--ml-color-text-primary, #1a1a1a)',
          fontWeight: '800',
          fontFamily: FONT,
        }}
      >
        Upcoming Serving Dates
      </h3>
      <button
        onClick={() => onCreate()}
        style={{
          padding: '0.5rem 1.2rem',
          background: 'var(--ml-accent-volunteers, #7c3aed)',
          color: '#fff',
          border: 'none',
          borderRadius: '10px',
          fontSize: '0.75rem',
          fontWeight: '700',
          cursor: 'pointer',
          fontFamily: FONT,
          display: 'flex',
          alignItems: 'center',
          gap: '0.4rem',
          boxShadow: '0 2px 8px rgba(124,58,237,0.2)',
          transition: 'all 0.2s ease',
        }}
        onMouseEnter={(e) => {
          e.currentTarget.style.background = 'var(--ml-accent-volunteers, #7c3aed)';
        }}
        onMouseLeave={(e) => {
          e.currentTarget.style.background = 'var(--ml-accent-volunteers, #7c3aed)';
        }}
      >
        <Plus size={14} /> CREATE OPPORTUNITY
      </button>
    </div>

    {/* Toolbar */}
    <div
      style={{
        padding: '0.75rem 1.5rem',
        display: 'flex',
        justifyContent: 'flex-end',
        alignItems: 'center',
        borderBottom: '1px solid rgba(0,0,0,0.04)',
      }}
    >
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: '0.5rem',
          background: 'rgba(0,0,0,0.02)',
          border: '1px solid rgba(0,0,0,0.08)',
          borderRadius: '10px',
          padding: '0.4rem 0.8rem',
        }}
      >
        <Search size={14} color="#999" />
        <input
          type="text"
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          placeholder="Search Opportunities"
          style={{
            padding: '0.1rem',
            border: 'none',
            outline: 'none',
            background: 'transparent',
            fontSize: '0.8rem',
            fontFamily: FONT,
            width: '160px',
          }}
        />
      </div>
    </div>
  </>
);
