/**
 * First-session handshake for the Org Record. localStorage, per nonprofit, so
 * it never leaks across workspaces. Failure mode is "treat as unseen": an
 * empty Trail still opens the record via shouldOpenOrgRecord.
 */

const seenKey = (nonprofitId: string): string => `mlf_org_record_seen_${nonprofitId}`;

export function hasSeenOrgRecord(nonprofitId: string): boolean {
  try {
    return window.localStorage.getItem(seenKey(nonprofitId)) === '1';
  } catch {
    return false;
  }
}

export function markOrgRecordSeen(nonprofitId: string): void {
  try {
    window.localStorage.setItem(seenKey(nonprofitId), '1');
  } catch {
    // Private mode: the next visit may show the record again. Harmless.
  }
}
