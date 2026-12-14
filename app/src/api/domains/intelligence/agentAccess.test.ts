import { beforeEach, describe, expect, it, vi } from 'vitest';
import { intelligenceApiAgentAccessMethods } from './agentAccess';

const invokePhilAction = vi.hoisted(() => vi.fn());

vi.mock('./philInvoke', () => ({ invokePhilAction }));

describe('outside agents switch API', () => {
  beforeEach(() => {
    invokePhilAction.mockReset();
  });

  it('reads the switch for one organization through phil-ops', async () => {
    invokePhilAction.mockResolvedValue({
      data: { enabled: false, updatedAt: null, updatedBy: null },
      error: null,
    });
    const result = await intelligenceApiAgentAccessMethods().getAgentAccess('org-1');
    expect(invokePhilAction).toHaveBeenCalledWith('agent-access-get', { nonprofitId: 'org-1' });
    expect(result).toEqual({
      data: { enabled: false, updatedAt: null, updatedBy: null },
      error: null,
    });
  });

  it('sends exactly the organization and the boolean when turning agents on', async () => {
    invokePhilAction.mockResolvedValue({
      data: { enabled: true, updatedAt: '2026-10-06T00:00:00Z', updatedBy: 'admin-1' },
      error: null,
    });
    const result = await intelligenceApiAgentAccessMethods().setAgentAccess({
      nonprofitId: 'org-1',
      enabled: true,
    });
    expect(invokePhilAction).toHaveBeenCalledWith('agent-access-set', {
      nonprofitId: 'org-1',
      enabled: true,
    });
    expect(result.data?.enabled).toBe(true);
    expect(result.error).toBeNull();
  });

  it('passes a refusal through and never reads an incomplete answer as off', async () => {
    const refusal = new Error('Your role does not allow this Phil operator action.');
    invokePhilAction.mockResolvedValueOnce({ data: null, error: refusal });
    const refused = await intelligenceApiAgentAccessMethods().setAgentAccess({
      nonprofitId: 'org-1',
      enabled: true,
    });
    expect(refused).toEqual({ data: null, error: refusal });

    invokePhilAction.mockResolvedValueOnce({ data: { enabled: 'yes' }, error: null });
    const garbled = await intelligenceApiAgentAccessMethods().getAgentAccess('org-1');
    expect(garbled.data).toBeNull();
    expect(garbled.error?.message).toMatch(/incomplete/);
  });
});

describe('Phil guardrails and job cancel API', () => {
  beforeEach(() => {
    invokePhilAction.mockReset();
  });

  it('reads and updates Phil guardrails through phil-ops without faking malformed responses', async () => {
    invokePhilAction.mockResolvedValueOnce({
      data: {
        paused: false,
        pauseReason: null,
        pausedBy: null,
        pausedAt: null,
        autoEnabled: false,
        autoMaxAmountCents: 0,
        allowExternalSendAuto: false,
        updatedAt: null,
      },
      error: null,
    });
    const initial = await intelligenceApiAgentAccessMethods().getPhilGuardrails('org-1');
    expect(invokePhilAction).toHaveBeenCalledWith('guardrails-get', { nonprofitId: 'org-1' });
    expect(initial.data).toMatchObject({
      paused: false,
      autoEnabled: false,
      autoMaxAmountCents: 0,
      allowExternalSendAuto: false,
    });

    invokePhilAction.mockResolvedValueOnce({
      data: {
        paused: true,
        pauseReason: 'Audit review',
        pausedBy: 'u-admin',
        pausedAt: '2026-11-22T20:00:00Z',
        autoEnabled: true,
        autoMaxAmountCents: 50_000,
        allowExternalSendAuto: false,
        updatedAt: '2026-11-22T20:00:00Z',
      },
      error: null,
    });
    const updated = await intelligenceApiAgentAccessMethods().updatePhilGuardrails({
      nonprofitId: 'org-1',
      paused: true,
      pauseReason: 'Audit review',
      autoEnabled: true,
      autoMaxAmountCents: 50_000,
    });
    expect(invokePhilAction).toHaveBeenCalledWith('guardrails-set', {
      nonprofitId: 'org-1',
      paused: true,
      pauseReason: 'Audit review',
      autoEnabled: true,
      autoMaxAmountCents: 50_000,
    });
    expect(updated.data).toMatchObject({
      paused: true,
      pauseReason: 'Audit review',
      autoEnabled: true,
      autoMaxAmountCents: 50_000,
    });

    invokePhilAction.mockResolvedValueOnce({ data: { paused: 'maybe' }, error: null });
    const bad = await intelligenceApiAgentAccessMethods().getPhilGuardrails('org-1');
    expect(bad.data).toBeNull();
    expect(bad.error?.message).toMatch(/incomplete/);
  });

  it('routes cancelPhilJob to job-cancel or actor-stop and surfaces 403 refusals', async () => {
    invokePhilAction.mockResolvedValueOnce({
      data: { ok: true, jobId: 'j-1', status: 'cancelled', updatedAt: '2026-11-22T20:01:00Z' },
      error: null,
    });
    const jobRes = await intelligenceApiAgentAccessMethods().cancelPhilJob({
      nonprofitId: 'org-1',
      jobId: 'j-1',
    });
    expect(invokePhilAction).toHaveBeenCalledWith('job-cancel', {
      nonprofitId: 'org-1',
      jobId: 'j-1',
    });
    expect(jobRes.data).toEqual({
      ok: true,
      jobId: 'j-1',
      actorId: null,
      status: 'cancelled',
      updatedAt: '2026-11-22T20:01:00Z',
    });

    invokePhilAction.mockResolvedValueOnce({
      data: { ok: true, actorId: 'a-1', status: 'stopped', updatedAt: '2026-11-22T20:02:00Z' },
      error: null,
    });
    const actorRes = await intelligenceApiAgentAccessMethods().cancelPhilJob({
      nonprofitId: 'org-1',
      actorId: 'a-1',
      reason: 'Operator stop',
    });
    expect(invokePhilAction).toHaveBeenCalledWith('actor-stop', {
      nonprofitId: 'org-1',
      actorId: 'a-1',
      reason: 'Operator stop',
    });
    expect(actorRes.data?.status).toBe('stopped');

    const forbidden = new Error('Your role does not allow this Phil operator action.');
    invokePhilAction.mockResolvedValueOnce({ data: null, error: forbidden });
    const denied = await intelligenceApiAgentAccessMethods().cancelPhilJob({
      nonprofitId: 'org-1',
      jobId: 'j-1',
    });
    expect(denied).toEqual({ data: null, error: forbidden });
  });
});
