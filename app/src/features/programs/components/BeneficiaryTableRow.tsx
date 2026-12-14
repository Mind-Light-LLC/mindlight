import React from 'react';
import { Trash2 } from 'lucide-react';
import type { ListRowMetadata, ListRowProps, ListRowStatus } from '@components/ui/ListRow';
import type { Beneficiary } from '../hooks/useBeneficiaries';

const STATUS_DOT_COLORS: Record<string, string> = {
  active: 'var(--ml-color-success)',
  inactive: 'var(--ml-color-text-muted)',
  graduated: 'var(--ml-color-info)',
  waitlisted: 'var(--ml-color-warning)',
};

export const mutedCellStyle: React.CSSProperties = {
  padding: '0.75rem 1rem',
  fontSize: '0.8rem',
  color: 'var(--ml-color-text-muted)',
};

export const removeBtnStyle: React.CSSProperties = {
  background: 'none',
  border: 'none',
  color: 'var(--ml-color-text-muted)',
  cursor: 'pointer',
  padding: '0.25rem',
};

const inlineIdentityRowStyle: React.CSSProperties = {
  padding: 0,
  border: 'none',
  borderRadius: 0,
  background: 'transparent',
  color: 'var(--ml-color-text-primary)',
};

const pillTagStyle: React.CSSProperties = {
  fontSize: '0.65rem',
  fontWeight: 600,
  padding: '0.1rem 0.45rem',
  borderRadius: '50px',
  background: 'rgba(16, 185, 129, 0.1)',
  color: 'var(--ml-color-success)',
};

export function formatBeneficiaryName(b: Beneficiary): string {
  return [b.first_name, b.last_name].filter(Boolean).join(' ');
}

export function formatEnrolledDate(enrollmentDate?: string): string {
  if (!enrollmentDate) return '-';
  return new Date(enrollmentDate).toLocaleDateString('en-US', { month: 'short', year: 'numeric' });
}

function toListRowStatus(status?: string): ListRowStatus {
  const normalized = status || 'inactive';
  if (normalized === 'active') return { variant: 'success', label: normalized };
  if (normalized === 'graduated') return { variant: 'info', label: normalized };
  if (normalized === 'waitlisted') return { variant: 'warning', label: normalized };
  return { variant: 'neutral', label: normalized };
}

export const StatusDot = ({ status }: { status?: string }) => {
  const tone = (status && STATUS_DOT_COLORS[status]) || 'var(--ml-color-text-muted)';
  return (
    <span
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        gap: '0.35rem',
        fontSize: '0.7rem',
        fontWeight: 700,
        textTransform: 'uppercase',
        letterSpacing: '0.5px',
        color: tone,
      }}
    >
      <span style={{ width: '6px', height: '6px', borderRadius: '50%', background: tone }} />
      {status}
    </span>
  );
};

const ProgramPills = ({ programs }: { programs?: string[] }) => {
  if (!programs || programs.length === 0) return null;
  return (
    <span
      style={{ display: 'inline-flex', flexWrap: 'wrap', gap: '0.25rem' }}
      aria-label="Programs this person is enrolled in"
    >
      {programs.map((name) => (
        <span key={name} style={pillTagStyle}>
          {name}
        </span>
      ))}
    </span>
  );
};

export function buildBeneficiaryRowProps(
  b: Beneficiary,
  mode: 'table' | 'rows',
  canAddBeneficiaries: boolean,
  handleRemove: (_id: string) => void,
  onSelectBeneficiary?: (_b: Beneficiary) => void,
): ListRowProps {
  const fullName = formatBeneficiaryName(b);
  const base: ListRowProps = {
    dense: true,
    title: fullName || b.first_name || 'Person',
    subtitle:
      b.programs && b.programs.length > 0 ? <ProgramPills programs={b.programs} /> : undefined,
    onClick: onSelectBeneficiary ? () => onSelectBeneficiary(b) : undefined,
    'aria-label': onSelectBeneficiary ? `Open case for ${fullName || 'person'}` : undefined,
    style: inlineIdentityRowStyle,
  };
  if (mode === 'table') return base;

  const metadata: ListRowMetadata[] = [
    { label: 'Email', value: b.email || '-' },
    { label: 'Phone', value: b.phone || '-' },
    { label: 'Location', value: [b.city, b.state].filter(Boolean).join(', ') || '-' },
    { label: 'Enrolled', value: formatEnrolledDate(b.enrollment_date) },
  ];
  return {
    ...base,
    as: 'div',
    metadata,
    status: toListRowStatus(b.status),
    trailing: canAddBeneficiaries ? (
      <button
        type="button"
        aria-label={`Remove ${fullName || 'person'} from roster`}
        onClick={(e) => {
          e.stopPropagation();
          handleRemove(b.id);
        }}
        style={removeBtnStyle}
      >
        <Trash2 size={14} />
      </button>
    ) : undefined,
    style: {
      color: 'var(--ml-color-text-primary)',
      borderColor: 'var(--ml-color-border-subtle)',
    },
  };
}
