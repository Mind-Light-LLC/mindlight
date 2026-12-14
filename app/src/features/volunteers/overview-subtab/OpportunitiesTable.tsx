import React from 'react';
import { Loader2, Sparkles } from 'lucide-react';
import { DataListHeader, DataListPager, useDataList } from '@components/ui/dataList';
import { FONT, CATEGORY_META } from './constants';
import { OpportunitiesToolbar } from './OpportunitiesToolbar';
import {
  OPPORTUNITY_COLUMNS,
  OPPORTUNITY_COLUMN_WIDTHS,
  OPPORTUNITY_HEADER_WIDTHS,
  OPPORTUNITY_PAGE_SIZE,
  type OpportunityRow,
} from './opportunitiesColumns';

export interface OpportunitiesTableProps {
  loading: boolean;
  /** Already narrowed by the subtab's search box. */
  filteredOpps: OpportunityRow[];
  searchQuery: string;
  setSearchQuery: (query: string) => void;
  onCreate: () => void;
}

const OpportunitiesTable = ({
  loading,
  filteredOpps,
  searchQuery,
  setSearchQuery,
  onCreate,
}: OpportunitiesTableProps) => {
  const list = useDataList({
    rows: filteredOpps,
    columns: OPPORTUNITY_COLUMNS,
    pageSize: OPPORTUNITY_PAGE_SIZE,
  });
  return (
    <div
      style={{
        background: 'var(--ml-glass-surface-bg, #fff)',
        borderRadius: '14px',
        border: '1px solid rgba(0,0,0,0.06)',
        overflow: 'hidden',
        boxShadow: '0 2px 8px rgba(0,0,0,0.03)',
      }}
    >
      <OpportunitiesToolbar
        searchQuery={searchQuery}
        setSearchQuery={setSearchQuery}
        onCreate={onCreate}
      />

      {/* Table */}
      <div style={{ width: '100%', overflowX: 'auto' }}>
        <DataListHeader
          columns={OPPORTUNITY_COLUMNS}
          sort={list.sort}
          onToggleSort={list.onToggleSort}
          accent="var(--ml-accent-volunteers, #7c3aed)"
          widths={OPPORTUNITY_HEADER_WIDTHS}
          style={{
            gap: 0,
            padding: '0.9rem 1.5rem',
            borderBottom: '2px solid rgba(0,0,0,0.06)',
            fontFamily: FONT,
          }}
        />
        <table
          style={{
            width: '100%',
            borderCollapse: 'collapse',
            fontFamily: FONT,
            tableLayout: 'fixed',
          }}
        >
          <colgroup>
            {OPPORTUNITY_COLUMNS.map((c) => (
              <col key={c.key} style={{ width: OPPORTUNITY_COLUMN_WIDTHS[c.key] }} />
            ))}
          </colgroup>
          <tbody>
            {loading ? (
              <tr>
                <td colSpan={3} style={{ padding: '2rem', textAlign: 'center', color: '#888' }}>
                  <Loader2
                    size={20}
                    color="var(--ml-accent-volunteers, #7c3aed)"
                    style={{ animation: 'spin 1s linear infinite', display: 'inline-block' }}
                  />
                </td>
              </tr>
            ) : filteredOpps.length > 0 ? (
              list.rows.map((opp) => {
                const cat = CATEGORY_META[opp.category] || CATEGORY_META.general;
                return (
                  <tr
                    key={opp.id}
                    style={{
                      borderBottom: '1px solid rgba(0,0,0,0.04)',
                      transition: 'background 0.15s ease',
                      cursor: 'pointer',
                    }}
                    onMouseEnter={(e) => {
                      e.currentTarget.style.background = 'rgba(124,58,237,0.03)';
                    }}
                    onMouseLeave={(e) => {
                      e.currentTarget.style.background = 'transparent';
                    }}
                  >
                    <td
                      style={{
                        padding: '1rem 1.5rem',
                        display: 'flex',
                        alignItems: 'center',
                        gap: '0.75rem',
                      }}
                    >
                      <div
                        style={{
                          width: '40px',
                          height: '40px',
                          background: `${cat.color}12`,
                          borderRadius: '10px',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          fontSize: '1.1rem',
                          flexShrink: 0,
                        }}
                      >
                        {cat.emoji}
                      </div>
                      <div>
                        <div
                          style={{
                            color: 'var(--ml-color-text-primary, #1a1a1a)',
                            fontWeight: '700',
                            fontSize: '0.85rem',
                            fontFamily: FONT,
                          }}
                        >
                          {opp.title}
                        </div>
                        {(opp.location || opp.city) && (
                          <div
                            style={{
                              color: '#999',
                              fontSize: '0.7rem',
                              fontFamily: FONT,
                              marginTop: '0.1rem',
                            }}
                          >
                            {opp.is_virtual
                              ? '💻 Virtual'
                              : opp.location || `${opp.city}, ${opp.state}`}
                          </div>
                        )}
                      </div>
                    </td>
                    <td
                      style={{
                        padding: '1rem 1.5rem',
                        color: 'var(--ml-color-text-muted, #555)',
                        fontSize: '0.85rem',
                        fontFamily: FONT,
                        fontWeight: '500',
                      }}
                    >
                      {opp.start_date
                        ? new Date(opp.start_date).toLocaleDateString('en-US', {
                            month: 'short',
                            day: 'numeric',
                            year: 'numeric',
                          })
                        : '—'}
                    </td>
                    <td
                      style={{
                        padding: '1rem 1.5rem',
                        color: 'var(--ml-color-text-primary, #1a1a1a)',
                        fontSize: '0.85rem',
                        fontFamily: FONT,
                        fontWeight: '700',
                        textAlign: 'center',
                      }}
                    >
                      {opp.volunteers_filled}/{opp.volunteers_needed}
                    </td>
                  </tr>
                );
              })
            ) : (
              <tr>
                <td
                  colSpan={3}
                  style={{
                    padding: '2.5rem',
                    textAlign: 'center',
                    color: '#888',
                    fontSize: '0.85rem',
                  }}
                >
                  <Sparkles
                    size={24}
                    color="#ccc"
                    style={{ display: 'block', margin: '0 auto 0.5rem' }}
                  />
                  No upcoming opportunities.&nbsp;
                  <button
                    onClick={() => onCreate()}
                    style={{
                      background: 'none',
                      border: 'none',
                      color: 'var(--ml-accent-volunteers, #7c3aed)',
                      fontWeight: '700',
                      cursor: 'pointer',
                      fontSize: '0.85rem',
                    }}
                  >
                    Create one →
                  </button>
                </td>
              </tr>
            )}
          </tbody>
        </table>
        {list.totalPages > 1 && (
          <DataListPager
            page={list.page}
            totalPages={list.totalPages}
            rangeStart={list.rangeStart}
            rangeEnd={list.rangeEnd}
            total={list.total}
            onPrev={list.onPrev}
            onNext={list.onNext}
            accent="var(--ml-accent-volunteers, #7c3aed)"
            noun="opportunities"
          />
        )}
      </div>

      <div
        style={{
          padding: '0.75rem 1.5rem',
          borderTop: '1px solid rgba(0,0,0,0.04)',
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          fontSize: '0.8rem',
          color: '#888',
          fontFamily: FONT,
        }}
      >
        <span>Showing {filteredOpps.length} entries</span>
      </div>
    </div>
  );
};

export default OpportunitiesTable;
