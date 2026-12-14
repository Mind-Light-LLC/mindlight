/**
 * Operator attribution and leadership helpers for the Phil page (`phil:overview`).
 * Pure functions with no React and no network.
 */

interface Seat {
  profile_id?: unknown;
  status?: unknown;
  role?: unknown;
  operator_role?: unknown;
  full_name?: unknown;
  invite_email?: unknown;
}

const UUID_PREFIX_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const LEADERSHIP_ROLES = new Set(['owner', 'founder', 'admin', 'executive_director']);

/** The job's `phil_jobs.id` when a working row comes from `phil_jobs`, else null. */
export function cancellableJobIdOf(row: { id: string }): string | null {
  if (!row.id.startsWith('job:')) return null;
  const jobId = row.id.slice(4).trim();
  return jobId.length > 0 ? jobId : null;
}

/** Resolve `phil_turns.user_id` to a teammate name when on the roster, or a clean identifier. */
export function turnActorLabel(
  userId: string | null | undefined,
  team?: unknown,
  viewerId?: string | null,
): string {
  const id = typeof userId === 'string' ? userId.trim() : '';
  if (!id) return 'Not recorded';
  if (Array.isArray(team)) {
    const match = (team as Array<Seat | null>).find((seat) => seat?.profile_id === id);
    const fullName = typeof match?.full_name === 'string' ? match.full_name.trim() : '';
    if (fullName) return fullName;
    const email = typeof match?.invite_email === 'string' ? match.invite_email.trim() : '';
    if (email) return email;
  }
  if (viewerId && id === viewerId) return 'You';
  return UUID_PREFIX_RE.test(id) ? `User ${id.slice(0, 8)}` : id;
}

/**
 * Courtesy mirror of `phil-ops` leadership check (`owner | admin | executive_director`)
 * so non-leadership seats see a read-only posture badge instead of edit buttons that 403.
 */
export function canControlPhil(
  team: unknown,
  userId: string | null,
  isAdminOrFounder: boolean,
): boolean {
  if (userId && Array.isArray(team)) {
    const activeSeat = (team as Array<Seat | null>).find(
      (seat) => seat && seat.profile_id === userId && seat.status === 'active',
    );
    if (activeSeat) {
      const op =
        typeof activeSeat.operator_role === 'string'
          ? activeSeat.operator_role.trim().toLowerCase()
          : '';
      if (op !== '') return op === 'owner' || op === 'admin';
      const role = typeof activeSeat.role === 'string' ? activeSeat.role.trim().toLowerCase() : '';
      if (role !== '') return LEADERSHIP_ROLES.has(role);
    }
  }
  return Boolean(isAdminOrFounder);
}
