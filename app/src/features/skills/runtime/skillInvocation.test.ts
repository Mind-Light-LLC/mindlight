import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { SkillEntry } from '../types';

const dispatchDashboardTabNavigation = vi.fn();
const execute = vi.fn();

vi.mock('@features/phil', () => ({
  dispatchDashboardTabNavigation: (...args: unknown[]) => dispatchDashboardTabNavigation(...args),
}));

vi.mock('@api', () => ({
  assistantActions: {
    execute: (...args: unknown[]) => execute(...args),
  },
}));

// Import after mocks are registered.
import { invokeSkill } from './skillInvocation';

const skill = (over: Partial<SkillEntry>): SkillEntry => ({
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

describe('invokeSkill', () => {
  let dispatchSpy: ReturnType<typeof vi.spyOn>;

  beforeEach(() => {
    dispatchDashboardTabNavigation.mockReset();
    execute.mockReset();
    dispatchSpy = vi.spyOn(window, 'dispatchEvent').mockReturnValue(true);
  });

  afterEach(() => {
    dispatchSpy.mockRestore();
  });

  it('routes a read skill with a known domain to the matching tab', async () => {
    const result = await invokeSkill(skill({ access: 'read', domain: 'finance' }), {
      nonprofitId: 'np1',
      userId: 'u1',
    });
    expect(result).toEqual({ kind: 'route', modeKey: 'financials' });
    expect(dispatchDashboardTabNavigation).toHaveBeenCalledWith('financials', expect.any(String));
    expect(execute).not.toHaveBeenCalled();
  });

  it('hands a read skill with an unknown domain off to Phil', async () => {
    const result = await invokeSkill(skill({ access: 'read', domain: 'strategy' }), {
      nonprofitId: 'np1',
      userId: 'u1',
    });
    expect(result.kind).toBe('phil');
    const event = dispatchSpy.mock.calls[0][0] as CustomEvent;
    expect(event.type).toBe('open-phil');
    expect(execute).not.toHaveBeenCalled();
  });

  it('drafts a work item for a write skill that has an action name', async () => {
    execute.mockResolvedValue({ success: true, data: { id: 'wi1' }, message: 'Drafted.' });
    const result = await invokeSkill(
      skill({ access: 'write', actionName: 'event-create', risk: 'commits_on_approve' }),
      { nonprofitId: 'np1', userId: 'u1' },
    );

    expect(execute).toHaveBeenCalledTimes(1);
    const [actionName, payload, nonprofitId, auditContext] = execute.mock.calls[0];
    expect(actionName).toBe('event-create');
    expect(payload).toEqual({});
    expect(nonprofitId).toBe('np1');
    expect(auditContext).toEqual({ userId: 'u1' });
    // Critical governance invariant: no executeImmediately / skipApproval.
    expect(payload).not.toHaveProperty('executeImmediately');
    expect(payload).not.toHaveProperty('skipApproval');
    expect(result).toEqual({ kind: 'work_item_draft', success: true, message: 'Drafted.' });
  });

  it('routes a write skill without an action name to Phil for confirmation', async () => {
    const result = await invokeSkill(
      skill({ access: 'write', domain: 'discovery', actionName: null, risk: 'draft' }),
      { nonprofitId: 'np1', userId: 'u1' },
    );
    expect(result.kind).toBe('phil');
    expect(execute).not.toHaveBeenCalled();
    const event = dispatchSpy.mock.calls[0][0] as CustomEvent;
    expect(event.type).toBe('open-phil');
  });

  it('blocks write skills when there is no nonprofit context', async () => {
    const result = await invokeSkill(skill({ access: 'write', actionName: 'event-create' }), {
      nonprofitId: null,
      userId: 'u1',
    });
    expect(result.kind).toBe('unavailable');
    expect(execute).not.toHaveBeenCalled();
  });

  it('omits userId from audit context when there is no user', async () => {
    execute.mockResolvedValue({ success: true, data: null, message: 'ok' });
    await invokeSkill(skill({ access: 'write', actionName: 'event-create' }), {
      nonprofitId: 'np1',
      userId: null,
    });
    const [, , , auditContext] = execute.mock.calls[0];
    expect(auditContext).toEqual({});
  });

  it('defers the Phil handoff without dispatching open-phil when asked', async () => {
    const result = await invokeSkill(
      skill({ access: 'read', domain: 'strategy' }),
      { nonprofitId: 'np1', userId: 'u1' },
      { philHandoff: 'defer' },
    );
    expect(result.kind).toBe('phil');
    if (result.kind === 'phil') expect(result.prompt).toContain('List Open Grants');
    expect(dispatchSpy).not.toHaveBeenCalled();
    expect(dispatchDashboardTabNavigation).not.toHaveBeenCalled();
  });

  it('defers a Phil-confirmed write the same way, still without executing', async () => {
    const result = await invokeSkill(
      skill({ access: 'write', domain: 'discovery', actionName: null, risk: 'draft' }),
      { nonprofitId: 'np1', userId: 'u1' },
      { philHandoff: 'defer' },
    );
    expect(result.kind).toBe('phil');
    expect(dispatchSpy).not.toHaveBeenCalled();
    expect(execute).not.toHaveBeenCalled();
  });

  it('still drafts governed work items identically when deferring', async () => {
    execute.mockResolvedValue({ success: true, data: { id: 'wi1' }, message: 'Drafted.' });
    const result = await invokeSkill(
      skill({ access: 'write', actionName: 'event-create', risk: 'commits_on_approve' }),
      { nonprofitId: 'np1', userId: 'u1' },
      { philHandoff: 'defer' },
    );
    expect(execute).toHaveBeenCalledTimes(1);
    const [, payload] = execute.mock.calls[0];
    expect(payload).not.toHaveProperty('executeImmediately');
    expect(payload).not.toHaveProperty('skipApproval');
    expect(result).toEqual({ kind: 'work_item_draft', success: true, message: 'Drafted.' });
  });
});
