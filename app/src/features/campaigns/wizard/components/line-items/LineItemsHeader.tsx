import { Package } from 'lucide-react';
import { accentGlass } from '@styles/accentGlass';

type Props = {
  loading: boolean;
};

export function LineItemsHeader({ loading }: Props) {
  return (
    <>
      <h3
        style={{
          fontSize: '1.1rem',
          fontWeight: '700',
          marginBottom: '0.25rem',
          color: 'var(--ml-color-text-primary, #1a1a1a)',
          display: 'flex',
          alignItems: 'center',
          gap: '0.5rem',
        }}
      >
        <Package size={20} color="#2563EB" />
        Campaign Needs
      </h3>
      <p
        style={{
          fontSize: '0.78rem',
          color: '#888',
          marginBottom: '1.5rem',
          lineHeight: '1.5',
        }}
      >
        Define the specific needs this campaign is raising money for. These items feed the same
        impact pipeline donors see later, so each need should represent something tangible the
        nonprofit can allocate funds toward.
      </p>

      {loading && (
        <div
          style={{
            marginBottom: '1rem',
            padding: '0.75rem 1rem',
            ...accentGlass('#2563EB'),
            border: '1px solid var(--ml-color-border-subtle, #e5e7eb)',
            borderRadius: '12px',
            fontSize: '0.74rem',
            fontWeight: '600',
            color: 'var(--ml-color-text-muted, #6b7280)',
          }}
        >
          Loading existing campaign needs...
        </div>
      )}
    </>
  );
}
