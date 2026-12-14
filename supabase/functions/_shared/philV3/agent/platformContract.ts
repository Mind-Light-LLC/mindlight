/**
 * Rules for the first Phil journey, a confirmed mandate, and separate
 * participant authority. Pure. The model does not get to mark work complete.
 *
 * No `any`. No em dashes.
 */

export const FIRST_JOURNEY = [
  'award',
  'program_work',
  'reviewed_evidence',
  'funder_report',
] as const;

export type JourneyStep = (typeof FIRST_JOURNEY)[number];

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function linkId(value: string | null | undefined): string | null {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  return UUID.test(trimmed) ? trimmed : null;
}

/** A proposal stays on the task and conversation the turn already has. */
export function proposalAttachment(input: {
  taskId?: string | null;
  conversationId?: string | null;
}): { taskId: string | null; conversationId: string | null } {
  return {
    taskId: linkId(input.taskId),
    conversationId: linkId(input.conversationId),
  };
}

export type Readback = { ok: true; receiptId: string } | { ok: false; reason: string } | null;

/**
 * Completed only when execution returned a receipt. A model sentence is ignored.
 */
export function completionFromExecution(input: {
  modelSaysComplete: boolean;
  readback: Readback;
}): 'completed_and_verified' | 'unconfirmed' {
  if (input.readback?.ok === true && input.readback.receiptId.trim().length > 0) {
    return 'completed_and_verified';
  }
  return 'unconfirmed';
}

export type Mandate = {
  confirmedByOwner: boolean;
  priorities: readonly string[];
};

/** A suggestion is not a mandate. An unchanged source does not wake Phil. */
export function mayWake(input: {
  mandate: Mandate | null;
  sourceChanged: boolean;
  deadlineDue: boolean;
}): boolean {
  if (!input.mandate?.confirmedByOwner) return false;
  if (input.mandate.priorities.length === 0) return false;
  return input.sourceChanged || input.deadlineDue;
}

export type PrincipalKind = 'nonprofit' | 'donor' | 'funder' | 'volunteer' | 'frontline' | 'admin';

const GRANTS: Readonly<Record<PrincipalKind, readonly string[]>> = {
  nonprofit: ['org_record'],
  donor: ['own_giving'],
  funder: ['shared_report'],
  volunteer: ['own_shift'],
  frontline: ['assigned_field_evidence'],
  admin: ['internal_validation'],
};

/** The active principal only. Holding another role does not add its grants. */
export function authorityFor(active: PrincipalKind): readonly string[] {
  return GRANTS[active];
}

/** Admin validation is internal. Customer acceptance needs a nonprofit participant. */
export function customerAcceptance(input: {
  adminValidated: boolean;
  nonprofitParticipated: boolean;
}): 'verified' | 'UNVERIFIED' {
  return input.nonprofitParticipated ? 'verified' : 'UNVERIFIED';
}
