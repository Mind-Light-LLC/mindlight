import { Fragment, useState, type MouseEvent, type ReactNode } from 'react';
import { FolderOpen, Library, Menu, Settings, Sparkles, X } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useWorkspace } from '@contexts/WorkspaceContext';
import { philApprovalBadgeTitle, usePhilApprovalBadge } from '@features/phil';
import { PhilInboxRailButton } from '@features/phil-inbox';
import { AnimatedBadge } from '@components/ui/AnimatedBadge';
import type { SceneRailAccount } from '../v2/DashboardFrame/components/SceneRail';
import UserMenu from '../v2/DashboardFrame/components/UserMenu';
import styles from '../v2/DashboardFrame/components/sceneChrome.module.css';
import { PHONE_NAV_ID } from './v8RailHelpers';
import v8Styles from './v8Rail.module.css';

/**
 * The Phil page inside the `phil` tab (`PHIL_OVERVIEW_TAB_ID` in features/phil-page).
 * A literal, not an import, so the rail does not pull that page into its chunk;
 * V8RailFooter.test.tsx and philPageModel.test.ts pin the same literal.
 */
const PHIL_PAGE_TAB = 'phil:overview';

export function useV8RailFooter(p: {
  rootTab: string;
  collapsed?: boolean;
  displayOrgName: string;
  onDismissSheet: () => void;
  onClearCustom: () => void;
  onOpenMemory: () => void;
  onOpenFiles?: () => void;
  onOpenSettings?: () => void;
  stakeholderMode?: boolean;
  setActiveTab: (tabId: string) => void;
  account?: SceneRailAccount | null;
}) {
  const [phoneOpen, setPhoneOpen] = useState(false);
  const { t } = useTranslation('dashboard');
  const { philManagePage } = useWorkspace() as { philManagePage?: boolean };
  const approvals = usePhilApprovalBadge();
  const approvalCount = approvals.error ? 0 : approvals.count;
  const showPhil = philManagePage === true;
  const philLabel = t('rail.phil', { defaultValue: 'Phil' });
  const memoryLabel = p.stakeholderMode
    ? t('rail.memory', { defaultValue: 'Memory' })
    : t('rail.memoryAndFiles', { defaultValue: 'Memory and files' });
  const filesLabel = t('rail.files', { defaultValue: 'Files' });
  const inboxLabel = t('rail.inbox', { defaultValue: 'Inbox' });
  const rowClass = `${v8Styles.ri} ${v8Styles.riSub} ${v8Styles.riFooter}`;
  // Phil's inbox, right after Memory and files and before Settings. It renders
  // nothing until this person has a notice, and nothing on a failed read. A
  // stakeholder hat holds no seat in the org, so it has no notices to show.
  const inboxDoor = p.stakeholderMode ? null : (
    <PhilInboxRailButton
      className={rowClass}
      badgeClassName={styles.railBadge}
      labelClassName={v8Styles.riLabel}
      label={inboxLabel}
      iconSize={14}
    />
  );
  const closeLabel = t('rail.closeMenu', { defaultValue: 'Close workspace navigation' });
  const openLabel = t('rail.openMenu', { defaultValue: 'Open workspace navigation' });
  const badge = (count: number) =>
    count > 0 ? <AnimatedBadge count={count} className={styles.railBadge} /> : null;
  const closeAll = () => (setPhoneOpen(false), p.onDismissSheet());
  const openPhil = () => (closeAll(), p.onClearCustom(), p.setActiveTab(PHIL_PAGE_TAB));
  const avatar = p.account?.user ? (
    <UserMenu
      {...p.account}
      collapsed
      setActiveTab={p.setActiveTab}
      placement="beside"
      dataTestId="scene-rail-account"
    />
  ) : null;

  const rows: Array<{
    id: string;
    icon: ReactNode;
    label: string;
    title: string;
    current?: boolean;
    dialog?: boolean;
    badge?: ReactNode;
    onClick: (e: MouseEvent<HTMLButtonElement>) => void;
  } | null> = [
    showPhil
      ? {
          id: 'scene-rail-phil',
          icon: <Sparkles size={14} aria-hidden="true" />,
          label: philLabel,
          title: philApprovalBadgeTitle(approvals, philLabel),
          current: p.rootTab === 'phil',
          badge: badge(approvalCount),
          onClick: openPhil,
        }
      : null,
    {
      id: 'scene-rail-memory',
      icon: <Library size={14} aria-hidden="true" />,
      label: memoryLabel,
      title: memoryLabel,
      onClick: () => (closeAll(), p.onOpenMemory()),
    },
    p.stakeholderMode
      ? {
          id: 'scene-rail-files',
          icon: <FolderOpen size={14} aria-hidden="true" />,
          label: filesLabel,
          title: filesLabel,
          onClick: () => (closeAll(), (p.onOpenFiles ?? p.onOpenMemory)()),
        }
      : null,
    p.onOpenSettings
      ? {
          id: 'scene-rail-settings',
          icon: <Settings size={14} aria-hidden="true" />,
          label: t('menu.settings'),
          title: t('menu.settings'),
          dialog: true,
          onClick: (e) => (e.currentTarget.focus(), closeAll(), p.onOpenSettings?.()),
        }
      : null,
  ];

  const navFooter = (
    <>
      <div className={v8Styles.rsp} />
      <div className={v8Styles.divider} aria-hidden="true" />
      {rows.map((r) =>
        r ? (
          <Fragment key={r.id}>
            <button
              type="button"
              className={rowClass}
              aria-current={r.current ? 'page' : undefined}
              aria-haspopup={r.dialog ? 'dialog' : undefined}
              aria-label={p.collapsed ? r.title : undefined}
              title={r.title}
              data-testid={r.id}
              onClick={r.onClick}
            >
              {r.icon}
              <span className={v8Styles.riLabel}>{r.label}</span>
              {r.badge}
            </button>
            {r.id === 'scene-rail-memory' ? inboxDoor : null}
          </Fragment>
        ) : null,
      )}
      {avatar ? <div className={v8Styles.accountWrap}>{avatar}</div> : null}
    </>
  );

  const phoneChrome = (
    <>
      <div className={styles.phoneBar} data-testid="scene-rail-phone-bar">
        <button
          type="button"
          className={styles.phoneBarButton}
          aria-expanded={phoneOpen}
          aria-controls={PHONE_NAV_ID}
          aria-label={phoneOpen ? closeLabel : openLabel}
          data-testid="scene-rail-phone-menu"
          onClick={() => setPhoneOpen((open) => !open)}
        >
          {phoneOpen ? <X size={18} aria-hidden="true" /> : <Menu size={18} aria-hidden="true" />}
        </button>
        <div className={styles.phoneBarName}>{p.displayOrgName}</div>
        {avatar}
      </div>
      {phoneOpen ? (
        <button
          type="button"
          className={styles.phoneScrim}
          aria-label={closeLabel}
          onClick={() => setPhoneOpen(false)}
        />
      ) : null}
    </>
  );

  return { phoneOpen, closeAll, navFooter, phoneChrome };
}
