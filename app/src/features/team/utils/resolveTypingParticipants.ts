import { resolveProfileAvatarSrc } from '@lib/profileAvatar';
import { TEAM_CHAT_AGENTS } from '../constants/teamChatAgents';
import type { TeamChatTypist } from '../hooks/useTeamChatPresence';

type ProfileLike = { full_name?: string | null; avatar_url?: string | null; email?: string | null };

type RosterMemberLike = { profile_id?: string | null; profiles?: ProfileLike | null };

/** One face on the typing row: a teammate with a photo, or an agent with a mark. */
export type TypingParticipant = {
  /** Profile id for a person, `agent:<key>` for an agent. Stable React key. */
  id: string;
  name: string;
  /** Photo or initials URL. Null for an agent, which paints its own mark instead. */
  avatarSrc: string | null;
  /** Set for Phil and any future agent: the colour and letter of its mark. */
  agent: { color: string; initial: string } | null;
};

/**
 * The typing broadcast carries a profile id and a display name, never a photo:
 * sending an avatar over the presence channel would let any client assert a
 * face for any id. So identity arrives over the wire and the picture is looked
 * up locally, from the roster the viewer already loaded.
 *
 * Two sources, in order — the roster (`team`) knows everyone in the org, and
 * `userProfiles` covers whoever has posted in this channel, which is the case a
 * DM with a non-member falls into. Neither is guaranteed to hold the typist, so
 * the last resort is initials derived from the broadcast name. There is always
 * an avatar; a blank slot beside a name would read as a loading failure.
 *
 * Phil is appended after the humans rather than mixed in, so whoever started
 * typing first still reads first. He has no photo: `agent` carries his mark.
 */
export function resolveTypingParticipants({
  typists,
  philReplying = false,
  team,
  userProfiles,
}: {
  typists: TeamChatTypist[];
  philReplying?: boolean;
  team?: RosterMemberLike[] | null;
  userProfiles?: Record<string, ProfileLike | undefined> | null;
}): TypingParticipant[] {
  const people = typists.map(({ userId, name }) => {
    const profile =
      (team || []).find((m) => m.profile_id === userId)?.profiles ?? userProfiles?.[userId] ?? null;
    return {
      id: userId,
      name: profile?.full_name || name,
      avatarSrc: resolveProfileAvatarSrc({
        avatarUrl: profile?.avatar_url ?? null,
        fullName: profile?.full_name ?? name,
        email: profile?.email ?? null,
      }),
      agent: null,
    };
  });

  if (!philReplying) return people;

  const phil = TEAM_CHAT_AGENTS.phil;
  return [
    ...people,
    {
      id: phil.reactionActorId,
      name: phil.name,
      avatarSrc: null,
      agent: { color: phil.color, initial: phil.initial },
    },
  ];
}
