import React from 'react';
import { Search } from 'lucide-react';
import type { ConnectorType, ConnectorTypeGroup } from '@config/integrations/catalog';

import { FINANCIAL_NEUTRAL_SURFACE } from '../../../theme/financialGlassTheme';

/**
 * Search over the catalog, plus a category rail.
 *
 * Search leads and the rail is secondary, because with ~99 connectors the
 * fastest path is almost always typing the product name you already know. The
 * rail exists for the other case, the one that made a browsable catalog the
 * right shape here: a first-run org does not know what we support, so it needs
 * something to look THROUGH, not only something to search.
 *
 * The rail is rendered as quiet text pills rather than the bordered, brightly
 * tinted buttons it replaced. Seventeen loud pills above the content competed
 * with the connectors themselves for attention.
 */
export interface ConnectorFinderProps {
  query: string;
  onQueryChange: (next: string) => void;
  activeType: ConnectorType | null;
  onTypeChange: (next: ConnectorType | null) => void;
  /** Groups present in the catalog, with their live counts. */
  groups: Array<{ group: ConnectorTypeGroup; count: number }>;
  total: number;
}

export const ConnectorFinder = ({
  query,
  onQueryChange,
  activeType,
  onTypeChange,
  groups,
  total,
}: ConnectorFinderProps) => (
  <div style={{ display: 'flex', flexDirection: 'column', gap: '0.7rem' }}>
    <div style={{ position: 'relative' }}>
      <Search
        size={15}
        aria-hidden="true"
        style={{
          position: 'absolute',
          left: '0.95rem',
          top: '50%',
          transform: 'translateY(-50%)',
          color: 'var(--ml-color-text-muted, #8a8a8a)',
        }}
      />
      <input
        type="search"
        value={query}
        onChange={(e) => onQueryChange(e.target.value)}
        placeholder={`Search ${total} tools your organization might use`}
        aria-label="Search integrations"
        style={{
          width: '100%',
          padding: '0.8rem 0.9rem 0.8rem 2.5rem',
          borderRadius: '12px',
          border: '1px solid var(--ml-color-border-subtle, rgba(128,128,128,0.2))',
          background: FINANCIAL_NEUTRAL_SURFACE.background,
          color: 'var(--ml-color-text-primary, #1a1a1a)',
          fontSize: '0.88rem',
          outline: 'none',
        }}
      />
    </div>

    <div style={{ display: 'flex', gap: '0.25rem', flexWrap: 'wrap' }}>
      {[
        { type: null as ConnectorType | null, label: 'All', count: total },
        ...groups.map((g) => ({
          type: g.group.type as ConnectorType | null,
          label: g.group.label,
          count: g.count,
        })),
      ].map(({ type, label, count }) => {
        const active = activeType === type;
        return (
          <button
            key={label}
            type="button"
            aria-pressed={active}
            onClick={() => onTypeChange(active && type ? null : type)}
            style={{
              padding: '0.3rem 0.6rem',
              borderRadius: '8px',
              cursor: 'pointer',
              fontSize: '0.7rem',
              fontWeight: 600,
              border: active
                ? '1px solid var(--ml-color-border-subtle, rgba(128,128,128,0.3))'
                : '1px solid transparent',
              background: active ? FINANCIAL_NEUTRAL_SURFACE.background : 'transparent',
              color: active
                ? 'var(--ml-color-text-primary, #1a1a1a)'
                : 'var(--ml-color-text-muted, #8a8a8a)',
            }}
          >
            {label}
            <span style={{ marginLeft: '0.3rem', opacity: 0.6 }}>{count}</span>
          </button>
        );
      })}
    </div>
  </div>
);
