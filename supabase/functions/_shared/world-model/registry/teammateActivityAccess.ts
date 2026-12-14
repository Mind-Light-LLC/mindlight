/**
 * Who `get_teammate_activity` is about, and what Phil says when it may not show
 * them (Phil thread 5, "what did Maria do this week"). Pure: no I/O, no clock.
 *
 * THE SEAT RULE IS NOT HERE. It lives in one place, inside the database
 * function `public.trail_list_for_actor` (migration 20261210154632, cell T4):
 * the caller, read from `auth.uid()` of the user's own token, may list their
 * own rows while holding a seat, and an organization admin may list anyone's.
 * Every other call raises 42501. This file only:
 *   - matches a spoken name to one active seat, or says which ones it could be
 *     ("which Maria?") instead of guessing;
 *   - turns the function's refusal into one plain sentence Phil can say.
 * A second copy of the rule here could drift from the real one and widen it, so
 * nothing in this file grants or denies access.
 *
 * Phil may use teammates' real names (decision #6, 2026-12-09). The teammate is
 * not told that someone asked (the open half of #6; default: not told).
 * No `any`. No em dashes.
 */

/** One active seat on the team, as the asker's own client can read it. */
export interface TeammateSeat {
  /** `nonprofit_team.id`, the seat. Safe to hand back for a re-ask. */
  teamMemberId: string;
  /** `profiles.id`, the person the audit log records. */
  profileId: string;
  name: string;
  role: string | null;
}

/** A candidate for "which Maria?": name and role, plus the seat id to ask again with. */
export interface TeammateCandidate {
  name: string;
  role: string | null;
  teamMemberId: string;
}

export type TeammateMatch =
  | { kind: 'match'; seat: TeammateSeat; isSelf: boolean }
  | { kind: 'ambiguous'; candidates: TeammateCandidate[] }
  | { kind: 'none' };

/** Most candidates named in one "which one?" question. More is a roster, not a question. */
export const MAX_TEAMMATE_CANDIDATES = 6;

/** Postgres `insufficient_privilege`, what `trail_list_for_actor` raises on refusal. */
export const TRAIL_REFUSED_CODE = '42501';

const SELF_WORDS = new Set(['me', 'myself', 'i', 'my', 'mine', 'self']);

const LEADERSHIP_ROLE_LABELS: Readonly<Record<string, string>> = {
  owner: 'Owner',
  founder: 'Founder',
  executive_director: 'Executive director',
  admin: 'Admin',
};

function text(value: unknown): string | null {
  return typeof value === 'string' && value.trim().length > 0 ? value.trim() : null;
}

/** A role label for a person: the job title when set, else the seat role in words. */
function roleLabel(jobTitle: string | null, role: string | null): string | null {
  if (jobTitle) return jobTitle;
  if (!role) return null;
  const known = LEADERSHIP_ROLE_LABELS[role];
  if (known) return known;
  const words = role.replace(/[_-]+/g, ' ').trim();
  return words.length > 0 ? words.charAt(0).toUpperCase() + words.slice(1) : null;
}

/**
 * Parse `nonprofit_team_view` rows into seats. A row with no person behind it
 * (an invitation not yet accepted) or no name cannot be asked about, so it is
 * dropped. Never throws.
 */
export function parseRosterRows(data: unknown): TeammateSeat[] {
  if (!Array.isArray(data)) return [];
  const seats: TeammateSeat[] = [];
  for (const raw of data) {
    if (!raw || typeof raw !== 'object') continue;
    const row = raw as Record<string, unknown>;
    const teamMemberId = text(row.id);
    const profileId = text(row.profile_id);
    const name = text(row.full_name);
    if (!teamMemberId || !profileId || !name) continue;
    seats.push({
      teamMemberId,
      profileId,
      name,
      role: roleLabel(text(row.job_title), text(row.role)),
    });
  }
  return seats;
}

/** Lower case, accents off, letters and digits only, split into words. */
function tokens(value: string): string[] {
  return value
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase()
    .split(/[^\p{L}\p{N}]+/u)
    .filter((part) => part.length > 0);
}

function candidateOf(seat: TeammateSeat): TeammateCandidate {
  return { name: seat.name, role: seat.role, teamMemberId: seat.teamMemberId };
}

