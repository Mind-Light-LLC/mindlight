import React from 'react';
import { Building2, Check } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import type { WorkspaceNonprofitEntry } from '@lib/workspaceMemberships';

/**
 * The workspace list inside the account menu.
 *
 * Until this existed there was no switcher anywhere in the nonprofit
 * workspace: an identity with two active memberships could see exactly one of
 * them and had no control at all over which. Renders nothing for the single
 * -workspace case, which is most users, so the menu is unchanged for them.
 *
 * Presentational only. Navigation is injected so the account menu keeps owning
 * its own router access.
 */
export interface WorkspaceSwitcherSectionProps {
  workspaces: WorkspaceNonprofitEntry[];
  activeNonprofitId: string | null;
  onSelect: (nonprofitId: string) => void;
}

const ROW_STYLE: React.CSSProperties = {
  width: '100%',
  display: 'flex',
  alignItems: 'center',
  gap: '0.6rem',
  padding: '0.55rem 0.75rem',
  background: 'transparent',
  border: 'none',
  borderRadius: '10px',
  cursor: 'pointer',
  color: '#1a1a1a',
  fontSize: '0.82rem',
  fontWeight: 600,
  textAlign: 'left',
};

const WorkspaceSwitcherSection = ({
  workspaces,
  activeNonprofitId,
  onSelect,
}: WorkspaceSwitcherSectionProps) => {
  const { t } = useTranslation('dashboard');

  if (workspaces.length < 2) return null;

  return (
    <div
      style={{
        padding: '0.5rem',
        borderTop: '1px solid rgba(0,0,0,0.06)',
      }}
    >
      <div
        style={{
          padding: '0.25rem 0.75rem 0.4rem',
          fontSize: '0.66rem',
          fontWeight: 800,
          letterSpacing: '0.08em',
          textTransform: 'uppercase',
          color: '#8a8a8a',
        }}
      >
        {t('switcher.heading')}
      </div>
      {workspaces.map((workspace) => {
        const isActive = workspace.nonprofitId === activeNonprofitId;
        return (
          <button
            key={workspace.nonprofitId}
            type="button"
            aria-current={isActive ? 'true' : undefined}
            onClick={() => {
              if (isActive) return;
              onSelect(workspace.nonprofitId);
            }}
            style={{
              ...ROW_STYLE,
              cursor: isActive ? 'default' : 'pointer',
              background: isActive ? 'rgba(0,0,0,0.04)' : 'transparent',
            }}
            onMouseEnter={(e) => {
              if (!isActive) e.currentTarget.style.background = 'rgba(0,0,0,0.04)';
            }}
            onMouseLeave={(e) => {
              if (!isActive) e.currentTarget.style.background = 'transparent';
            }}
          >
            <Building2 size={16} color="#666" aria-hidden="true" style={{ flexShrink: 0 }} />
            <span
              style={{
                flex: 1,
                minWidth: 0,
                overflow: 'hidden',
                textOverflow: 'ellipsis',
                whiteSpace: 'nowrap',
              }}
            >
              {workspace.name ?? t('switcher.yourOrganization')}
            </span>
            {isActive && (
              <Check
                size={15}
                color="#16a34a"
                aria-label={t('switcher.currentWorkspace')}
                style={{ flexShrink: 0 }}
              />
            )}
          </button>
        );
      })}
    </div>
  );
};

export default WorkspaceSwitcherSection;
