import { api } from '../../client';
import { PROGRAM_SURFACE_MODULE_TYPES } from '@lib/programSurfaceV1';
import {
  WIDGET_FORBIDS,
  WIDGET_TRIGGER_EVENTS,
  type TaskDescriptorV1,
  type ToolDescriptorV1,
} from '@lib/widgetDescriptorV1';
import { TaskBankError } from './taskBankTypes';
import type { TaskBankResult } from './taskBankTypes';

export interface WidgetProposalProvenance {
  provider: 'anthropic' | 'openai';
  modelId: string;
  promptSha256: string;
  proposedAt: string;
}

export interface ReviewedWidgetInput {
  nonprofitId: string;
  descriptor: TaskDescriptorV1 | ToolDescriptorV1;
  provenance: WidgetProposalProvenance;
}

interface DbError {
  message: string;
  code?: string;
}

interface WidgetCreationClient {
  auth: {
    getUser(): Promise<{
      data: { user: { id: string } | null };
      error?: DbError | null;
    }>;
  };
  rpc(
    name: string,
    args: Record<string, unknown>,
  ): PromiseLike<{
    data: unknown;
    error: DbError | null;
  }>;
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const DIGEST = /^[0-9a-f]{64}$/;
const READ_PATH = /^[a-z][a-z0-9_]*(\.[a-z][a-z0-9_]*)+$/;
const CRON = /^[0-9*/,-]+( [0-9*/,-]+){4}$/;
const TABS = new Set(['programs', 'grants', 'donors', 'financials']);

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function validDescriptor(value: unknown): value is TaskDescriptorV1 | ToolDescriptorV1 {
  if (!isRecord(value) || value.version !== 1 || !TABS.has(String(value.tab))) return false;
  if (
    typeof value.title !== 'string' ||
    value.title.trim().length < 3 ||
    value.title.trim().length > 80
  ) {
    return false;
  }
  if (value.kind === 'tool') {
    return (
      value.tab === 'programs' &&
      PROGRAM_SURFACE_MODULE_TYPES.includes(
        value.part as (typeof PROGRAM_SURFACE_MODULE_TYPES)[number],
      ) &&
      isRecord(value.config) &&
      Object.keys(value.config).length === 0
    );
  }
  if (value.kind !== 'task') return false;
  if (!isRecord(value.trigger) || Object.keys(value.trigger).length !== 1) return false;
  const validTrigger =
    typeof value.trigger.event === 'string'
      ? WIDGET_TRIGGER_EVENTS.includes(
          value.trigger.event as (typeof WIDGET_TRIGGER_EVENTS)[number],
        )
      : typeof value.trigger.schedule === 'string' &&
        value.trigger.schedule.length <= 120 &&
        CRON.test(value.trigger.schedule);
  return (
    validTrigger &&
    (value.defaultLevel === 'suggest' || value.defaultLevel === 'approve') &&
    (value.units === 1 || value.units === 4) &&
    typeof value.summary === 'string' &&
    value.summary.trim().length >= 1 &&
    value.summary.trim().length <= 240 &&
    Array.isArray(value.reads) &&
    value.reads.length <= 20 &&
    value.reads.every((read: unknown) => typeof read === 'string' && READ_PATH.test(read)) &&
    Array.isArray(value.actions) &&
    value.actions.length >= 1 &&
    value.actions.length <= 20 &&
    value.actions.every(
      (action: unknown) => typeof action === 'string' && Boolean(action.trim()),
    ) &&
    Array.isArray(value.forbids) &&
    value.forbids.length <= 6 &&
    value.forbids.every((forbid: unknown) =>
      WIDGET_FORBIDS.includes(forbid as (typeof WIDGET_FORBIDS)[number]),
    )
  );
}

function validProvenance(value: unknown): value is WidgetProposalProvenance {
  if (!isRecord(value)) return false;
  return (
    (value.provider === 'anthropic' || value.provider === 'openai') &&
    typeof value.modelId === 'string' &&
    value.modelId.trim().length >= 1 &&
    value.modelId.trim().length <= 160 &&
    typeof value.promptSha256 === 'string' &&
    DIGEST.test(value.promptSha256) &&
    typeof value.proposedAt === 'string' &&
    Number.isFinite(Date.parse(value.proposedAt))
  );
}

async function create(input: ReviewedWidgetInput): Promise<TaskBankResult<{ templateId: string }>> {
  if (
    !input.nonprofitId?.trim() ||
    !validDescriptor(input.descriptor) ||
    !validProvenance(input.provenance)
  ) {
    return {
      data: null,
      error: new TaskBankError('Review the widget draft before saving it.', 'invalid_draft'),
    };
  }
  const client = api.supabase as unknown as WidgetCreationClient;
  try {
    const auth = await client.auth.getUser();
    if (auth.error || !auth.data.user) {
      return { data: null, error: new TaskBankError('Sign in to save a widget.', 'signed_out') };
    }
    const saved = await client.rpc('create_reviewed_widget_template', {
      p_nonprofit_id: input.nonprofitId,
      p_descriptor: input.descriptor,
      p_provider: input.provenance.provider,
      p_model_id: input.provenance.modelId,
      p_prompt_sha256: input.provenance.promptSha256,
      p_proposed_at: input.provenance.proposedAt,
    });
    if (saved.error) {
      return {
        data: null,
        error: new TaskBankError(
          saved.error.message || 'The widget could not be saved.',
          'database',
          saved.error.code ?? null,
        ),
      };
    }
    if (typeof saved.data !== 'string' || !UUID.test(saved.data)) {
      return {
        data: null,
        error: new TaskBankError('The saved widget receipt was invalid.', 'unexpected_shape'),
      };
    }
    return { data: { templateId: saved.data }, error: null };
  } catch (cause) {
    return {
      data: null,
      error: new TaskBankError(
        'The widget could not be saved.',
        'database',
        cause instanceof Error ? cause.message : null,
      ),
    };
  }
}

export const widgetCreationApi = { create };
