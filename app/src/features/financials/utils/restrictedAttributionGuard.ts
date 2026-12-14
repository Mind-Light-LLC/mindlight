/**
 * Restricted attribution guard (Wave 3).
 * When a grant is coded on an expense, program must match grant.program_id
 * or an explicit allocation allow-list. Override requires a reason + actor.
 */

export type RestrictedGuardInput = {
  grantId?: string | null;
  programId?: string | null;
  /** Single program on the grant application (1:1 lean model). */
  grantProgramId?: string | null;
  /** When program_grant_allocations exist for the grant. */
  allowedProgramIds?: readonly string[] | null;
  overrideReason?: string | null;
  overrideBy?: string | null;
};

export type RestrictedGuardResult =
  | { ok: true; linkageIncomplete: boolean }
  | { ok: false; code: 'PROGRAM_NOT_ALLOWED' | 'OVERRIDE_INCOMPLETE'; message: string };

export function assertRestrictedAttribution(input: RestrictedGuardInput): RestrictedGuardResult {
  const grantId = input.grantId ? String(input.grantId).trim() : '';
  const programId = input.programId ? String(input.programId).trim() : '';

  if (!grantId) {
    return { ok: true, linkageIncomplete: false };
  }

  if (!programId) {
    return { ok: true, linkageIncomplete: true };
  }

  const allowed = (input.allowedProgramIds ?? []).map((id) => String(id).trim()).filter(Boolean);
  const grantProgram = input.grantProgramId ? String(input.grantProgramId).trim() : '';

  let permitted = false;
  if (allowed.length > 0) {
    permitted = allowed.includes(programId);
  } else if (grantProgram) {
    permitted = grantProgram === programId;
  } else {
    // No allocation map yet: allow but mark incomplete (Wave 1 not required to save).
    return { ok: true, linkageIncomplete: true };
  }

  if (permitted) {
    return { ok: true, linkageIncomplete: false };
  }

  const reason = (input.overrideReason ?? '').trim();
  const actor = (input.overrideBy ?? '').trim();
  if (reason && actor) {
    return { ok: true, linkageIncomplete: false };
  }
  if (reason || actor) {
    return {
      ok: false,
      code: 'OVERRIDE_INCOMPLETE',
      message: 'Restricted override needs both a reason and who approved it.',
    };
  }

  return {
    ok: false,
    code: 'PROGRAM_NOT_ALLOWED',
    message:
      'This program is not linked to the grant. Choose an allocated program or record an override with reason.',
  };
}
