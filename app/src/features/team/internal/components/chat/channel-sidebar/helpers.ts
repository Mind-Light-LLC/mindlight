/**
 * Get the DM display name for a channel.
 * Finds the "other" person in the DM from the team list.
 */
export const getDmDisplayName = (channel, team, userId) => {
  if (!channel?.dm_members || !team) return 'Direct Message';
  const otherMemberId = channel.dm_members.find((id) => id !== userId);
  if (!otherMemberId) return 'Direct Message';
  const member = team.find((m) => m.profile_id === otherMemberId);
  return member?.profiles?.full_name || 'Team Member';
};
