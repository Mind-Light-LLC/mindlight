import { useState } from 'react';
import { Library, Menu, MoreHorizontal, Settings, X } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { WORKSPACE_NAV_PILLS, useWorkspacePhilSignals } from '@features/phil';
import { AnimatedBadge } from '@components/ui/AnimatedBadge';
import { OrgLogo } from '@components/ui';
import {
  FourRoomsCornerButtons,
  resolveFourRoomsRail,
  resolveRailPillTargetTab,
  useConnectedToolsList,
  useFourRoomsRailEnabled,
  useRailToolkit,
} from '@features/dashboard';
import { TOOL_DISPLAY_NAMES, resolveConnectedTabFallbackBadge } from '../constants';
import UserMenu, { type UserMenuProps } from './UserMenu';
import styles from './sceneChrome.module.css';

export type SceneRailAccount = Pick<
  UserMenuProps,
  | 'user'
  | 'nonprofit'
  | 'userMenuOpen'
  | 'setUserMenuOpen'
  | 'userMenuRef'
  | 'handleLogout'
  | 'navigate'
>;

export interface SceneRailProps {
  activeTab: string;
  setActiveTab: (tabId: string) => void;
  allowedTabs?: string[] | null;
  populatedTabs?: ReadonlySet<string> | readonly string[] | null;
  badges?: Record<string, number | undefined>;
  orgLogoUrl?: string | null;
  orgName?: string | null;
  onOpenMemory: () => void;
  onOpenSettings?: () => void;
  account?: SceneRailAccount | null;
}

type RailPill = (typeof WORKSPACE_NAV_PILLS)[number];

const MORE_GROUP_ID = 'scene-rail-more';
const PHONE_NAV_ID = 'scene-rail-phone-nav';
const MORE_GROUP_STYLE = { display: 'flex', flexDirection: 'column', gap: 4 } as const;

function toPopulatedSet(
  populatedTabs: ReadonlySet<string> | readonly string[] | null | undefined,
): ReadonlySet<string> | null {
  if (!populatedTabs) return null;
  return populatedTabs instanceof Set ? populatedTabs : new Set(populatedTabs);
}

export function splitRailPills(
  pills: readonly RailPill[],
  populatedTabs?: ReadonlySet<string> | readonly string[] | null,
): { primary: RailPill[]; more: RailPill[] } {
  const eligible = pills.filter((pill) => pill.id !== 'discovery-map');
  const populated = toPopulatedSet(populatedTabs);
  const isPrimary = (pill: RailPill): boolean =>
    pill.railGroup === 'primary' && (!populated || pill.id === 'home' || populated.has(pill.id));
  const primary = eligible
    .filter(isPrimary)
    .sort((a, b) => (a.railOrder ?? 0) - (b.railOrder ?? 0));
  return { primary, more: eligible.filter((pill) => !isPrimary(pill)) };
}

