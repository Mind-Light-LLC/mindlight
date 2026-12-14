import type { CSSProperties } from 'react';
import { colors } from '@styles/tokens';

const ACCENT = colors.financialManagementAccent;

type Props = {
  title: string;
  includes: string;
};

const wrap: CSSProperties = {
  padding: '1rem 1.15rem',
  borderRadius: '14px',
  border: `1px solid ${ACCENT}33`,
  background: `${ACCENT}0d`,
};

/**
 * Depth banner for Accounting secondaries: names the workplace and what full
 * means here, so a sketch header is never mistaken for the whole product.
 */
export default function WorkplaceDepthHeader({ title, includes }: Props) {
  return (
    <div style={wrap}>
      <div
        style={{
          fontSize: '0.62rem',
          fontWeight: 800,
          letterSpacing: '0.09em',
          textTransform: 'uppercase',
          color: '#059669',
          marginBottom: '0.35rem',
        }}
      >
        Full workplace
      </div>
      <h2
        style={{
          fontSize: '1.05rem',
          fontWeight: 800,
          margin: '0 0 0.35rem',
          color: 'var(--ml-color-text-primary, #1a1a1a)',
        }}
      >
        {title}
      </h2>
      <p
        style={{
          fontSize: '0.8rem',
          color: 'var(--ml-color-text-muted, #666)',
          margin: 0,
          lineHeight: 1.55,
        }}
      >
        {includes}
      </p>
    </div>
  );
}
