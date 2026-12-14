import React, { useState } from 'react';
import { motion } from 'framer-motion';
import { BadgeCheck, LogOut, LucideIcon } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { resolveStoredProfileAvatarUrl } from '@lib/profileAvatar';
import { workspaceRoleLine, type WorkspaceNonprofitEntry } from '@lib/workspaceMemberships';
import WorkspaceSwitcherSection from '@components/ui/WorkspaceSwitcherSection';

export interface UserMenuDropdownPanelProps {
  fullName: string;
  /** Under the name only when the open workspace has no title or seat on record. */
  email?: string | null;
  avatarUrl?: string | null;
  isVerified: boolean;
  menuItems: Array<{ icon: LucideIcon; label: string; onClick: () => void }>;
  onLogout: () => void;
  collapsed: boolean;
  /** Which edge of the trigger the panel hugs. 'right' keeps a panel opened
   *  from the viewport's right edge on screen. Ignored when `placement` is
   *  'beside'. */
  align?: 'left' | 'right';
  /**
   * 'below' drops the panel under the trigger (the classic sidebar chip).
   * 'beside' flies it out to the right, bottom-aligned: the scene rail's
   * avatar sits at the foot of a 76px column that clips its own overflow, so
   * a panel dropped below it would never be seen.
   */
  placement?: 'below' | 'beside';
  /** Every workspace this identity may open. Renders a switcher when > 1. */
  workspaces: WorkspaceNonprofitEntry[];
  activeNonprofitId: string | null;
  onSelectWorkspace: (nonprofitId: string) => void;
}

const UserMenuDropdownPanel = ({
  fullName,
  email,
  avatarUrl,
  isVerified,
  menuItems,
  onLogout,
  collapsed,
  align = 'left',
  placement = 'below',
  workspaces,
  activeNonprofitId,
  onSelectWorkspace,
}: UserMenuDropdownPanelProps) => {
  const { t } = useTranslation('dashboard');
  const { t: tCommon } = useTranslation('common');
  const [brokenAvatarUrl, setBrokenAvatarUrl] = useState<string | null>(null);
  const rawAvatarUrl = resolveStoredProfileAvatarUrl({ avatarUrl });
  const resolvedAvatarUrl = rawAvatarUrl && rawAvatarUrl !== brokenAvatarUrl ? rawAvatarUrl : null;
  // Who you are in the open workspace (job title and seat); the email as before when unknown.
  const activeWorkspace = workspaces.find((entry) => entry.nonprofitId === activeNonprofitId);
  const accountLine = workspaceRoleLine(activeWorkspace) ?? email;

  return (
    <motion.div
      initial={{ opacity: 0, y: -10, scale: 0.95 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      exit={{ opacity: 0, y: -10, scale: 0.95 }}
      transition={{ duration: 0.15 }}
      style={{
        position: 'absolute',
        ...(placement === 'beside'
          ? { bottom: 0, left: 'calc(100% + 14px)' }
          : {
              top: 'calc(100% + 8px)',
              left: align === 'right' ? 'auto' : collapsed ? '50%' : 0,
              right: align === 'right' ? 0 : undefined,
              transform: align === 'left' && collapsed ? 'translateX(-50%)' : undefined,
            }),
        width: placement === 'beside' ? '260px' : '220px',
        background: '#ffffff',
        border: '1px solid rgba(0,0,0,0.08)',
        borderRadius: '16px',
        boxShadow: '0 10px 40px rgba(0,0,0,0.12)',
        overflow: 'hidden',
        // Only above its siblings: the rail's layer (z-index 30) caps it under the Phil
        // bar, so the bar steps back while this menu is open (`railOverlayClaim`).
        zIndex: 200,
      }}
    >
      <div
        style={{
          padding: '1rem',
          borderBottom: '1px solid rgba(0,0,0,0.06)',
          background: 'rgba(0,0,0,0.02)',
        }}
      >
        <div style={{ display: 'flex', gap: '0.75rem', alignItems: 'flex-start' }}>
          {resolvedAvatarUrl ? (
            <img
              src={resolvedAvatarUrl}
              alt=""
              width={44}
              height={44}
              onError={() => setBrokenAvatarUrl(resolvedAvatarUrl)}
              style={{
                borderRadius: '50%',
                objectFit: 'cover',
                flexShrink: 0,
                border: '1px solid rgba(15,23,42,0.1)',
              }}
            />
          ) : null}
          <div style={{ flex: 1, minWidth: 0 }}>
            <div
              style={{
                fontSize: '0.9rem',
                fontWeight: '700',
                color: '#1a1a1a',
                marginBottom: '0.25rem',
                display: 'flex',
                alignItems: 'center',
                gap: '0.35rem',
              }}
            >
              {fullName}
              {isVerified && (
                <BadgeCheck
                  size={16}
                  color="#3b82f6"
                  fill="white"
                  title={t('menu.verifiedNonprofit')}
                  style={{ flexShrink: 0 }}
                />
              )}
            </div>
            <div
              style={{
                fontSize: '0.75rem',
                color: '#888',
                overflow: 'hidden',
                textOverflow: 'ellipsis',
              }}
            >
              {accountLine}
            </div>
          </div>
        </div>
      </div>

      <div style={{ padding: '0.5rem' }}>
        {menuItems.map((item, idx) => (
          <button
            key={idx}
            type="button"
            onClick={item.onClick}
            style={{
              width: '100%',
              display: 'flex',
              alignItems: 'center',
              gap: '0.75rem',
              padding: '0.75rem',
              background: 'transparent',
              border: 'none',
              borderRadius: '10px',
              cursor: 'pointer',
              color: '#1a1a1a',
              fontSize: '0.85rem',
              fontWeight: '500',
              textAlign: 'left',
              transition: 'all 0.15s ease',
            }}
            onMouseEnter={(e) => (e.currentTarget.style.background = 'rgba(0,0,0,0.04)')}
            onMouseLeave={(e) => (e.currentTarget.style.background = 'transparent')}
          >
            <item.icon size={18} color="#666" />
            {item.label}
          </button>
        ))}
      </div>

      {/*
        The workspace list sits directly under the navigation items and above Log out,
        because switching org is a DESTINATION, not a preference. It renders only for
        identities holding more than one active membership. The language row that sat
        here is gone: the language switcher is on the product definition's Out list.
      */}
      <WorkspaceSwitcherSection
        workspaces={workspaces}
        activeNonprofitId={activeNonprofitId}
        onSelect={onSelectWorkspace}
      />

      <div style={{ padding: '0.5rem', borderTop: '1px solid rgba(0,0,0,0.06)' }}>
        <button
          type="button"
          onClick={onLogout}
          style={{
            width: '100%',
            display: 'flex',
            alignItems: 'center',
            gap: '0.75rem',
            padding: '0.75rem',
            background: 'transparent',
            border: 'none',
            borderRadius: '10px',
            cursor: 'pointer',
            color: '#ef4444',
            fontSize: '0.85rem',
            fontWeight: '600',
            textAlign: 'left',
            transition: 'all 0.15s ease',
          }}
          onMouseEnter={(e) => (e.currentTarget.style.background = 'rgba(239, 68, 68, 0.08)')}
          onMouseLeave={(e) => (e.currentTarget.style.background = 'transparent')}
        >
          <LogOut size={18} />
          {tCommon('logOut')}
        </button>
      </div>
    </motion.div>
  );
};

export default UserMenuDropdownPanel;
