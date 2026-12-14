import type { ComponentType, ReactNode } from 'react';
import { MoreHorizontal, PanelLeftClose, PanelLeftOpen, Plus } from 'lucide-react';
import type { PrincipalMembership, StakeholderPrincipal } from '@api';
import { OrgLogo } from '@components/ui';
import { AnimatedBadge } from '@components/ui/AnimatedBadge';
import type { RailCustomWorkspace } from '../railToolkitLayout';
import type { useRailToolkit } from '../RailToolkitCustomizer';
import { StakeholderHatSwitcher } from './StakeholderHatSwitcher';
import type { RailContextTarget } from './V8WorkspaceContextMenu';
import { MORE_GROUP_ID, cwFor, cwVars } from './v8RailHelpers';
import v8Styles from './v8Rail.module.css';

type IdentityModule = typeof import('@lib/workspaceVisualIdentity');
type ToolkitReturn = ReturnType<typeof useRailToolkit>;
type DragProps = ReturnType<ToolkitReturn['getPillDragProps']>;

export interface RailRenderablePill {
  id: string;
  label: string;
  icon: ComponentType<{ size?: number; 'aria-hidden'?: boolean | 'true' | 'false' }>;
  railGroup?: string;
  railOrder?: number;
}

export interface V8RailPillButtonProps {
  pill: RailRenderablePill;
  inMore?: boolean;
  stakeholderMode?: boolean;
  evening: boolean;
  collapsed: boolean;
  rootTab: string;
  targetTab: string;
  selectedCustomId: string | null;
  customList: readonly RailCustomWorkspace[];
  identityMod: IdentityModule | null;
  orgName?: string | null;
  orgMission?: string | null;
  orgCategory?: string | null;
  badge: number;
  label: string;
  drag: DragProps;
  consumeDragClick: (pillId?: string) => boolean;
  onWarm: () => void;
  onOpenContext: (target: RailContextTarget) => void;
  onActivate: (pillId: string, label: string, isCustom: boolean) => void;
}

export function V8RailPillButton({
  pill,
  inMore = false,
  stakeholderMode = false,
  evening,
  collapsed,
  rootTab,
  targetTab,
  selectedCustomId,
  customList,
  identityMod,
  orgName,
  orgMission,
  orgCategory,
  badge,
  label,
  drag,
  consumeDragClick,
  onWarm,
  onOpenContext,
  onActivate,
}: V8RailPillButtonProps) {
  const isCustom = String(pill.id).startsWith('custom:');
  const cw = cwFor(pill.id);
  const entry = isCustom ? customList.find((i) => i.id === pill.id) : null;
  const identity =
    isCustom && identityMod
      ? identityMod.inferWorkspaceVisualIdentity(
          { name: label, orgName, orgMission, orgCategory },
          { iconId: entry?.iconId, colorId: entry?.colorId },
        )
      : null;
  const Icon = identity ? identity.Icon : pill.icon;
  const vars =
    identity && identityMod
      ? identityMod.customWorkspaceRailVars(identity.colorId, evening)
      : cwVars(cw, evening);
  const isCurrent = isCustom
    ? selectedCustomId === pill.id && rootTab === targetTab
    : selectedCustomId === null && rootTab === pill.id;
  const cls = `${v8Styles.ri}${inMore ? ` ${v8Styles.riMore}` : ''}${isCustom ? ` ${v8Styles.riCustom}` : ''}`;
  const navTestKey = isCustom ? pill.id : stakeholderMode ? pill.id : cw;

  const openCtx = (x: number, y: number, el: HTMLElement) => {
    onOpenContext({ pillId: pill.id, label, isCustom, inMore, x, y, triggerEl: el });
  };

  return (
    <button
      type="button"
      className={cls}
      data-cw={cw}
      data-color-id={identity?.colorId}
      data-icon-id={identity?.iconId}
      data-rail-group={inMore ? 'more' : 'primary'}
      style={vars}
      data-walkthrough-anchor={pill.id}
      data-testid={`grid-nav-${navTestKey}`}
      aria-current={isCurrent ? 'page' : undefined}
      aria-label={collapsed ? label : undefined}
      title={collapsed ? label : undefined}
      {...drag}
      onPointerEnter={() => (drag.onPointerEnter(), onWarm())}
      onFocus={onWarm}
      onContextMenu={(e) => (e.preventDefault(), openCtx(e.clientX, e.clientY, e.currentTarget))}
      onKeyDown={(e) => {
        drag.onKeyDown(e);
        if (e.key === 'ContextMenu' || (e.shiftKey && e.key === 'F10')) {
          e.preventDefault();
          const r = e.currentTarget.getBoundingClientRect();
          openCtx(r.right + 6, r.top + 8, e.currentTarget);
        }
      }}
      onClick={() => !consumeDragClick(pill.id) && onActivate(pill.id, label, isCustom)}
    >
      <span className={v8Styles.rit}>
        <Icon size={inMore ? 12 : 14} aria-hidden="true" />
      </span>
      <span className={v8Styles.riLabel}>{label}</span>
      {badge > 0 ? <AnimatedBadge count={badge} className={v8Styles.v8WorkspaceBadge} /> : null}
    </button>
  );
}

