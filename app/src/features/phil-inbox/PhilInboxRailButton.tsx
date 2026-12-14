import { useCallback, useState } from 'react';
import { useInRouterContext, useNavigate } from 'react-router';
import { Inbox } from 'lucide-react';
import type { PhilNotice } from '@api';
import { AnimatedBadge } from '@components/ui/AnimatedBadge';
import { noticeLinkPath } from './noticeModel';
import { PhilInboxPanel } from './PhilInboxPanel';
import { PhilNoticeAlertCard } from './PhilNoticeAlertCard';
import { usePhilInbox } from './usePhilInbox';
import { usePhilNoticeAlert } from './usePhilNoticeAlert';

export interface PhilInboxRailButtonProps {
  /** The rail's own item class, so the button sits like its neighbours. */
  className?: string;
  badgeClassName?: string;
  labelClassName?: string;
  label?: string;
  /** The neighbours' icon size; the footer rows use 14. */
  iconSize?: number;
}

type FollowPath = (path: string) => void;

/**
 * The inbox's door on the workspace rail, with the unread count as its badge,
 * and the in-app alert card for a notice that arrives while the person is here.
 *
 * The door appears once this person has at least one notice in this workspace.
 * A door to an empty room on every tab, for everyone, before any background
 * work has run, would add chrome that says nothing; the first notice is what
 * makes it worth a place. A failed read hides it too, rather than showing a
 * zero that might be false.
 *
 * The rail also renders outside a router (the landing page's embedded
 * workspace), so the routed door follows links with `navigate` and the other
 * with a plain page load.
 */
export function PhilInboxRailButton(props: PhilInboxRailButtonProps) {
  return useInRouterContext() ? <RoutedDoor {...props} /> : <InboxDoor {...props} follow={load} />;
}

function load(path: string) {
  window.location.assign(path);
}

function RoutedDoor(props: PhilInboxRailButtonProps) {
  const navigate = useNavigate();
  return <InboxDoor {...props} follow={navigate} />;
}

function InboxDoor({
  className,
  badgeClassName,
  labelClassName,
  label = 'Inbox',
  iconSize = 20,
  follow,
}: PhilInboxRailButtonProps & { follow: FollowPath }) {
  const inbox = usePhilInbox();
  const notice = usePhilNoticeAlert(inbox);
  const [open, setOpen] = useState(false);
  const { setRead } = inbox;
  const { dismiss } = notice;

  // Open marks the notice read (it has been seen) and follows its in-app link.
  const openNotice = useCallback(
    (target: PhilNotice) => {
      const path = noticeLinkPath(target);
      if (!path) return;
      if (target.readAt === null) void setRead(target.id, true);
      dismiss();
      setOpen(false);
      follow(path);
    },
    [setRead, dismiss, follow],
  );

  const alertCard = notice.alert ? (
    <PhilNoticeAlertCard notice={notice.alert} onOpen={openNotice} onLater={dismiss} />
  ) : null;

  if (!open && (inbox.error || inbox.notices.length === 0)) return alertCard;

  const title = inbox.unread > 0 ? `${label} (${inbox.unread} unread)` : label;

  return (
    <>
      <button
        type="button"
        className={className}
        title={title}
        aria-label={title}
        aria-haspopup="dialog"
        data-testid="scene-rail-inbox"
        onClick={() => (dismiss(), setOpen(true))}
      >
        <Inbox size={iconSize} aria-hidden="true" />
        <span className={labelClassName}>{label}</span>
        {inbox.unread > 0 ? (
          <AnimatedBadge count={inbox.unread} className={badgeClassName} />
        ) : null}
      </button>
      <PhilInboxPanel
        isOpen={open}
        onClose={() => setOpen(false)}
        inbox={inbox}
        onOpenNotice={openNotice}
      />
      {alertCard}
    </>
  );
}
