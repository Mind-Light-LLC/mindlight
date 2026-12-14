export interface ShouldOpenOrgRecordInput {
  /** Trail graph has no programs, grants, or money-in. */
  trailEmpty: boolean;
  /** Concierge just handed this workspace off (onboarded marker). */
  freshlyOnboarded: boolean;
  /** This device already painted the Org Record once for this workspace. */
  hasSeenRecord: boolean;
  /**
   * The first-run walkthrough is still owed on this device.
   *
   * Added 2026-08-24 (founder direction): a brand-new organization must arrive
   * at its workspace home and be welcomed there, not at the day-one record.
   * Both surfaces answer "what is here on day one", and the walkthrough answers
   * it by showing the real workspace, so while it is pending it wins. Once the
   * tour is finished or skipped this goes false and the rules below resume, so
   * the record still opens for an empty org on every later visit.
   */
  walkthroughPending?: boolean;
}

/**
 * First session and first-return of an empty org open on the record.
 * An inhabited org that has already seen the record keeps the Today briefing.
 */
export function shouldOpenOrgRecord(input: ShouldOpenOrgRecordInput): boolean {
  if (input.walkthroughPending) return false;
  if (input.trailEmpty) return true;
  if (input.freshlyOnboarded && !input.hasSeenRecord) return true;
  return false;
}
