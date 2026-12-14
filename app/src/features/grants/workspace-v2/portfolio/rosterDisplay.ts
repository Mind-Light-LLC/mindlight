import type { RosterRow } from '../hooks/usePortfolioData';

/**
 * Roster name and initials, shared by every surface that shows who owns a grant.
 *
 * Extracted from ApplicationCard when the Timeline board became the second
 * consumer: both need the same joined-profile fallback chain, and two copies of
 * it would drift the moment one of them learned about a new profile field.
 *
 * Pure. The fallback order matters: the public profile join wins over the
 * denormalized `full_name` on the team row, because a member who updates their
 * display name should see it everywhere immediately.
 */

/** Shown when a grant has no assignee at all. */
export const UNASSIGNED_NAME = 'Unassigned';

/** Shown when a member row exists but carries no usable name. */
export const ANONYMOUS_MEMBER_NAME = 'Teammate';

export function rosterDisplayName(member: RosterRow | undefined | null): string {
  if (!member) return UNASSIGNED_NAME;
  const joined = member.profiles;
  const name =
    (typeof joined?.display_name === 'string' && joined.display_name) ||
    (typeof joined?.full_name === 'string' && joined.full_name) ||
    (typeof member.full_name === 'string' && member.full_name) ||
    '';
  return name.trim() || ANONYMOUS_MEMBER_NAME;
}

/** First and last initial, or the first two letters of a single-word name. */
export function initials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return '?';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

/**
 * "executive_director" reads as "Executive director". A role slug is a fact
 * about the database; on screen it is a fact about a person, and nobody
 * introduces their director with an underscore.
 */
export function humanizeRole(raw: string): string {
  const trimmed = raw.trim();
  // Only a slug is rewritten. A role someone typed ("Development Manager")
  // keeps its own casing; it just gets its first letter, if it lacked one.
  const words = /[_-]/.test(trimmed)
    ? trimmed.replace(/[_-]+/g, ' ').replace(/\s+/g, ' ').trim().toLowerCase()
    : trimmed;
  if (words.length === 0) return '';
  return words.charAt(0).toUpperCase() + words.slice(1);
}

/** The member's role on the team row in plain words, or null when absent. */
export function rosterRole(member: RosterRow | undefined | null): string | null {
  const role = typeof member?.role === 'string' ? humanizeRole(member.role) : '';
  return role.length > 0 ? role : null;
}

/*
 * There is deliberately no `rosterByProfileId` helper. One existed, and every
 * caller that used it to resolve an application's owner was silently wrong,
 * because `assignee_id` keys on the team row, not the profile. Removing it keeps
 * the mistake from being one autocomplete away.
 */

/**
 * Index a roster by TEAM ROW id, which is what an application's owner column
 * actually points at.
 *
 * `nonprofit_grant_applications.assignee_id` is a foreign key to
 * `nonprofit_team(id)`, not to a profile. Verified against the live schema on
 * 2026-07-30. Resolving an assignee through the profile-id index therefore always
 * misses, which is why every application rendered as "Unassigned" regardless of
 * its real owner. Use THIS index for anything that resolves `assignee_id`.
 */
export function rosterByTeamId(roster: readonly RosterRow[]): Map<string, RosterRow> {
  const map = new Map<string, RosterRow>();
  for (const member of roster) {
    if (member.id) map.set(member.id, member);
  }
  return map;
}
