import { canSeeKind, RECORD_KINDS, type RecordAccess } from '../../../../../packages/access/mod.ts';

/** Unclassified historical prose can contain any currently gated record kind. */
export function canReadUnclassifiedContext(access: RecordAccess | null | undefined): boolean {
  if (
    !access ||
    (access.basis !== 'leadership' && access.basis !== 'capabilities') ||
    !Array.isArray(access.allowed) ||
    !Array.isArray(access.denied) ||
    access.denied.length > 0
  ) {
    return false;
  }
  return RECORD_KINDS.every((kind) => canSeeKind(access, kind));
}
