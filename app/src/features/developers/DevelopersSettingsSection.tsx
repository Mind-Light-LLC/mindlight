import React from 'react';
import { useOrgFeatureFlag } from '@features/feature-flags';
import { DevelopersPanel } from './DevelopersPanel';
import { DEV_THEME } from './developersStyles';

export type DevelopersSettingsSectionProps = { nonprofitId: string | undefined };

/**
 * Settings mount for the developer portal. Dark launched behind the
 * `api.developer_portal` org flag: renders nothing until the flag is on.
 */
export function DevelopersSettingsSection({ nonprofitId }: DevelopersSettingsSectionProps) {
  const enabled = useOrgFeatureFlag('api.developer_portal', nonprofitId);
  if (!nonprofitId || !enabled) return null;
  return (
    <section aria-labelledby="developers-section-title" style={{ fontFamily: DEV_THEME.font }}>
      <h2
        id="developers-section-title"
        style={{ margin: 0, fontSize: '1rem', fontWeight: 700, color: DEV_THEME.ink }}
      >
        Developers
      </h2>
      <p style={{ margin: '0.25rem 0 0.85rem', fontSize: '0.8rem', color: DEV_THEME.muted }}>
        Build on your organization record with the Mind Light REST API.
      </p>
      <div
        style={{
          padding: '1rem 1.1rem',
          borderRadius: 14,
          border: `1px solid ${DEV_THEME.border}`,
          background: DEV_THEME.card,
        }}
      >
        <DevelopersPanel nonprofitId={nonprofitId} />
      </div>
    </section>
  );
}
