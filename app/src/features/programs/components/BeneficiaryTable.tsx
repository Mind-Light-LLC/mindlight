import React from 'react';
import { Trash2, Users } from 'lucide-react';
import { ListRow } from '@components/ui/ListRow';
import {
  DataListHeader,
  DataListPager,
  useDataList,
  type DataListColumn,
} from '@components/ui/dataList';
import type { Beneficiary } from '../hooks/useBeneficiaries';
import {
  StatusDot,
  buildBeneficiaryRowProps,
  formatBeneficiaryName,
  formatEnrolledDate,
  mutedCellStyle,
  removeBtnStyle,
} from './BeneficiaryTableRow';

const PAGE_SIZE = 25;

type BeneficiarySortKey =
  'name' | 'email' | 'phone' | 'location' | 'status' | 'enrolled' | 'remove';

const COLUMNS: DataListColumn<Beneficiary, BeneficiarySortKey>[] = [
  {
    key: 'name',
    label: 'Name',
    sortValue: (b) => `${b.first_name || ''} ${b.last_name || ''}`.trim() || null,
  },
  { key: 'email', label: 'Email', sortValue: (b) => b.email ?? null },
  { key: 'phone', label: 'Phone' },
  {
    key: 'location',
    label: 'Location',
    sortValue: (b) => [b.city, b.state].filter(Boolean).join(', ') || null,
  },
  { key: 'status', label: 'Status', sortValue: (b) => b.status ?? null },
  {
    key: 'enrolled',
    label: 'Enrolled',
    sortValue: (b) => (b.enrollment_date ? new Date(b.enrollment_date) : null),
    defaultDir: 'desc',
  },
  { key: 'remove', label: '' },
];

const COLUMN_WIDTHS: Record<BeneficiarySortKey, string> = {
  name: '20%',
  email: '22%',
  phone: '14%',
  location: '16%',
  status: '12%',
  enrolled: '10%',
  remove: '6%',
};

const HEADER_WIDTHS = Object.fromEntries(
  Object.entries(COLUMN_WIDTHS).map(([key, width]) => [key, `0 0 ${width}`]),
) as Record<BeneficiarySortKey, string>;

const cardStyle: React.CSSProperties = {
  background: 'var(--ml-color-surface-card)',
  borderRadius: '20px',
  border: '1px solid rgba(0,0,0,0.06)',
  overflow: 'hidden',
};

const stateBoxStyle: React.CSSProperties = {
  padding: '3rem',
  textAlign: 'center',
  color: 'var(--ml-color-text-muted)',
};

const headerStripStyle: React.CSSProperties = {
  gap: 0,
  padding: '0.75rem 1rem',
  background: 'var(--ml-glass-surface-bg)',
  borderBottom: '1px solid rgba(0,0,0,0.06)',
};

export interface BeneficiaryTableProps {
  filtered: Beneficiary[];
  loading: boolean;
  error: string | null;
  canAddBeneficiaries: boolean;
  handleRemove: (_id: string) => void;
  onSelectBeneficiary?: (_b: Beneficiary) => void;
  layout?: 'table' | 'rows';
}

const BeneficiaryTable = ({
  filtered,
  loading,
  error,
  canAddBeneficiaries,
  handleRemove,
  onSelectBeneficiary,
  layout = 'table',
}: BeneficiaryTableProps) => {
  const list = useDataList({ rows: filtered, columns: COLUMNS, pageSize: PAGE_SIZE });
  return (
    <div style={cardStyle}>
      {error ? (
        <div role="alert" style={{ ...stateBoxStyle, color: 'var(--ml-color-danger)' }}>
          {error}
        </div>
      ) : loading ? (
        <div style={stateBoxStyle}>Loading beneficiaries...</div>
      ) : filtered.length === 0 ? (
        <div style={stateBoxStyle}>
          <Users
            size={32}
            color="var(--ml-color-border-subtle)"
            style={{ marginBottom: '0.5rem' }}
          />
          <p style={{ fontWeight: 600 }}>No beneficiaries found</p>
          <p style={{ fontSize: '0.85rem' }}>Add individuals or import from an XLSX file.</p>
        </div>
      ) : (
        <>
          <DataListHeader
            columns={COLUMNS}
            sort={list.sort}
            onToggleSort={list.onToggleSort}
            widths={HEADER_WIDTHS}
            style={headerStripStyle}
          />
          {layout === 'rows' ? (
            <div
              style={{
                display: 'flex',
                flexDirection: 'column',
                gap: '0.5rem',
                padding: '0.75rem 1rem',
              }}
            >
              {list.rows.map((b) => (
                <ListRow
                  key={b.id}
                  {...buildBeneficiaryRowProps(
                    b,
                    'rows',
                    canAddBeneficiaries,
                    handleRemove,
                    onSelectBeneficiary,
                  )}
                />
              ))}
            </div>
          ) : (
            <table style={{ width: '100%', borderCollapse: 'collapse', tableLayout: 'fixed' }}>
              <colgroup>
                {COLUMNS.map((c) => (
                  <col key={c.key} style={{ width: COLUMN_WIDTHS[c.key] }} />
                ))}
              </colgroup>
              <tbody>
                {list.rows.map((b) => {
                  const fullName = formatBeneficiaryName(b);
                  return (
                    <tr key={b.id} style={{ borderBottom: '1px solid rgba(0,0,0,0.03)' }}>
                      <td style={{ padding: '0.75rem 1rem' }}>
                        <ListRow
                          {...buildBeneficiaryRowProps(
                            b,
                            'table',
                            canAddBeneficiaries,
                            handleRemove,
                            onSelectBeneficiary,
                          )}
                        />
                      </td>
                      <td style={mutedCellStyle}>{b.email || '-'}</td>
                      <td style={mutedCellStyle}>{b.phone || '-'}</td>
                      <td style={mutedCellStyle}>
                        {[b.city, b.state].filter(Boolean).join(', ') || '-'}
                      </td>
                      <td style={{ padding: '0.75rem 1rem' }}>
                        <StatusDot status={b.status} />
                      </td>
                      <td style={mutedCellStyle}>{formatEnrolledDate(b.enrollment_date)}</td>
                      <td style={{ padding: '0.75rem 1rem' }}>
                        {canAddBeneficiaries && (
                          <button
                            type="button"
                            aria-label={`Remove ${fullName || 'person'} from roster`}
                            onClick={() => handleRemove(b.id)}
                            style={removeBtnStyle}
                          >
                            <Trash2 size={14} />
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
          {list.totalPages > 1 && (
            <DataListPager
              page={list.page}
              totalPages={list.totalPages}
              rangeStart={list.rangeStart}
              rangeEnd={list.rangeEnd}
              total={list.total}
              onPrev={list.onPrev}
              onNext={list.onNext}
              noun="beneficiaries"
            />
          )}
        </>
      )}
    </div>
  );
};

export default BeneficiaryTable;
