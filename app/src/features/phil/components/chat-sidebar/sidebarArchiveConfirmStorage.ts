/** When set, archive from the conversation hover card skips the inline confirm bar. */
export const PHIL_SIDEBAR_SKIP_ARCHIVE_CONFIRM_KEY = 'phil.sidebar.skipArchiveConfirm';

export function readSkipArchiveConfirmPref(): boolean {
  try {
    return typeof localStorage !== 'undefined'
      ? localStorage.getItem(PHIL_SIDEBAR_SKIP_ARCHIVE_CONFIRM_KEY) === '1'
      : false;
  } catch {
    return false;
  }
}

export function writeSkipArchiveConfirmPref(skip: boolean): void {
  try {
    if (typeof localStorage === 'undefined') return;
    if (skip) localStorage.setItem(PHIL_SIDEBAR_SKIP_ARCHIVE_CONFIRM_KEY, '1');
    else localStorage.removeItem(PHIL_SIDEBAR_SKIP_ARCHIVE_CONFIRM_KEY);
  } catch {
    /* ignore quota / private mode */
  }
}
