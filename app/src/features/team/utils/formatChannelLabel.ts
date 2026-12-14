/** Human-readable label for team chat channels (no Slack-style # prefix). */
export function formatChannelLabel(channelName: string | undefined | null, isDm = false): string {
  if (isDm) return channelName || 'Direct Message';
  if (!channelName || channelName === 'general') return 'Team Chat';
  return channelName
    .split('-')
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(' ');
}
