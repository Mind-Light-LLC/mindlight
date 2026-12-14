/**
 * The one size a creation sheet is.
 *
 * WHY THIS IS A SHARED CONSTANT AND NOT A NUMBER IN EACH SHEET. Every workspace
 * creates records through a sheet, and until this file there were two different
 * answers to how wide that sheet is: `min(880px, 100vw)` in `BlueprintSheet`
 * (Programs, Campaigns, Volunteers) and `min(1040px, 100vw)` in the Events
 * composer. Two numbers, two files, and nothing holding them together, so the
 * Programs sheet and the Events sheet were visibly different objects opened by
 * the same gesture.
 *
 * BOTH OF THOSE WERE ALSO THE SAME BUG. `min(<px>, 100vw)` reads like a cap and
 * is not one: the second arm is the entire window, so on any window at or under
 * the pixel arm the sheet took all of it. Measured before this change, on the
 * real components: the Events composer at 100.2% of a 1024px window, the
 * Blueprint sheet at 86.1%. A creation sheet is opened OVER a workspace, and the
 * workspace has to stay legible behind it, which only a viewport-relative arm
 * can promise.
 *
 * So the leading arm is `72vw` with a `1120px` ceiling (and `640px` floor on
 * smaller desktops), giving the two-pane composer + live preview card generous
 * breathing room while keeping the workspace rail legible behind the sheet.
 *
 * Sheets that EDIT one record rather than create one (the donor CRM row sheet,
 * the household editor) are deliberately not on this: they are narrower by
 * nature and sizing them here would make this constant mean two things.
 */
import type { CSSProperties } from 'react';

/** Viewport width at or below which a side sheet becomes a bottom sheet. */
export const CREATOR_SHEET_NARROW_QUERY = '(max-width: 639px)';

/** The desktop width expression. Exported for tests and for documentation. */
export const CREATOR_SHEET_WIDTH = 'clamp(640px, 72vw, 1120px)';

/**
 * The style a creation sheet passes to `GlassSheet`, for the current viewport
 * class. `narrow` comes from `CREATOR_SHEET_NARROW_QUERY`; on a phone the panel
 * is a full-width bottom sheet and the width expression does not apply.
 *
 * Returning the whole style rather than just the width is deliberate: the narrow
 * arm carries `maxHeight` too, and a sheet that took the width from here and
 * wrote its own `maxHeight` would be back to two answers again.
 */
export function creatorSheetStyle(narrow: boolean): CSSProperties {
  return narrow ? { width: '100%', maxHeight: '92vh' } : { width: CREATOR_SHEET_WIDTH };
}
