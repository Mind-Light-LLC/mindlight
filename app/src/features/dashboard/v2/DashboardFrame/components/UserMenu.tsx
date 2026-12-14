import React, { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { BadgeCheck, ChevronDown, CreditCard, HelpCircle, Settings, User } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useProfile } from '@contexts/UserProfileContext';
import type { ProfileLike } from '@lib/auth/personaNavigation';
import { writeActiveWorkspaceId } from '@lib/auth/activeWorkspace';
import { dashboardPathFor, markConfirmedNonprofitId } from '@lib/dashboardPathFor';
import { resolveStoredProfileAvatarUrl } from '@lib/profileAvatar';
import { listWorkspaceNonprofits } from '@lib/workspaceMemberships';
import UserMenuDropdownPanel from './UserMenuDropdownPanel';

/** Light chip: matches warm sidebar rails + Phil launch control */
const CHIP_BG = 'color-mix(in srgb, #ffffff 88%, var(--ml-color-bg-surface, #ebe4d8))';
const CHIP_BG_HOVER = 'color-mix(in srgb, var(--ml-color-text-primary, #0f172a) 7%, #ffffff)';
const CHIP_BG_OPEN = 'color-mix(in srgb, var(--ml-color-text-primary, #0f172a) 9%, #ffffff)';
const CHIP_BORDER = '1px solid var(--ml-color-border-subtle, rgba(15, 23, 42, 0.1))';
const CHIP_BORDER_FOCUS = '1px solid var(--ml-color-border-strong, rgba(15, 23, 42, 0.14))';
const CHIP_TEXT = 'var(--ml-color-text-primary, #111827)';
const CHIP_MUTED = 'var(--ml-color-text-muted, #64748b)';
const AVATAR_RING = '1px solid var(--ml-color-border-subtle, rgba(15, 23, 42, 0.12))';

type UserMenuUser = {
  id?: string;
  email?: string;
  user_metadata?: { full_name?: string; avatar_url?: string; picture?: string };
} | null;

type NonprofitLite = {
  id?: string;
  public_id?: string | null;
  name?: string;
  logo_url?: string | null;
  plan_type?: string | null;
} | null;

export interface UserMenuProps {
  user: UserMenuUser;
  nonprofit: NonprofitLite;
  collapsed: boolean;
  userMenuOpen: boolean;
  setUserMenuOpen: (open: boolean) => void;
  userMenuRef: React.RefObject<HTMLDivElement | null>;
  setActiveTab: (tab: string) => void;
  handleLogout: () => void;
  showName?: boolean;
  /** Panel edge alignment; 'right' when the trigger sits at the viewport's right edge. */
  align?: 'left' | 'right';
  /** Router push, injected by the shell so this menu stays router-free. */
  navigate?: (path: string) => void;
  /** Where the panel opens; 'beside' is the scene rail's flyout. See the panel. */
  placement?: 'below' | 'beside';
  /** Test hook on the collapsed trigger; the scene rail's avatar carries one. */
  dataTestId?: string;
}