function SceneRail({
  activeTab,
  setActiveTab,
  allowedTabs,
  populatedTabs,
  badges,
  orgLogoUrl,
  orgName,
  onOpenMemory,
  onOpenSettings,
  account,
}: SceneRailProps) {
  const { t } = useTranslation('dashboard');
  const rootTab = activeTab.split(':')[0];
  const { tabSignals } = useWorkspacePhilSignals();
  const connectedTools = useConnectedToolsList();

  const badgeFor = (tabId: string) =>
    (badges?.[tabId] ?? 0) + (tabSignals?.[tabId] ?? 0) ||
    resolveConnectedTabFallbackBadge(tabId, connectedTools);

  const basePopulated = toPopulatedSet(populatedTabs);
  const effectivePopulated = basePopulated
    ? new Set([
        ...basePopulated,
        'home',
        rootTab,
        ...(connectedTools.includes('quickbooks') ? ['financials'] : []),
        ...WORKSPACE_NAV_PILLS.filter((p) => badgeFor(p.id) > 0).map((p) => p.id),
      ])
    : null;

  const defaultSplit = splitRailPills(
    WORKSPACE_NAV_PILLS.filter(
      (p) => !p.hidden && p.id !== 'discovery-map' && (!allowedTabs || allowedTabs.includes(p.id)),
    ),
    effectivePopulated,
  );

  const fourRoomsEnabled = useFourRoomsRailEnabled(account?.nonprofit?.id ?? null);
  const fourRoomsSplit = resolveFourRoomsRail({
    enabled: fourRoomsEnabled,
    catalog: WORKSPACE_NAV_PILLS,
    defaultSplit,
    allowedTabs,
    omitCornerTeamFromMore: true,
  });
  const baseOrgKey = account?.nonprofit?.id ?? orgName ?? 'default';
  const toolkit = useRailToolkit(
    fourRoomsEnabled ? `${baseOrgKey}:four-rooms` : baseOrgKey,
    { primary: fourRoomsSplit.primary, more: fourRoomsSplit.more },
    fourRoomsSplit.catalog,
    setActiveTab,
    { skipFourRoomsOverride: true },
  );
  const { primary, more, hasCustomConfig, selectedCustomId } = toolkit;

  const [moreToggled, setMoreToggled] = useState(false);
  const [phoneOpen, setPhoneOpen] = useState(false);
  const moreOpen =
    moreToggled ||
    more.some((p) => p.id === rootTab || (selectedCustomId !== null && p.id === selectedCustomId));
  const displayOrg = orgName || t('rail.workspace');

  const memoryLabel = t('rail.memoryAndFiles', { defaultValue: 'Memory and files' });
  const closeMenuLabel = t('rail.closeMenu', { defaultValue: 'Close workspace navigation' });
  const navLabel = (pillId: string, fallback: string) =>
    t(`nav.${pillId}`, { defaultValue: fallback });
  const moreLabel = t('rail.more', { defaultValue: 'More' });
  const moreBadge = more.reduce((sum, pill) => sum + badgeFor(pill.id), 0);
  const through = (open: () => void) => () => (setPhoneOpen(false), open());
  const badgeEl = (n: number) =>
    n > 0 ? <AnimatedBadge count={n} className={styles.railBadge} /> : null;

  const renderPill = (pill: RailPill) => {
    const Icon = pill.icon;
    const isCustom = String(pill.id).startsWith('custom:');
    const label = isCustom ? pill.label : navLabel(pill.id, pill.label);
    const targetTab = resolveRailPillTargetTab(pill.id, toolkit.config.customWorkspaces);
    const isCurrent = isCustom
      ? selectedCustomId === pill.id && rootTab === targetTab
      : selectedCustomId === null && rootTab === pill.id;
    return (
      <button
        key={pill.id}
        type="button"
        className={styles.railItem}
        aria-current={isCurrent ? 'page' : undefined}
        title={label}
        data-walkthrough-anchor={pill.id}
        {...toolkit.getPillDragProps(pill.id)}
        onClick={through(() => {
          if (toolkit.consumeDragClick(pill.id)) return;
          toolkit.setSelectedCustomId(isCustom ? pill.id : null);
          setActiveTab(targetTab);
        })}
      >
        <Icon size={20} aria-hidden="true" />
        <span>{label}</span>
        {badgeEl(badgeFor(pill.id))}
      </button>
    );
  };

  const avatar = account?.user ? (
    <UserMenu
      {...account}
      collapsed
      setActiveTab={setActiveTab}
      placement="beside"
      dataTestId="scene-rail-account"
    />
  ) : null;

  return (
    <div className={styles.railDock} data-phone-open={phoneOpen ? 'true' : 'false'}>
      <nav id={PHONE_NAV_ID} className={styles.rail} aria-label={t('rail.ariaLabel')}>
        <div className={styles.orgMark} title={displayOrg}>
          <OrgLogo
            src={orgLogoUrl}
            name={displayOrg}
            alt={orgName || t('rail.workspaceLogo')}
            className={styles.orgMarkImg}
          />
        </div>
        {primary.map(renderPill)}
        {more.length > 0 || hasCustomConfig ? (
          <>
            <button
              type="button"
              className={styles.railItem}
              title={moreLabel}
              aria-expanded={moreOpen}
              aria-controls={moreOpen ? MORE_GROUP_ID : undefined}
              data-testid="scene-rail-more"
              {...toolkit.moreDropProps}
              onClick={() => setMoreToggled((open) => !open)}
            >
              <MoreHorizontal size={20} aria-hidden="true" />
              <span>{moreLabel}</span>
              {!moreOpen ? badgeEl(moreBadge) : null}
            </button>
            {moreOpen ? (
              <div id={MORE_GROUP_ID} role="group" aria-label={moreLabel} style={MORE_GROUP_STYLE}>
                {more.map(renderPill)}
              </div>
            ) : null}
          </>
        ) : null}
        {connectedTools.length > 0 ? (
          <div className={styles.connectedBlock}>
            <div className={styles.connectedSection} data-testid="scene-rail-connected-section">
              <div className={styles.connectedHeading}>CONNECTED</div>
              <ul className={styles.connectedList}>
                {connectedTools.map((toolKey) => {
                  const name =
                    TOOL_DISPLAY_NAMES[toolKey] ??
                    toolKey.charAt(0).toUpperCase() + toolKey.slice(1);
                  return (
                    <li
                      key={toolKey}
                      data-testid={`scene-rail-connected-${toolKey}`}
                      className={styles.connectedRow}
                      title={`${name} connected`}
                    >
                      <span className={styles.connectedDot} aria-hidden="true">
                        ●
                      </span>
                      <span className={styles.connectedName}>{name}</span>
                    </li>
                  );
                })}
              </ul>
            </div>
            <button
              type="button"
              className={styles.connectToolsBtn}
              data-testid="scene-rail-connect-tools-btn"
              title="Connect your tools"
              onClick={through(() =>
                window.dispatchEvent(new CustomEvent('ml-open-connect-tools-modal')),
              )}
            >
              <span className={styles.connectToolsPlus} aria-hidden="true">
                +
              </span>
              <span className={styles.connectToolsLabel}>Connect tools</span>
            </button>
          </div>
        ) : null}
        <div className={styles.railSpacer} />
        <div className={styles.railDivider} aria-hidden="true" />
        <button
          type="button"
          className={styles.railItem}
          title={memoryLabel}
          onClick={through(onOpenMemory)}
          data-testid="scene-rail-memory"
        >
          <Library size={20} aria-hidden="true" />
          <span>{memoryLabel}</span>
        </button>
        {fourRoomsEnabled ? (
          <FourRoomsCornerButtons
            rootTab={rootTab}
            allowedTabs={allowedTabs}
            className={styles.railItem}
            philLabel={t('rail.phil', { defaultValue: 'Phil' })}
            teamLabel={navLabel('team', 'Team')}
            through={through}
            setActiveTab={setActiveTab}
          />
        ) : null}
        {onOpenSettings ? (
          <button
            type="button"
            className={styles.railItem}
            title={t('menu.settings')}
            aria-haspopup="dialog"
            data-testid="scene-rail-settings"
            onClick={(e) => (e.currentTarget.focus(), setPhoneOpen(false), onOpenSettings())}
          >
            <Settings size={20} aria-hidden="true" />
            <span>{t('menu.settings')}</span>
          </button>
        ) : null}
        {avatar ? <div className={styles.railAccount}>{avatar}</div> : null}
      </nav>
      <div className={styles.phoneBar} data-testid="scene-rail-phone-bar">
        <button
          type="button"
          className={styles.phoneBarButton}
          aria-expanded={phoneOpen}
          aria-controls={PHONE_NAV_ID}
          aria-label={
            phoneOpen
              ? closeMenuLabel
              : t('rail.openMenu', { defaultValue: 'Open workspace navigation' })
          }
          data-testid="scene-rail-phone-menu"
          onClick={() => setPhoneOpen((open) => !open)}
        >
          {phoneOpen ? <X size={18} aria-hidden="true" /> : <Menu size={18} aria-hidden="true" />}
        </button>
        <div className={styles.phoneBarName}>{displayOrg}</div>
        {avatar}
      </div>
      {phoneOpen ? (
        <button
          type="button"
          className={styles.phoneScrim}
          aria-label={closeMenuLabel}
          onClick={() => setPhoneOpen(false)}
        />
      ) : null}
    </div>
  );
}

export default SceneRail;
