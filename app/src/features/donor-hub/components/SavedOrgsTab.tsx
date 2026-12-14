import { Heart } from 'lucide-react';
import { EmptyState } from '@components/ui/glass';
import type { SavedOrgRow } from '../types';
import { OrgLogo } from '@components/ui';

export interface SavedOrgsTabProps {
  savedOrgs: SavedOrgRow[];
  savedLoading: boolean;
}

/**
 * Saved organizations from the saved_nonprofits profile store (cross-device).
 * Clicking a row opens the org's map profile in a new tab.
 */
const SavedOrgsTab = ({ savedOrgs, savedLoading }: SavedOrgsTabProps) => {
  if (savedLoading) {
    return <div style={{ fontSize: '0.7rem', color: '#888' }}>Loading saved organizations…</div>;
  }

  if (savedOrgs.length === 0) {
    return (
      <EmptyState
        icon={Heart}
        size="sm"
        title="No saved organizations"
        description="Explore the map and save organizations to find them here."
      />
    );
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '0.8rem' }}>
      {savedOrgs.map((row) => {
        const name = row.nonprofits?.name ?? 'Organization';
        const logoUrl = row.nonprofits?.logo_url ?? null;
        return (
          <button
            key={row.id}
            type="button"
            onClick={() => {
              window.open(`/map?profile=${encodeURIComponent(row.nonprofit_id)}`, '_blank');
            }}
            style={{
              display: 'flex',
              gap: '1rem',
              alignItems: 'center',
              cursor: 'pointer',
              background: 'transparent',
              border: 'none',
              padding: '0.3rem 0.2rem',
              color: 'inherit',
              textAlign: 'left',
              width: '100%',
            }}
          >
            <span
              style={{
                width: '32px',
                height: '32px',
                borderRadius: '50%',
                background: 'rgba(255,255,255,0.9)',
                overflow: 'hidden',
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                flexShrink: 0,
              }}
            >
              {/* Saved-org logos are hotlinked from each org's own site, so a
                  dead URL falls back to the monogram, not a broken glyph. */}
              <OrgLogo
                src={logoUrl}
                name={name}
                alt={`${name} logo`}
                style={{ width: '100%', height: '100%', objectFit: 'contain' }}
                fallbackStyle={{ color: '#1a1a1a', fontWeight: 800, fontSize: '0.8rem' }}
              />
            </span>
            <span style={{ fontSize: '0.75rem' }}>{name}</span>
          </button>
        );
      })}
    </div>
  );
};

export default SavedOrgsTab;
