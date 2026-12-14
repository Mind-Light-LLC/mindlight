/**
 * Production React implementations of the 7 closed canonical card pop-up stencils:
 * 01 Ledger, 02 Pipeline, 03 Schedule, 04 Compliance, 05 Dossier, 06 Guided Flow, 07 Audit Stream.
 * Styled exclusively through shared V8 and inspector CSS modules (`DR-012`, zero Tailwind).
 */
import React, { useMemo, useState } from 'react';
import { Search } from 'lucide-react';
import { useToast } from '@components/ui/Toast';
import { ink, line, radius, tint, typography } from '@styles/tokens';
import { pageAccent } from '../grid/CardFrame';
import v8Chrome from '../grid/v8Chrome.module.css';
import inspStyles from '../stakeholderGrid/stakeholderInspector.module.css';
import type { CanonicalStencilBodyProps } from './canonicalStencilTypes';
import { BudgetSummaryBand, CanonicalSecondaryStencilView } from './canonicalStencilVariants';

export {
  CANONICAL_POPUP_STENCIL_KINDS,
  type CanonicalPopupBudget,
  type CanonicalPopupStencilKind,
  type CanonicalStencilBodyProps,
  type CanonicalStencilSpec,
} from './canonicalStencilTypes';

export function CanonicalStencilBody({
  spec,
  readOnly = false,
  onHopCard,
}: CanonicalStencilBodyProps): React.ReactElement {
  const toast = useToast();
  const [query, setQuery] = useState('');
  const [activeFilter, setActiveFilter] = useState(0);
  const accent = pageAccent(spec.page);

  const filteredRows = useMemo(() => {
    const rows = spec.rows ?? [];
    const needle = query.trim().toLowerCase();
    if (!needle) return rows;
    return rows.filter((row) => row.cells.some((cell) => cell.toLowerCase().includes(needle)));
  }, [query, spec.rows]);

  return (
    <div data-testid={`canonical-stencil-${spec.stencil}`}>
      <BudgetSummaryBand spec={spec} />

      {spec.stencil === 'ledger' ? (
        <section className={inspStyles.pdfSheet}>
          <div className={inspStyles.recordsToolbar}>
            <div className={inspStyles.recordsFilterRow}>
              {(spec.filters ?? ['All records']).map((f, idx) => (
                <button
                  key={f}
                  type="button"
                  className={inspStyles.recordsFilterBtn}
                  aria-pressed={activeFilter === idx}
                  onClick={() => setActiveFilter(idx)}
                >
                  {f}
                </button>
              ))}
            </div>
            <label className={inspStyles.recordsSearchWrap}>
              <Search size={13} aria-hidden="true" />
              <input
                type="search"
                className={inspStyles.recordsSearchInput}
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search records..."
                aria-label="Search records"
              />
            </label>
          </div>

          <div className={inspStyles.recordsTableWrap}>
            <table className={inspStyles.recordsTable}>
              <thead>
                <tr>
                  {(spec.columns ?? ['Record', 'Status']).map((col, idx, arr) => (
                    <th
                      key={col}
                      scope="col"
                      className={
                        idx >= 2 && idx < arr.length - 1 ? inspStyles.numericHeader : undefined
                      }
                    >
                      {col}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {filteredRows.map((row, rIdx) => (
                  <tr
                    key={`${row.cells[0] ?? 'row'}-${rIdx}`}
                    data-selected={row.selected ? 'true' : undefined}
                    style={{
                      cursor: row.hopCardKey && onHopCard ? 'pointer' : undefined,
                    }}
                    onClick={() => {
                      if (row.hopCardKey && onHopCard) {
                        onHopCard(row.hopPage ?? spec.page, row.hopCardKey);
                      }
                    }}
                  >
                    {row.cells.map((cell, cIdx, arr) => (
                      <td
                        key={`${cIdx}-${cell}`}
                        className={
                          cIdx === 0
                            ? inspStyles.recordTitleCell
                            : cIdx >= 2 && cIdx < arr.length - 1
                              ? inspStyles.numericCell
                              : inspStyles.tabularNums
                        }
                      >
                        {cell}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      ) : null}

      {spec.stencil === 'pipeline' ? (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(135px, 1fr))',
              gap: '0.5rem',
            }}
          >
            {(spec.stages ?? []).map((st) => (
              <div
                key={st.label}
                className={inspStyles.pdfSheet}
                style={{
                  padding: '0.65rem 0.8rem',
                  background: st.current ? tint(accent, 0.1) : undefined,
                  borderColor: st.current ? accent : undefined,
                }}
              >
                <span style={{ fontSize: typography.xs, fontWeight: 700 }}>{st.label}</span>
                <strong className={inspStyles.tabularNums} style={{ fontSize: typography.base }}>
                  {st.count} {st.amount ? `· ${st.amount}` : ''}
                </strong>
              </div>
            ))}
          </div>
          {(spec.decisions ?? []).map((dec) => (
            <section key={dec.title} className={inspStyles.pdfSheet}>
              <div className={inspStyles.pdfHeader}>
                <div>
                  <h4 className={inspStyles.pdfTitle}>{dec.title}</h4>
                  <span style={{ fontSize: typography.xs, color: ink[600] }}>{dec.meta}</span>
                </div>
                {!readOnly ? (
                  <button
                    type="button"
                    className={`${v8Chrome.v8Btn} ${v8Chrome.v8BtnSm} ${v8Chrome.v8BtnPri}`}
                    onClick={() => toast.success(`Approved staged action: ${dec.title}`)}
                  >
                    {dec.cta}
                  </button>
                ) : null}
              </div>
              <div
                style={{
                  display: 'grid',
                  gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))',
                  gap: '0.5rem',
                  fontSize: typography.xs,
                }}
              >
                <div
                  style={{
                    padding: '0.6rem',
                    borderRadius: radius.md,
                    border: `1px solid ${line.base}`,
                  }}
                >
                  <strong>Before:</strong> {dec.before}
                </div>
                <div className={inspStyles.pdfClauseBox}>
                  <strong>After approval:</strong> {dec.after}
                </div>
              </div>
            </section>
          ))}
        </div>
      ) : null}

      <CanonicalSecondaryStencilView spec={spec} readOnly={readOnly} />
    </div>
  );
}
