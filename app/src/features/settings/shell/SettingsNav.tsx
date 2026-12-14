import React from 'react';
import { Lock, PanelLeftClose, PanelLeftOpen } from 'lucide-react';
import { SETTINGS_THEME as T } from './settingsTheme';
import {
  SETTINGS_NAV_GROUPS,
  type SettingsNavGroup,
  type SettingsNavItem,
} from './settingsNavModel';

export type SettingsNavProps = {
  activePanel: string | null;
  canManage: boolean;
  onNavigate: (item: SettingsNavItem) => void;
  /** Optional nav groups override (for example with flag-gated items inserted). */
  groups?: readonly SettingsNavGroup[];
  /** Whether the rail is collapsed to icons only. Defaults to expanded. */
  collapsed?: boolean;
  /** Flip the collapsed state (renders the chevron toggle when provided). */
  onToggleCollapsed?: () => void;
};

const NavItemButton: React.FC<{
  item: SettingsNavItem;
  active: boolean;
  disabled: boolean;
  collapsed: boolean;
  onSelect: () => void;
}> = ({ item, active, disabled, collapsed, onSelect }) => {
  const [hover, setHover] = React.useState(false);
  const Icon = item.icon;
  const background = active ? T.goldSoft : hover && !disabled ? T.surface : 'transparent';

  return (
    <button
      type="button"
      onClick={disabled ? undefined : onSelect}
      aria-current={active ? 'page' : undefined}
      aria-disabled={disabled || undefined}
      aria-label={collapsed ? item.label : undefined}
      title={collapsed ? item.label : undefined}
      onMouseEnter={() => setHover(true)}
      onMouseLeave={() => setHover(false)}
      style={{
        display: 'flex',
        alignItems: 'center',
        gap: collapsed ? 0 : '0.6rem',
        width: '100%',
        padding: collapsed ? '0.5rem 0' : '0.45rem 0.65rem',
        justifyContent: collapsed ? 'center' : 'flex-start',
        borderRadius: 9,
        border: 'none',
        background,
        color: active ? T.ink : T.muted,
        font: 'inherit',
        fontSize: '0.85rem',
        fontWeight: active ? 600 : 500,
        textAlign: 'left',
        cursor: disabled ? 'not-allowed' : 'pointer',
        opacity: disabled ? 0.55 : 1,
        transition: 'background 120ms ease, color 120ms ease',
      }}
    >
      <Icon
        size={16}
        aria-hidden
        style={{ flexShrink: 0, color: active ? T.gold : 'currentColor' }}
      />
      {!collapsed && (
        <>
          {/* The label never ellipsizes. Until 2026-10-29 it sat on one line
              with the badge, the lock and the active dot, and four of twelve
              labels clipped ("Organization pr…", "P… opens Giving Map"). The
              badge is a second line under the label, not a competitor for it. */}
          <span style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column' }}>
            <span style={{ lineHeight: 1.25 }}>{item.label}</span>
            {item.badge && !disabled && (
              <span
                style={{ fontSize: '0.68rem', fontWeight: 500, color: T.muted, lineHeight: 1.3 }}
              >
                {item.badge}
              </span>
            )}
          </span>
          {disabled && <Lock size={12} aria-hidden style={{ flexShrink: 0, opacity: 0.7 }} />}
          {active && !disabled && (
            <span
              aria-hidden
              style={{
                width: 5,
                height: 5,
                borderRadius: '50%',
                background: T.gold,
                flexShrink: 0,
              }}
            />
          )}
        </>
      )}
    </button>
  );
};

const CollapseToggle: React.FC<{ collapsed: boolean; onToggle: () => void }> = ({
  collapsed,
  onToggle,
}) => {
  const [hover, setHover] = React.useState(false);
  const Icon = collapsed ? PanelLeftOpen : PanelLeftClose;
  const label = collapsed ? 'Expand navigation' : 'Collapse navigation';
  return (
    <button
      type="button"
      onClick={onToggle}
      aria-expanded={!collapsed}
      aria-label={label}
      title={label}
      onMouseEnter={() => setHover(true)}
      onMouseLeave={() => setHover(false)}
      style={{
        display: 'flex',
        alignItems: 'center',
        justifyContent: collapsed ? 'center' : 'flex-end',
        gap: '0.4rem',
        width: '100%',
        padding: '0.35rem 0.5rem',
        marginBottom: '0.4rem',
        borderRadius: 9,
        border: 'none',
        background: hover ? T.surface : 'transparent',
        color: T.muted,
        cursor: 'pointer',
        transition: 'background 120ms ease',
      }}
    >
      <Icon size={16} aria-hidden style={{ flexShrink: 0 }} />
    </button>
  );
};

export const SettingsNav: React.FC<SettingsNavProps> = ({
  activePanel,
  canManage,
  onNavigate,
  groups = SETTINGS_NAV_GROUPS,
  collapsed = false,
  onToggleCollapsed,
}) => (
  <nav
    aria-label="Settings sections"
    style={{ display: 'flex', flexDirection: 'column', gap: '1.05rem', fontFamily: T.font }}
  >
    {onToggleCollapsed && <CollapseToggle collapsed={collapsed} onToggle={onToggleCollapsed} />}
    {groups.map((group) => (
      <div key={group.label}>
        {!collapsed && (
          <div
            style={{
              fontSize: '0.66rem',
              fontWeight: 600,
              // Tracked small caps. A group label has to read as a CATEGORY
              // rather than as a quieter nav item, and at this size weight
              // alone does not carry the distinction: "Account" in 0.7rem/600
              // and "Profile" in 0.85rem/500 were close enough that the eye
              // grouped them as siblings.
              textTransform: 'uppercase',
              letterSpacing: '0.07em',
              color: T.muted,
              opacity: 0.75,
              padding: '0 0.65rem',
              marginBottom: '0.35rem',
            }}
          >
            {group.label}
          </div>
        )}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
          {group.items.map((item) => (
            <NavItemButton
              key={item.panel}
              item={item}
              active={activePanel === item.panel}
              disabled={item.adminOnly && !canManage}
              collapsed={collapsed}
              onSelect={() => onNavigate(item)}
            />
          ))}
        </div>
      </div>
    ))}
  </nav>
);
