import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { TaskDescriptorV1, ToolDescriptorV1 } from '@lib/widgetDescriptorV1';

interface RpcCall {
  name: string;
  args: Record<string, unknown>;
}

const state: {
  userId: string | null;
  calls: RpcCall[];
  result: { data: unknown; error: { message: string; code?: string } | null };
} = {
  userId: 'user-a',
  calls: [],
  result: { data: 'aaaaaaaa-0000-4000-8000-000000000001', error: null },
};

vi.mock('../../client', () => ({
  api: {
    supabase: {
      auth: {
        getUser: async () => ({ data: { user: state.userId ? { id: state.userId } : null } }),
      },
      rpc: async (name: string, args: Record<string, unknown>) => {
        state.calls.push({ name, args });
        return state.result;
      },
    },
  },
}));

import { widgetCreationApi } from './widgetCreationApi';

const task: TaskDescriptorV1 = {
  version: 1,
  kind: 'task',
  title: 'Flag grant reports due',
  tab: 'grants',
  trigger: { event: 'grant.report_due' },
  reads: ['grant_reports.due_date'],
  actions: ['grant-list'],
  forbids: ['send_email', 'move_money'],
  defaultLevel: 'suggest',
  units: 1,
  summary: 'Show the report the team needs to prepare.',
};

const tool: ToolDescriptorV1 = {
  version: 1,
  kind: 'tool',
  title: 'Program inventory',
  tab: 'programs',
  part: 'inventory_catalog',
  config: {},
};

const provenance = {
  provider: 'anthropic' as const,
  modelId: 'claude-test',
  promptSha256: 'a'.repeat(64),
  proposedAt: '2026-11-05T17:00:00.000Z',
};

beforeEach(() => {
  state.userId = 'user-a';
  state.calls = [];
  state.result = { data: 'aaaaaaaa-0000-4000-8000-000000000001', error: null };
});

describe('widgetCreationApi.create', () => {
  it('sends the reviewed descriptor and model attribution to one atomic caller RPC', async () => {
    const result = await widgetCreationApi.create({
      nonprofitId: 'org-a',
      descriptor: task,
      provenance,
    });
    expect(result.error).toBeNull();
    expect(result.data).toEqual({ templateId: 'aaaaaaaa-0000-4000-8000-000000000001' });
    expect(state.calls).toEqual([
      {
        name: 'create_reviewed_widget_template',
        args: {
          p_nonprofit_id: 'org-a',
          p_descriptor: task,
          p_provider: 'anthropic',
          p_model_id: 'claude-test',
          p_prompt_sha256: 'a'.repeat(64),
          p_proposed_at: '2026-11-05T17:00:00.000Z',
        },
      },
    ]);
  });

  it('accepts a closed program tool without running a task', async () => {
    const result = await widgetCreationApi.create({
      nonprofitId: 'org-a',
      descriptor: tool,
      provenance,
    });
    expect(result.error).toBeNull();
    expect(state.calls[0].args.p_descriptor).toEqual(tool);
  });

  it('refuses a tool with model-supplied configuration before a write', async () => {
    const result = await widgetCreationApi.create({
      nonprofitId: 'org-a',
      descriptor: { ...tool, config: { apiKey: 'not-an-actual-key' } },
      provenance,
    });
    expect(result.error?.code).toBe('invalid_draft');
    expect(state.calls).toHaveLength(0);
  });

  it('refuses missing provenance and a signed-out caller before a write', async () => {
    const invalid = await widgetCreationApi.create({
      nonprofitId: 'org-a',
      descriptor: task,
      provenance: { ...provenance, promptSha256: 'not-a-digest' },
    });
    expect(invalid.error?.code).toBe('invalid_draft');
    expect(state.calls).toHaveLength(0);

    state.userId = null;
    const signedOut = await widgetCreationApi.create({
      nonprofitId: 'org-a',
      descriptor: task,
      provenance,
    });
    expect(signedOut.error?.code).toBe('signed_out');
    expect(state.calls).toHaveLength(0);
  });

  it('reports a refused database write and an unexpected receipt', async () => {
    state.result = { data: null, error: { message: 'row security refused', code: '42501' } };
    const denied = await widgetCreationApi.create({
      nonprofitId: 'org-a',
      descriptor: task,
      provenance,
    });
    expect(denied.data).toBeNull();
    expect(denied.error?.code).toBe('database');

    state.result = { data: { id: 'wrong shape' }, error: null };
    const malformed = await widgetCreationApi.create({
      nonprofitId: 'org-a',
      descriptor: task,
      provenance,
    });
    expect(malformed.data).toBeNull();
    expect(malformed.error?.code).toBe('unexpected_shape');
  });
});
