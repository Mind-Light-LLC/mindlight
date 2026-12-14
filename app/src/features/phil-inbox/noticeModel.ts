import type { PhilNotice } from '@api';

/**
 * Pure rules for Phil's inbox. Nothing here
 * reads the network or the clock on its own: `now` is passed in, so every
 * sentence the inbox shows is testable without rendering.
 */

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

export function unreadCount(notices: readonly PhilNotice[]): number {
  return notices.filter((notice) => notice.readAt === null).length;
}

/** "just now", "5 min ago", "3 h ago", "yesterday", then a short date. */
export function relativeTime(iso: string, now: Date): string {
  const at = new Date(iso);
  const elapsed = now.getTime() - at.getTime();
  if (Number.isNaN(elapsed)) return '';
  if (elapsed < MINUTE) return 'just now';
  if (elapsed < HOUR) return `${Math.floor(elapsed / MINUTE)} min ago`;
  if (elapsed < DAY) return `${Math.floor(elapsed / HOUR)} h ago`;
  if (elapsed < 2 * DAY) return 'yesterday';
  return at.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
}

/**
 * Which other channels carried this notice, said plainly. Only a `sent`
 * outcome counts: a skipped or failed send did not reach the person, so the
 * inbox does not claim it did.
 */
export function deliveryLine(notice: PhilNotice): string | null {
  const channels: string[] = [];
  if (notice.sms?.status === 'sent') channels.push('text');
  if (notice.email?.status === 'sent') channels.push('email');
  if (channels.length === 0) return null;
  return `Also sent by ${channels.join(' and ')}`;
}

/**
 * The in-app path a notice points at, or null when it has none or the path is
 * not one this app can follow. The database CHECK already refuses another
 * origin; this repeats it so a protocol-relative `//host` can never leave.
 */
export function noticeLinkPath(notice: PhilNotice): string | null {
  const path = notice.linkPath?.trim() ?? '';
  if (!path.startsWith('/') || path.startsWith('//') || path.includes('\\')) return null;
  return path;
}

/** "Open task" when the link names a task, "Open" for any other page. */
export function openLabel(notice: PhilNotice): string {
  const path = noticeLinkPath(notice) ?? '';
  return /[?&]task=/.test(path) ? 'Open task' : 'Open';
}

const ALERT_HEADLINE: Record<PhilNotice['sourceKind'], string> = {
  task_run: 'Phil finished a task',
  work_item: 'Phil needs you',
  system: 'From Phil',
};

/** The small label above an in-app alert's title. */
export function alertHeadline(notice: PhilNotice): string {
  return ALERT_HEADLINE[notice.sourceKind];
}

/**
 * The newest unread notice that arrived since the last read, or null. `seen`
 * holds every id already shown or present when the inbox first loaded, so a
 * notice that was waiting before this session never pops up as new.
 */
export function newestArrival(
  notices: readonly PhilNotice[],
  seen: ReadonlySet<string>,
): PhilNotice | null {
  let newest: PhilNotice | null = null;
  for (const notice of notices) {
    if (seen.has(notice.id) || notice.readAt !== null) continue;
    if (!newest || notice.createdAt > newest.createdAt) newest = notice;
  }
  return newest;
}