export function V8RailHeaderIdentity(p: {
  hasMemberships: boolean;
  memberships: readonly PrincipalMembership[];
  activeMembership: PrincipalMembership | null;
  activePrincipal: StakeholderPrincipal | null;
  displayOrgName: string;
  resolvedLogoUrl: string | null;
  orgLocation?: string | null;
  collapsed: boolean;
  evening: boolean;
  toggleTitle: string;
  onToggleCollapsed: () => void;
  onSwitchHat: (membership: PrincipalMembership) => Promise<boolean>;
}) {
  const CollapseIcon = p.collapsed ? PanelLeftOpen : PanelLeftClose;
  const showHatSwitcher = p.hasMemberships && p.memberships.length > 1;
  return (
    <div
      className={v8Styles.org}
      title={p.collapsed && !showHatSwitcher ? p.displayOrgName : undefined}
    >
      {showHatSwitcher ? (
        <StakeholderHatSwitcher
          memberships={p.memberships}
          activeMembership={p.activeMembership}
          activePrincipal={p.activePrincipal}
          fallbackName={p.displayOrgName}
          collapsed={p.collapsed}
          evening={p.evening}
          onSwitchHat={p.onSwitchHat}
        />
      ) : (
        <>
          <span className={v8Styles.om} data-testid="v8-rail-org-logo">
            <OrgLogo
              src={p.resolvedLogoUrl}
              name={p.displayOrgName}
              className={v8Styles.omImg}
              fallbackClassName={v8Styles.omFallback}
            />
          </span>
          <div className={v8Styles.orgText}>
            <b>{p.displayOrgName}</b>
            {p.orgLocation ? <span>{p.orgLocation}</span> : null}
          </div>
        </>
      )}
      <button
        type="button"
        className={v8Styles.railCollapseBtn}
        onClick={p.onToggleCollapsed}
        aria-label={p.toggleTitle}
        aria-expanded={!p.collapsed}
        title={p.toggleTitle}
        data-testid="scene-rail-collapse"
      >
        <CollapseIcon size={14} aria-hidden="true" />
      </button>
    </div>
  );
}

export function V8RailMoreSection(p: {
  moreLabel: string;
  moreOpen: boolean;
  moreBadge: number;
  leadMoreId?: string;
  evening: boolean;
  collapsed: boolean;
  moreDropProps: ToolkitReturn['moreDropProps'];
  moreGroupDropProps: ToolkitReturn['moreGroupDropProps'];
  onToggleMore: () => void;
  children: ReactNode;
}) {
  return (
    <>
      <button
        type="button"
        className={`${v8Styles.ri} ${v8Styles.riSub}`}
        aria-label={p.collapsed ? p.moreLabel : undefined}
        title={p.collapsed ? p.moreLabel : undefined}
        aria-expanded={p.moreOpen}
        aria-controls={p.moreOpen ? MORE_GROUP_ID : undefined}
        data-testid="scene-rail-more"
        {...p.moreDropProps}
        onClick={p.onToggleMore}
      >
        <MoreHorizontal size={14} aria-hidden="true" />
        <span className={v8Styles.riLabel}>{p.moreLabel}</span>
        {!p.moreOpen && p.moreBadge > 0 ? (
          <AnimatedBadge
            count={p.moreBadge}
            className={v8Styles.v8WorkspaceBadge}
            style={p.leadMoreId ? cwVars(cwFor(p.leadMoreId), p.evening) : undefined}
          />
        ) : null}
      </button>
      {p.moreOpen ? (
        <div
          id={MORE_GROUP_ID}
          role="group"
          aria-label={p.moreLabel}
          className={v8Styles.moreList}
          {...p.moreGroupDropProps}
        >
          {p.children}
        </div>
      ) : null}
    </>
  );
}

export function V8RailNewWorkspaceButton(p: {
  wsSheetOpen: boolean;
  collapsed: boolean;
  onToggle: () => void;
}) {
  return (
    <button
      type="button"
      className={`${v8Styles.ri} ${v8Styles.riAdd}`}
      aria-haspopup="dialog"
      aria-expanded={p.wsSheetOpen}
      aria-label={p.collapsed ? 'New workspace' : undefined}
      title={p.collapsed ? 'New workspace' : undefined}
      data-testid="grid-new-ws"
      onClick={p.onToggle}
    >
      <span className={v8Styles.rit}>
        <Plus size={14} aria-hidden="true" />
      </span>
      <span className={v8Styles.riLabel}>New workspace</span>
    </button>
  );
}
