/**
 * Phil `sourceContext.kind` sentinels for surfaces that bind ONE record to a turn.
 *
 * The program workspace sentinel lives in `programWorkspace.constants.ts` for
 * historical reasons; new ones land here so a reader can see the whole set.
 *
 * A sentinel is a POINTER, never a permission. Everything it names is re-resolved
 * server-side against the caller's verified org, so binding a record to a turn can
 * widen what Phil LOOKS at and can never widen what the caller may reach.
 */

/** A single money row (a Spending Inbox transaction) is bound to this turn. */
export const MONEY_ROW_SOURCE_KIND = 'money_row' as const;
