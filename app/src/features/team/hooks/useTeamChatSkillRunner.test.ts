import { beforeEach, describe, expect, it, vi } from 'vitest';
import { renderHook } from '@testing-library/react';
import type { SkillEntry } from '@features/skills';

const invokeSkill = vi.fn();
const insertAgentChatMessage = vi.fn();
const insertSystemChatNotice = vi.fn();
const postPhilChannelReply = vi.fn();
// The receipt door (DR-007), mocked at the module boundary so the assertion is
// about which receipt the hook asks for, not how Toast.tsx paints it.
const toast = { info: vi.fn(), success: vi.fn(), error: vi.fn() };

vi.mock('@components/ui/Toast', () => ({ useToast: () => toast }));

vi.mock('@features/skills', () => ({
  invokeSkill: (...args: unknown[]) => invokeSkill(...args),
}));

vi.mock('./teamChatMessageOps', () => ({
  insertAgentChatMessage: (...args: unknown[]) => insertAgentChatMessage(...args),
  insertSystemChatNotice: (...args: unknown[]) => insertSystemChatNotice(...args),
}));

vi.mock('./useTeamChatPhilReply', () => ({
  postPhilChannelReply: (...args: unknown[]) => postPhilChannelReply(...args),
}));

// Import after mocks are registered.
import { useTeamChatSkillRunner } from './useTeamChatSkillRunner';

const skill = (over: Partial<SkillEntry> = {}): SkillEntry => ({
  name: 'list_open_grants',
  label: 'List Open Grants',
  description: 'Show grants.',
  details: 'Show grants for this organization.',
  domain: 'grants',
  access: 'read',
  risk: 'read_only',
  inputs: [],
  actionName: null,
  searchText: 'list open grants',
  ...over,
});

const baseArgs = {
  channelId: 'ch1',
  nonprofitId: 'np1',
  userId: 'u1',
  actorName: 'Dana',
  messages: [{ id: 'm1', user_id: 'u1', content: 'hi' }],
  userProfiles: { u1: { full_name: 'Dana' } },
};

describe('useTeamChatSkillRunner', () => {
  beforeEach(() => {
    invokeSkill.mockReset();
    insertAgentChatMessage.mockReset().mockResolvedValue({ error: null });
    insertSystemChatNotice.mockReset().mockResolvedValue({ error: null });
    postPhilChannelReply.mockReset().mockResolvedValue(undefined);
    toast.info.mockReset();
  });

  it('posts a run notice and delegates invocation with a deferred Phil handoff', async () => {
    invokeSkill.mockResolvedValue({ kind: 'route', modeKey: 'grants' });
    const { result } = renderHook(() => useTeamChatSkillRunner(baseArgs));
    await result.current.runSkill(skill());

    expect(insertSystemChatNotice).toHaveBeenCalledWith(
      'ch1',
      'np1',
      'u1',
      'Dana ran /list_open_grants',
    );
    expect(invokeSkill).toHaveBeenCalledWith(
      expect.objectContaining({ name: 'list_open_grants' }),
      { nonprofitId: 'np1', userId: 'u1' },
      { philHandoff: 'defer' },
    );
  });

  it('posts a Phil message for a routed read skill', async () => {
    invokeSkill.mockResolvedValue({ kind: 'route', modeKey: 'grants' });
    const { result } = renderHook(() => useTeamChatSkillRunner(baseArgs));
    await result.current.runSkill(skill());

    expect(insertAgentChatMessage).toHaveBeenCalledWith(
      'ch1',
      'np1',
      'u1',
      'phil',
      'Opened List Open Grants in the workspace.',
    );
    expect(postPhilChannelReply).not.toHaveBeenCalled();
  });

  it('runs deferred Phil handoffs through the channel reply path', async () => {
    invokeSkill.mockResolvedValue({ kind: 'phil', prompt: 'Run the skill.' });
    const { result } = renderHook(() => useTeamChatSkillRunner(baseArgs));
    await result.current.runSkill(skill({ domain: 'strategy' }));

    expect(postPhilChannelReply).toHaveBeenCalledTimes(1);
    const args = postPhilChannelReply.mock.calls[0][0] as Record<string, unknown>;
    expect(args.prompt).toBe('Run the skill.');
    expect(args.channelId).toBe('ch1');
    expect(args.clientDebugId).toBe('team-chat-skill-list_open_grants');
    expect(insertAgentChatMessage).not.toHaveBeenCalled();
  });

  it('posts the governed draft outcome as a Phil message', async () => {
    invokeSkill.mockResolvedValue({
      kind: 'work_item_draft',
      success: true,
      message: 'Drafted for approval.',
    });
    const { result } = renderHook(() => useTeamChatSkillRunner(baseArgs));
    await result.current.runSkill(skill({ access: 'write', actionName: 'event-create' }));

    expect(insertAgentChatMessage).toHaveBeenCalledWith(
      'ch1',
      'np1',
      'u1',
      'phil',
      'Drafted for approval. Anyone with approval access can review it in my work items.',
    );
  });

  it('posts a failure message when the draft did not go through', async () => {
    invokeSkill.mockResolvedValue({ kind: 'work_item_draft', success: false, message: 'Nope.' });
    const { result } = renderHook(() => useTeamChatSkillRunner(baseArgs));
    await result.current.runSkill(skill({ access: 'write', actionName: 'event-create' }));

    expect(insertAgentChatMessage).toHaveBeenCalledWith(
      'ch1',
      'np1',
      'u1',
      'phil',
      'I could not draft that: Nope.',
    );
  });

  it('does nothing but leave an info receipt without channel context', async () => {
    const { result } = renderHook(() => useTeamChatSkillRunner({ ...baseArgs, channelId: null }));
    await result.current.runSkill(skill());

    expect(invokeSkill).not.toHaveBeenCalled();
    expect(insertSystemChatNotice).not.toHaveBeenCalled();
    expect(toast.info).toHaveBeenCalledWith('Open a channel to run skills from chat.');
  });

  it('posts a Phil error message when the invocation throws', async () => {
    invokeSkill.mockRejectedValue(new Error('boom'));
    const consoleSpy = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const { result } = renderHook(() => useTeamChatSkillRunner(baseArgs));
    await result.current.runSkill(skill());

    expect(insertAgentChatMessage).toHaveBeenCalledWith(
      'ch1',
      'np1',
      'u1',
      'phil',
      expect.stringContaining('Something went wrong running List Open Grants'),
    );
    consoleSpy.mockRestore();
  });
});
