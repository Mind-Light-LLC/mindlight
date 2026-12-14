import React from 'react';
import { Badge } from './Badge';
import type { BadgeVariant } from './Badge';

/**
 * Canonical row for lists of entities (donors, grants, vendors, team members,
 * volunteers, events, etc.).
 *
 * ```tsx
 * <ListRow
 *   leading={<Avatar src={donor.avatarUrl} />}
 *   title={donor.name}
 *   subtitle={donor.email}
 *   metadata={[
 *     { label: 'Total', value: formatCurrency(donor.total) },
 *     { label: 'Last gift', value: formatDate(donor.lastGiftAt) },
 *   ]}
 *   status={{ variant: 'success', label: 'Active' }}
 *   trailing={<IconButton icon={MoreHorizontal} aria-label="Actions" />}
 *   onClick={() => openDonor(donor)}
 * />
 * ```
 */

export interface ListRowMetadata {
  label: string;
  value: React.ReactNode;
}

export interface ListRowStatus {
  variant: BadgeVariant;
  label: string;
}

export interface ListRowProps {
  leading?: React.ReactNode;
  title: React.ReactNode;
  subtitle?: React.ReactNode;
  metadata?: ListRowMetadata[];
  status?: ListRowStatus;
  trailing?: React.ReactNode;
  onClick?: () => void;
  selected?: boolean;
  dense?: boolean;
  as?: 'li' | 'div' | 'button';
  className?: string;
  style?: React.CSSProperties;
  'aria-label'?: string;
}

export const ListRow: React.FC<ListRowProps> = ({
  leading,
  title,
  subtitle,
  metadata,
  status,
  trailing,
  onClick,
  selected = false,
  dense = false,
  as,
  className,
  style,
  'aria-label': ariaLabel,
}) => {
  const interactive = Boolean(onClick);
  const Component = as ?? (interactive ? 'button' : 'div');
  const [hover, setHover] = React.useState(false);

  const background = selected
    ? 'rgba(212,175,55,0.1)'
    : interactive && hover
      ? 'rgba(255,255,255,0.04)'
      : 'transparent';
  const borderColor = selected ? 'rgba(212,175,55,0.35)' : 'rgba(255,255,255,0.06)';

  const rootStyle: React.CSSProperties = {
    display: 'flex',
    alignItems: 'center',
    gap: '0.85rem',
    padding: dense ? '0.55rem 0.8rem' : '0.85rem 1rem',
    borderRadius: 12,
    background,
    border: `1px solid ${borderColor}`,
    color: '#F5F5F7',
    cursor: interactive ? 'pointer' : 'default',
    width: '100%',
    textAlign: 'left',
    transition: 'background 120ms ease, border-color 120ms ease',
    ...style,
  };

  const content = (
    <>
      {leading && <div style={{ flexShrink: 0 }}>{leading}</div>}
      <div style={{ minWidth: 0, flex: 1 }}>
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: '0.5rem',
            fontSize: dense ? '0.85rem' : '0.95rem',
            fontWeight: 700,
            lineHeight: 1.3,
            whiteSpace: 'nowrap',
            overflow: 'hidden',
            textOverflow: 'ellipsis',
          }}
        >
          <span style={{ minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis' }}>{title}</span>
          {status && (
            <Badge variant={status.variant} size={dense ? 'xs' : 'sm'}>
              {status.label}
            </Badge>
          )}
        </div>
        {subtitle && (
          <div
            style={{
              fontSize: dense ? '0.72rem' : '0.78rem',
              opacity: 0.6,
              marginTop: '0.15rem',
              whiteSpace: 'nowrap',
              overflow: 'hidden',
              textOverflow: 'ellipsis',
            }}
          >
            {subtitle}
          </div>
        )}
        {metadata && metadata.length > 0 && (
          <div
            style={{
              display: 'flex',
              flexWrap: 'wrap',
              gap: '0.9rem',
              marginTop: '0.35rem',
            }}
          >
            {metadata.map((m) => (
              <div key={m.label} style={{ minWidth: 0 }}>
                <div
                  style={{
                    fontSize: '0.65rem',
                    letterSpacing: '0.06em',
                    textTransform: 'uppercase',
                    opacity: 0.45,
                  }}
                >
                  {m.label}
                </div>
                <div style={{ fontSize: dense ? '0.78rem' : '0.85rem', fontWeight: 600 }}>
                  {m.value}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
      {trailing && <div style={{ flexShrink: 0 }}>{trailing}</div>}
    </>
  );

  if (Component === 'button') {
    return (
      <button
        type="button"
        aria-label={ariaLabel}
        aria-pressed={selected || undefined}
        onClick={onClick}
        onMouseEnter={() => setHover(true)}
        onMouseLeave={() => setHover(false)}
        className={className}
        style={rootStyle}
      >
        {content}
      </button>
    );
  }

  if (Component === 'li') {
    return (
      <li
        aria-label={ariaLabel}
        onClick={onClick}
        onMouseEnter={() => setHover(true)}
        onMouseLeave={() => setHover(false)}
        className={className}
        style={rootStyle}
      >
        {content}
      </li>
    );
  }

  return (
    <div
      aria-label={ariaLabel}
      role={interactive ? 'button' : undefined}
      tabIndex={interactive ? 0 : undefined}
      onClick={onClick}
      onMouseEnter={() => setHover(true)}
      onMouseLeave={() => setHover(false)}
      className={className}
      style={rootStyle}
    >
      {content}
    </div>
  );
};
