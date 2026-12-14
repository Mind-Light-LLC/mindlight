import { Suspense, useId, useMemo, useState } from 'react';
import { X } from 'lucide-react';
import type { PhilNotice } from '@api';
import Modal from '@components/ui/Modal';
import { useWorkspace } from '@contexts/WorkspaceContext';
import {
  WorkspaceCardPage,
  v8Faces,
  type CardLayoutStore,
  type CardViewer,
} from '@features/widgets';
import { getTeamRoleTier } from '@lib/teamRoleTiers';
import { InboxCardProvider } from './inboxCardContext';
import { INBOX_SEEDS, inboxCardRegistry } from './inboxCardRegistry';
import { quietWindowSummary } from './notifyPrefsModel';
import type { PhilInboxState } from './usePhilInbox';
import { usePhilNotifyPrefs, type PhilNotifyPrefsState } from './usePhilNotifyPrefs';
import styles from './philInbox.module.css';

export interface PhilInboxPanelProps {
  isOpen: boolean;
  onClose: () => void;
  inbox: PhilInboxState;
  /** Follows a notice's in-app link and marks it read. No Open button without it. */
  onOpenNotice?: (notice: PhilNotice) => void;
  /** Optional injected preferences state for isolated tests. */
  prefsState?: PhilNotifyPrefsState;
  /** Injected so tests can pin the relative times. */
  now?: () => Date;
}

const FIXED_LAYOUT: CardLayoutStore = {
  load: () => Promise.resolve(null),
  save: () => Promise.resolve(),
};

const NO_CUSTOM_VIEWS = (): void => undefined;

/**
 * Phil's inbox: three WorkspaceCardPage action cards ("Unread notices",
 * "Needs your decision", and "Delivery and quiet hours") backed by live
 * `phil_notifications` and `phil_notify_prefs` state.
 *
 * Browser RLS holds UPDATE on `read_at` only for `phil_notifications`, so
 * dismissing a notice marks it read rather than deleting it.
 */
export function PhilInboxPanel(props: PhilInboxPanelProps) {
  if (!props.isOpen) return null;
  if (props.prefsState) {
    return <PhilInboxPanelBody {...props} resolvedPrefs={props.prefsState} />;
  }
  return <ConnectedPhilInboxPanelBody {...props} />;
}

function ConnectedPhilInboxPanelBody(props: PhilInboxPanelProps) {
  const livePrefs = usePhilNotifyPrefs(props.isOpen);
  return <PhilInboxPanelBody {...props} resolvedPrefs={livePrefs} />;
}

function PhilInboxPanelBody({
  isOpen,
  onClose,
  inbox,
  onOpenNotice,
  resolvedPrefs,
  now = () => new Date(),
}: PhilInboxPanelProps & { resolvedPrefs: PhilNotifyPrefsState }) {
  const titleId = useId();
  const [openCard, setOpenCard] = useState<string | null>(null);
  const workspace = useWorkspace();

  const role = typeof workspace.userRole === 'string' ? workspace.userRole : null;
  const viewer = useMemo<CardViewer>(() => ({ tier: getTeamRoleTier(role), role }), [role]);

  const contextValue = useMemo(
    () => ({ inbox, prefsState: resolvedPrefs, onOpenNotice, now }),
    [inbox, resolvedPrefs, onOpenNotice, now],
  );

  const handleClose = () => {
    setOpenCard(null);
    onClose();
  };

  const quietNote = resolvedPrefs.prefs
    ? `${quietWindowSummary(resolvedPrefs.prefs)}, cap ${resolvedPrefs.prefs.dailyCap}/day.`
    : 'Manage delivery quiet hours and daily cap.';

  return (
    <Modal isOpen={isOpen} onClose={handleClose} size="wide" aria-labelledby={titleId}>
      <div className={styles.plate} data-testid="phil-inbox">
        <div className={styles.header}>
          <div className={styles.titleRow}>
            <span aria-hidden="true" className={styles.accent} />
            <h2 id={titleId} className={styles.title}>
              Inbox
            </h2>
          </div>
          <div className={styles.headerActions}>
            {inbox.unread > 0 ? (
              <button
                type="button"
                className={styles.textButton}
                onClick={() => void inbox.markAllRead()}
              >
                Mark all read
              </button>
            ) : null}
            <button
              type="button"
              className={styles.iconButton}
              aria-label="Close inbox"
              onClick={handleClose}
            >
              <X size={18} aria-hidden="true" />
            </button>
          </div>
        </div>
        <div className={styles.body}>
          <InboxCardProvider value={contextValue}>
            <Suspense fallback={null}>
              <WorkspaceCardPage
                registry={inboxCardRegistry}
                defaults={INBOX_SEEDS}
                store={FIXED_LAYOUT}
                orgKey={inbox.scope || null}
                viewer={viewer}
                label="Inbox cards"
                openCard={openCard}
                onOpenCardChange={setOpenCard}
                expandedStencil={
                  typeof workspace.expandedStencilV8Enabled === 'boolean'
                    ? workspace.expandedStencilV8Enabled
                    : undefined
                }
                arranging={false}
                onBuildWithPhil={NO_CUSTOM_VIEWS}
                title="Inbox"
                subtitle="Background notices and delivery quiet hours."
                headerTools={
                  inbox.unread > 0 ? (
                    <button
                      type="button"
                      className={`${v8Faces.v8Btn} ${v8Faces.v8BtnPri}`}
                      onClick={() => void inbox.markAllRead()}
                    >
                      {`Mark all ${inbox.unread} read`}
                    </button>
                  ) : null
                }
                brief={
                  <span data-testid="inbox-brief">
                    <b>{`${inbox.unread} unread`}</b>
                    {` from Phil background runs. ${quietNote}`}
                  </span>
                }
              />
            </Suspense>
          </InboxCardProvider>
        </div>
      </div>
    </Modal>
  );
}
