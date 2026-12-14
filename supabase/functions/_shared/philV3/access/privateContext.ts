import type { RecordAccess } from '../../../../../packages/access/mod.ts';

export class PrivateContextAccessError extends Error {
  constructor(readonly reason: 'no_seat' | 'unresolved') {
    super(
      reason === 'no_seat'
        ? 'You do not currently have access to this workspace. Ask a workspace admin to restore your access.'
        : 'I could not verify your access to this workspace. Please try again.',
    );
    this.name = 'PrivateContextAccessError';
  }
}

export function requirePrivateContext(access: RecordAccess): void {
  if (access.basis === 'no_seat' || access.basis === 'unresolved') {
    throw new PrivateContextAccessError(access.basis);
  }
}

export function narrowPrivateRecordAccess(
  freshAccess: RecordAccess,
  narrowing?: RecordAccess,
): RecordAccess {
  requirePrivateContext(freshAccess);
  if (!narrowing) return freshAccess;
  requirePrivateContext(narrowing);
  return {
    ...freshAccess,
    basis:
      freshAccess.basis === 'capabilities' || narrowing.basis === 'capabilities'
        ? ('capabilities' as const)
        : freshAccess.basis,
    allowed: freshAccess.allowed.filter((kind) => narrowing.allowed.includes(kind)),
    denied: [...new Set([...freshAccess.denied, ...narrowing.denied])],
  };
}
