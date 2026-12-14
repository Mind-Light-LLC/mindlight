/** Display config for AI agents that can appear in team chat. */
export const TEAM_CHAT_AGENTS = {
  phil: {
    key: 'phil',
    name: 'Phil',
    role: 'Chief of Staff AI',
    color: '#D4AF37',
    initial: 'P',
    reactionActorId: 'agent:phil',
    thinkingReaction: '👀',
  },
} as const;

export type TeamChatAgentKey = keyof typeof TEAM_CHAT_AGENTS;

export const QUICK_REACTION_EMOJIS = ['👍', '❤️', '😂', '👀', '🎉'] as const;
