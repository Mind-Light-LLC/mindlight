/**
 * A file picked on the Phil bar, held in memory until the sheet's PhilView
 * takes it. The text handoff (`philHandoff.ts`) rides sessionStorage, which
 * cannot carry a File, so the file waits here beside it.
 *
 * Only the next PhilView mount reads it: with a prompt it rides that first send
 * as the attachment (the governed send path, `handleSend`'s
 * `attachmentOverride`); with no prompt it is staged in the composer and
 * nothing is sent. A file nobody takes within a minute is dropped, so a sheet
 * that never mounted cannot attach an old file to a later, unrelated turn.
 */

const PHIL_FILE_HANDOFF_TTL_MS = 60_000;

let staged: { file: File; at: number } | null = null;

export function stagePhilFileHandoff(file: File, now: number = Date.now()): void {
  staged = { file, at: now };
}

/** True while a fresh file waits; does not take it. */
export function hasPhilFileHandoff(now: number = Date.now()): boolean {
  if (!staged) return false;
  if (now - staged.at > PHIL_FILE_HANDOFF_TTL_MS) {
    staged = null;
    return false;
  }
  return true;
}

/** Take the waiting file (once); null when none, or when it went stale. */
export function takePhilFileHandoff(now: number = Date.now()): File | null {
  if (!hasPhilFileHandoff(now) || !staged) return null;
  const { file } = staged;
  staged = null;
  return file;
}

export function clearPhilFileHandoff(): void {
  staged = null;
}