function settle(seats: TeammateSeat[], callerId: string | null): TeammateMatch {
  if (seats.length === 1) {
    const seat = seats[0];
    return { kind: 'match', seat, isSelf: seat.profileId === callerId };
  }
  if (seats.length === 0) return { kind: 'none' };
  return {
    kind: 'ambiguous',
    candidates: seats.slice(0, MAX_TEAMMATE_CANDIDATES).map(candidateOf),
  };
}

/**
 * Match what the asker said ("Maria", "maria chen", "me", or a seat id from an
 * earlier "which one?") to one active seat. Never guesses between two people:
 * two matches come back as candidates. Pure.
 *
 * Order: a seat or profile id; "me"; an exact full name; then every spoken word
 * being the start of a word in the name ("Mar Ch" finds "Maria Chen").
 */
export function matchTeammate(
  roster: readonly TeammateSeat[],
  query: string,
  callerId: string | null,
): TeammateMatch {
  const said = query.trim();
  if (said.length === 0) return { kind: 'none' };

  const byId = roster.filter((seat) => seat.teamMemberId === said || seat.profileId === said);
  if (byId.length > 0) return settle(byId.slice(0, 1), callerId);

  const words = tokens(said);
  if (words.length === 0) return { kind: 'none' };

  if (words.every((word) => SELF_WORDS.has(word))) {
    if (!callerId) return { kind: 'none' };
    const own = roster.find((seat) => seat.profileId === callerId);
    // No seat of their own: still ask, and let the function refuse it plainly.
    const seat = own ?? { teamMemberId: '', profileId: callerId, name: 'You', role: null };
    return { kind: 'match', seat, isSelf: true };
  }

  const wanted = words.join(' ');
  const exact = roster.filter((seat) => tokens(seat.name).join(' ') === wanted);
  if (exact.length > 0) return settle(exact, callerId);

  const partial = roster.filter((seat) => {
    const nameWords = tokens(seat.name);
    return words.every((word) => nameWords.some((part) => part.startsWith(word)));
  });
  return settle(partial, callerId);
}

/** First name only, for the sentences below. */
export function firstName(name: string): string {
  const first = name.trim().split(/\s+/)[0];
  return first && first.length > 0 ? first : name;
}

/** "Which Maria?" with each candidate's name and role. */
export function whichTeammateQuestion(
  query: string,
  candidates: readonly TeammateCandidate[],
): string {
  const asked = firstName(query.trim()) || 'one';
  const named = candidates.map((c) => (c.role ? `${c.name} (${c.role})` : c.name));
  const list =
    named.length <= 2
      ? named.join(' or ')
      : `${named.slice(0, -1).join(', ')}, or ${named[named.length - 1]}`;
  return `Which ${asked}? ${list}.`;
}

/** Said when no active seat matches. Names nobody else. */
export function noTeammateMessage(query: string): string {
  return `I could not find anyone named ${query.trim()} on this team.`;
}

/** How a failed `trail_list_for_actor` call reads to Phil. */
export type TrailFailure = 'refused' | 'unavailable';

/**
 * Classify a `trail_list_for_actor` error. Only the function's own refusal code
 * is a refusal; anything else (network, timeout, bad input) is "could not
 * read", so a real admin is never told they are not one. Never throws.
 */
export function classifyTrailError(error: unknown): TrailFailure {
  if (!error || typeof error !== 'object') return 'unavailable';
  const code = (error as { code?: unknown }).code;
  return code === TRAIL_REFUSED_CODE ? 'refused' : 'unavailable';
}

/**
 * The plain sentence Phil says when the function refuses. It states the rule
 * (only the person or an organization admin) and does not hint at what the
 * log holds.
 */
export function teammateActivityRefusal(seat: Pick<TeammateSeat, 'name'>, isSelf: boolean): string {
  if (isSelf) {
    return 'I cannot show your activity here, because you do not hold a seat in this organization.';
  }
  const first = firstName(seat.name);
  return (
    `Only ${first} or an organization admin can see what ${first} has done. ` +
    'You are not an admin here, so I cannot show it.'
  );
}

/** Said when the log could not be read. Never echoes a database error. */
export const TEAMMATE_ACTIVITY_UNAVAILABLE =
  'I could not read the activity log just now. Please try again in a moment.';

/** Said when the turn has no signed-in user token to read with. */
export const TEAMMATE_ACTIVITY_NEEDS_SIGN_IN =
  'I can only read the activity log with your own sign-in, and this conversation does not carry it.';
