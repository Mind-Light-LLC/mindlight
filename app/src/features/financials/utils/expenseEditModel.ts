/**
 * What may be edited on a spending row, and why.
 *
 * Two problems this fixes. Attribution could only be set from the needs-attention
 * inbox, and a row leaves that inbox the moment it has a program and a category,
 * so a MIS-coded expense was permanent. And nothing could be deleted at all, so
 * a duplicate or a fat-fingered manual entry stayed in the books forever.
 *
 * The rule it introduces is about who owns the fact:
 *
 *   ATTRIBUTION (program, category, fund, memo) is OUR dimension. QuickBooks
 *   does not know which of your programs a payment belongs to. Always editable,
 *   on any row, forever.
 *
 *   THE CORE FACTS (amount, date, vendor, description) belong to whoever
 *   recorded the money moving. On a connector-sourced row that is the bank or
 *   the accounting system, and the next sync overwrites whatever we typed. Worse
 *   than losing the edit, it makes our copy disagree with their books while
 *   looking authoritative. So those are read-only unless we are the book of
 *   record, which is only true for manual entries.
 */
import { isConnectorSource } from './operatingFinanceModel';

export interface EditableTxnLike {
  id?: string | null;
  source?: string | null;
  /** Set once a period is closed; a closed period is frozen. */
  locked?: boolean | null;
}

export type EditableField =
  | 'program_id'
  | 'category'
  | 'fund_type'
  | 'memo'
  | 'amount'
  | 'transaction_date'
  | 'vendor_name'
  | 'description';

/** Ours to assign, regardless of where the money event came from. */
export const ATTRIBUTION_FIELDS: readonly EditableField[] = [
  'program_id',
  'category',
  'fund_type',
  'memo',
];

/** The source system's record of what happened. */
export const SOURCE_OF_TRUTH_FIELDS: readonly EditableField[] = [
  'amount',
  'transaction_date',
  'vendor_name',
  'description',
];

export interface EditPermission {
  editable: EditableField[];
  readOnly: EditableField[];
  canDelete: boolean;
  /** Shown next to the read-only fields. Null when everything is editable. */
  readOnlyReason: string | null;
  deleteReason: string | null;
}

/** True when we are the book of record for this row. */
export function isManualEntry(source: string | null | undefined): boolean {
  const s = (source ?? 'manual').trim().toLowerCase();
  if (!s) return true;
  return !isConnectorSource(s) && s !== 'seed';
}

export function editPermissionFor(txn: EditableTxnLike): EditPermission {
  // A closed period is frozen at the database level too. Saying so here keeps
  // the UI from offering an edit the trigger is going to reject.
  if (txn.locked) {
    return {
      editable: [],
      readOnly: [...ATTRIBUTION_FIELDS, ...SOURCE_OF_TRUTH_FIELDS],
      canDelete: false,
      readOnlyReason:
        'This expense sits in a closed accounting period. Reopen the period to change anything in it.',
      deleteReason:
        'Nothing can be removed from a closed period. Reopen it first if this really needs to change.',
    };
  }

  if (isManualEntry(txn.source)) {
    return {
      editable: [...ATTRIBUTION_FIELDS, ...SOURCE_OF_TRUTH_FIELDS],
      readOnly: [],
      canDelete: true,
      readOnlyReason: null,
      deleteReason: null,
    };
  }

  const label = (txn.source ?? 'your accounting system').replace(/_/g, ' ');
  return {
    editable: [...ATTRIBUTION_FIELDS],
    readOnly: [...SOURCE_OF_TRUTH_FIELDS],
    canDelete: false,
    readOnlyReason:
      `The amount, date, vendor and description came from ${label} and are kept in step with it. ` +
      'Editing them here would be overwritten on the next sync and would put your two records out ' +
      'of agreement. Change them at the source.',
    deleteReason:
      `This came from ${label}, so removing it here would only bring it back on the next sync. ` +
      'Delete it at the source.',
  };
}

export function canEditField(txn: EditableTxnLike, field: EditableField): boolean {
  return editPermissionFor(txn).editable.includes(field);
}

/**
 * Strip an update down to the fields this row actually permits.
 *
 * Belt and braces: the UI already hides what it must not offer, but a patch
 * assembled anywhere else should not be able to write a source-owned field onto
 * a synced row just because it was in the object.
 */
export function sanitizeExpensePatch(
  txn: EditableTxnLike,
  patch: Record<string, unknown>,
): { allowed: Record<string, unknown>; rejected: EditableField[] } {
  const permission = editPermissionFor(txn);
  const allowed: Record<string, unknown> = {};
  const rejected: EditableField[] = [];

  for (const [key, value] of Object.entries(patch)) {
    const field = key as EditableField;
    if (permission.editable.includes(field)) {
      allowed[key] = value;
    } else if (permission.readOnly.includes(field)) {
      rejected.push(field);
    } else {
      // Not a field this model governs (updated_at and friends). Pass it through.
      allowed[key] = value;
    }
  }

  return { allowed, rejected };
}