const UserMenu = ({
  user,
  nonprofit,
  collapsed,
  userMenuOpen,
  setUserMenuOpen,
  userMenuRef,
  setActiveTab,
  handleLogout,
  showName = false,
  align = 'left',
  navigate,
  placement = 'below',
  dataTestId,
}: UserMenuProps) => {
  const { t } = useTranslation('dashboard');
  const { profile, fetchProfile } = useProfile() as {
    profile?: (ProfileLike & { full_name?: string; avatar_url?: string }) | null;
    fetchProfile: (
      uid?: string | null,
      options?: { silent?: boolean },
    ) => Promise<Record<string, unknown> | null>;
  };

  const [brokenAvatarUrl, setBrokenAvatarUrl] = useState<string | null>(null);
  const workspaces = listWorkspaceNonprofits((profile ?? null) as ProfileLike);
  const activeNonprofitId = nonprofit?.id ? String(nonprofit.id) : null;

  const handleSelectWorkspace = (nextNonprofitId: string) => {
    setUserMenuOpen(false);
    // Record the choice first: the route guard reads it to decide the default
    // workspace, so writing it after the push would lose the switch on reload.
    writeActiveWorkspaceId(nextNonprofitId);
    markConfirmedNonprofitId(nextNonprofitId);
    void fetchProfile(user?.id, { silent: true });
    const target =
      nonprofit && nextNonprofitId === activeNonprofitId
        ? dashboardPathFor(nonprofit)
        : dashboardPathFor(nextNonprofitId);
    if (navigate) navigate(target);
    else window.location.assign(target);
  };

  if (!user) return null;

  const isVerified =
    nonprofit?.plan_type === 'verified' || nonprofit?.plan_type === 'verified_partner';

  const userFallback = t('menu.userFallback');
  const shortName =
    profile?.full_name?.trim().split(' ')[0] ||
    user?.user_metadata?.full_name?.trim().split(' ')[0] ||
    user?.email?.split('@')[0] ||
    userFallback;

  const fullName =
    profile?.full_name || user?.user_metadata?.full_name || user?.email || userFallback;

  const userInitial = shortName.slice(0, 1).toUpperCase();

  const rawAvatarUrl = resolveStoredProfileAvatarUrl({
    avatarUrl: profile?.avatar_url,
    metadata: (user?.user_metadata as Record<string, unknown> | undefined) ?? null,
  });
  const avatarUrl = rawAvatarUrl && rawAvatarUrl !== brokenAvatarUrl ? rawAvatarUrl : null;

  const avatarChip = (sizePx: number, fontRem: string) => {
    const common: React.CSSProperties = {
      width: sizePx,
      height: sizePx,
      borderRadius: '50%',
      flexShrink: 0,
      border: AVATAR_RING,
      overflow: 'hidden',
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
    };
    if (avatarUrl) {
      return (
        <span aria-hidden style={common}>
          <img
            src={avatarUrl}
            alt=""
            onError={() => setBrokenAvatarUrl(avatarUrl)}
            style={{ width: '100%', height: '100%', objectFit: 'cover' }}
          />
        </span>
      );
    }
    return (
      <span
        aria-hidden
        style={{
          ...common,
          background: 'color-mix(in srgb, var(--ml-color-text-primary, #0f172a) 6%, #ffffff)',
          fontSize: fontRem,
          fontWeight: 800,
          color: CHIP_TEXT,
        }}
      >
        {userInitial}
      </span>
    );
  };

  const go = (tab: string) => () => {
    setActiveTab(tab);
    setUserMenuOpen(false);
  };
  const menuItems = [
    { icon: Settings, label: t('menu.settings'), onClick: go('settings') },
    { icon: User, label: t('menu.myProfile'), onClick: go('settings:profile') },
    { icon: CreditCard, label: t('menu.billing'), onClick: go('settings:billing') },
    { icon: HelpCircle, label: t('menu.help'), onClick: go('settings:support') },
  ];

  const dropdown = (
    <UserMenuDropdownPanel
      collapsed={collapsed}
      align={align}
      placement={placement}
      email={user?.email}
      fullName={fullName}
      avatarUrl={avatarUrl}
      isVerified={isVerified}
      menuItems={menuItems}
      onLogout={handleLogout}
      workspaces={workspaces}
      activeNonprofitId={activeNonprofitId}
      onSelectWorkspace={handleSelectWorkspace}
    />
  );

  if (collapsed) {
    const isBeside = placement === 'beside';
    return (
      <div
        ref={userMenuRef}
        data-user-menu-root="true"
        data-rail-account-wrap={isBeside ? 'true' : undefined}
        style={{
          position: 'relative',
          flexShrink: 0,
          display: 'flex',
          alignItems: 'center',
          justifyContent: isBeside ? 'flex-start' : 'center',
          width: isBeside ? '100%' : undefined,
        }}
      >
        <button
          type="button"
          aria-expanded={userMenuOpen}
          aria-haspopup="menu"
          aria-label={t('menu.accountMenuFor', { name: fullName })}
          title={fullName}
          data-testid={dataTestId}
          data-placement={placement}
          onClick={() => setUserMenuOpen(!userMenuOpen)}
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: isBeside ? 'flex-start' : 'center',
            gap: isBeside ? '10px' : 0,
            width: isBeside ? '100%' : 40,
            minHeight: 40,
            padding: 0,
            borderRadius: isBeside ? '12px' : '50%',
            cursor: 'pointer',
            border: isBeside
              ? 'none'
              : userMenuOpen
                ? `2px solid var(--ml-color-border-strong, rgba(15, 23, 42, 0.16))`
                : CHIP_BORDER,
            background: isBeside
              ? userMenuOpen
                ? 'var(--scn-gold-soft, rgba(146, 112, 44, 0.12))'
                : 'transparent'
              : userMenuOpen
                ? CHIP_BG_OPEN
                : CHIP_BG,
            overflow: 'hidden',
            flexShrink: 0,
            textAlign: 'left',
          }}
        >
          {avatarChip(40, '0.85rem')}
          {isBeside ? (
            <span
              data-rail-account-label="true"
              style={{
                display: 'flex',
                flexDirection: 'column',
                minWidth: 0,
                overflow: 'hidden',
                whiteSpace: 'nowrap',
              }}
            >
              <span
                style={{
                  fontSize: 13,
                  fontWeight: 700,
                  color: 'var(--scn-ink, #1c1913)',
                  overflow: 'hidden',
                  textOverflow: 'ellipsis',
                  lineHeight: 1.2,
                }}
              >
                {shortName}
              </span>
              <span
                style={{
                  fontSize: 11,
                  fontWeight: 500,
                  color: 'var(--scn-muted, #7a7159)',
                  overflow: 'hidden',
                  textOverflow: 'ellipsis',
                  lineHeight: 1.2,
                }}
              >
                Profile & account
              </span>
            </span>
          ) : null}
        </button>
        <AnimatePresence>{userMenuOpen && dropdown}</AnimatePresence>
      </div>
    );
  }

  if (!showName) {
    return (
      <div
        ref={userMenuRef}
        data-user-menu-root="true"
        style={{ position: 'relative', flexShrink: 0 }}
      >
        <button
          type="button"
          aria-expanded={userMenuOpen}
          aria-haspopup="menu"
          aria-label={t('menu.accountMenuFor', { name: fullName })}
          title={fullName}
          onClick={() => setUserMenuOpen(!userMenuOpen)}
          style={{
            position: 'relative',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            width: 34,
            height: 34,
            padding: 0,
            borderRadius: '50%',
            cursor: 'pointer',
            border: userMenuOpen ? CHIP_BORDER_FOCUS : CHIP_BORDER,
            background: userMenuOpen ? CHIP_BG_OPEN : CHIP_BG,
            overflow: 'visible',
            flexShrink: 0,
          }}
        >
          {avatarChip(34, '0.85rem')}
          {isVerified && (
            <BadgeCheck
              size={14}
              color="#7dd3fc"
              fill="#0c4a6e"
              aria-label={t('menu.verifiedNonprofit')}
              style={{
                position: 'absolute',
                bottom: -2,
                right: -2,
                background: '#ffffff',
                borderRadius: '50%',
                pointerEvents: 'none',
              }}
            />
          )}
        </button>
        <AnimatePresence>{userMenuOpen && dropdown}</AnimatePresence>
      </div>
    );
  }

  return (
    <div ref={userMenuRef} data-user-menu-root="true" style={{ position: 'relative' }}>
      <div
        role="button"
        tabIndex={0}
        onClick={() => setUserMenuOpen(!userMenuOpen)}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            setUserMenuOpen(!userMenuOpen);
          }
        }}
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: '0.45rem',
          padding: '0.35rem 0.45rem',
          background: userMenuOpen ? CHIP_BG_OPEN : CHIP_BG,
          borderRadius: '10px',
          cursor: 'pointer',
          flex: 1,
          width: '100%',
          maxWidth: '100%',
          border: userMenuOpen ? CHIP_BORDER_FOCUS : CHIP_BORDER,
          transition: 'all 0.2s ease',
          overflow: 'hidden',
        }}
        onMouseEnter={(e) => {
          if (!userMenuOpen) e.currentTarget.style.background = CHIP_BG_HOVER;
        }}
        onMouseLeave={(e) => {
          if (!userMenuOpen) e.currentTarget.style.background = CHIP_BG;
        }}
      >
        {avatarChip(32, '0.85rem')}
        <div style={{ display: 'flex', flexDirection: 'column', overflow: 'hidden', flex: 1 }}>
          <span
            style={{
              fontSize: '0.85rem',
              fontWeight: '700',
              color: CHIP_TEXT,
              whiteSpace: 'nowrap',
              overflow: 'hidden',
              textOverflow: 'ellipsis',
              display: 'flex',
              alignItems: 'center',
              gap: '0.2rem',
            }}
          >
            {shortName}
            {isVerified && (
              <BadgeCheck
                size={14}
                color="#7dd3fc"
                fill="#0c4a6e"
                title={t('menu.verifiedNonprofit')}
                style={{ flexShrink: 0 }}
              />
            )}
          </span>
        </div>
        <motion.div
          animate={{ rotate: userMenuOpen ? 180 : 0 }}
          style={{ color: CHIP_MUTED, display: 'flex' }}
        >
          <ChevronDown size={14} style={{ flexShrink: 0 }} />
        </motion.div>
      </div>

      <AnimatePresence>{userMenuOpen && dropdown}</AnimatePresence>
    </div>
  );
};

export default UserMenu;
