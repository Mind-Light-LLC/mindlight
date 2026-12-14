/**
 * @module features/team/hooks/useTeamChatSkillRunner
 *
 * Runs a slash-picked workspace skill from team chat and posts the outcome back
 * into the active channel as Phil agent messages. Invocation is fully delegated
 * to the skills runtime (`@features/skills` -> invokeSkill): reads route to
 * their workspace tab, writes draft a governed phil_work_items approval. This
 * hook only owns the chat surface: the "ran /skill" notice, the Phil channel
 * reply for Phil-bound skills, and the result messages.
 */
import { useCallback, useRef } from 'react';
import { useToast } from '@components/ui/Toast';
import { invokeSkill } from '@features/skills';
import type { SkillEntry } from '@features/skills';
import { TEAM_CHAT_AGENTS } from '../constants/teamChatAgents';
import { insertAgentChatMessage, insertSystemChatNotice } from './teamChatMessageOps';
import { postPhilChannelReply, type TeamChatPlainMessage } from './useTeamChatPhilReply';

export type UseTeamChatSkillRunnerArgs = {
  channelId: string | null;
  nonprofitId: string | undefined;
  userId: string | undefined;
  /** Display name of the current user, for the "ran /skill" channel notice. */
  actorName: string;
  messages: TeamChatPlainMessage[];
  userProfiles: Record<string, { full_name?: string | null }>;
};

export type UseTeamChatSkillRunnerResult = {
  /** Invoke a skill on behalf of the active channel; resolves when posted. */
  runSkill: (skill: SkillEntry) => Promise<void>;
};

export function useTeamChatSkillRunner(
  args: UseTeamChatSkillRunnerArgs,
): UseTeamChatSkillRunnerResult {
  const { channelId, nonprofitId, userId, actorName, messages, userProfiles } = args;
  const runningRef = useRef(false);
  const toast = useToast();

  const runSkill = useCallback(
    async (skill: SkillEntry) => {
      if (!channelId || !nonprofitId || !userId) {
        toast.info('Open a channel to run skills from chat.');
        return;
      }
      if (runningRef.current) return;
      runningRef.current = true;

      try {
        await insertSystemChatNotice(
          channelId,
          nonprofitId,
          userId,
          `${actorName} ran /${skill.name}`,
        );

        const result = await invokeSkill(
          skill,
          { nonprofitId, userId },
          // Defer Phil handoffs: the reply belongs in this channel, not the panel.
          { philHandoff: 'defer' },
        );

        if (result.kind === 'route') {
          await insertAgentChatMessage(
            channelId,
            nonprofitId,
            userId,
            TEAM_CHAT_AGENTS.phil.key,
            `Opened ${skill.label} in the workspace.`,
          );
        } else if (result.kind === 'phil') {
          await postPhilChannelReply({
            prompt: result.prompt,
            contextIntro: `A teammate ran the "${skill.label}" skill from the chat composer. Answer with the skill's result for this team.`,
            channelId,
            nonprofitId,
            userId,
            messages,
            userProfiles,
            clientDebugId: `team-chat-skill-${skill.name}`,
          });
        } else if (result.kind === 'work_item_draft') {
          await insertAgentChatMessage(
            channelId,
            nonprofitId,
            userId,
            TEAM_CHAT_AGENTS.phil.key,
            result.success
              ? `${result.message} Anyone with approval access can review it in my work items.`
              : `I could not draft that: ${result.message}`,
          );
        } else {
          toast.info(result.message);
        }
      } catch (err) {
        console.error('Skill run from chat failed:', err);
        await insertAgentChatMessage(
          channelId,
          nonprofitId,
          userId,
          TEAM_CHAT_AGENTS.phil.key,
          `Something went wrong running ${skill.label}. Try again from the skills palette (cmd+k).`,
        ).catch(() => undefined);
      } finally {
        runningRef.current = false;
      }
    },
    [channelId, nonprofitId, userId, actorName, messages, userProfiles, toast],
  );

  return { runSkill };
}
