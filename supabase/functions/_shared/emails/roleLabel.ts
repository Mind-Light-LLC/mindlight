/** `program_director` -> `Program Director`. Empty or missing roles stay generic. */
export function humanInviteRoleLabel(role: unknown): string {
  if (typeof role !== 'string') return 'team member';
  const cleaned = role.trim().replace(/[_-]+/g, ' ').replace(/\s+/g, ' ');
  if (!cleaned) return 'team member';
  return cleaned.replace(/\b[a-z]/g, (letter) => letter.toUpperCase());
}
