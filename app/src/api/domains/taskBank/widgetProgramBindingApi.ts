import { api } from '../../client';
import { TaskBankError } from './taskBankTypes';
import type { TaskBankResult } from './taskBankTypes';

interface DbError {
  message: string;
  code?: string;
}

interface DbResult {
  data: unknown;
  error: DbError | null;
}

interface UpdateQuery {
  eq(column: string, value: string): UpdateQuery;
  is(column: string, value: null): UpdateQuery;
  select(columns: string): UpdateQuery;
  maybeSingle(): PromiseLike<DbResult>;
}

interface BindingClient {
  auth: {
    getUser(): Promise<{
      data: { user: { id: string } | null };
      error?: DbError | null;
    }>;
  };
  from(table: string): {
    update(patch: Record<string, unknown>): UpdateQuery;
  };
}

interface ProgramBinding {
  installId: string;
  programId: string;
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function failure(message: string, code: ConstructorParameters<typeof TaskBankError>[1]) {
  return { data: null, error: new TaskBankError(message, code) };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

async function bind(
  installId: string,
  nonprofitId: string,
  programId: string,
): Promise<TaskBankResult<ProgramBinding>> {
  if (
    typeof installId !== 'string' ||
    !UUID.test(installId) ||
    typeof nonprofitId !== 'string' ||
    !nonprofitId.trim() ||
    typeof programId !== 'string' ||
    !UUID.test(programId)
  ) {
    return failure('A widget, organization and program are required.', 'invalid_input');
  }

  const client = api.supabase as unknown as BindingClient;
  const expectedInstallId = installId.toLowerCase();
  const expectedProgramId = programId.toLowerCase();
  try {
    const auth = await client.auth.getUser();
    if (auth.error || !auth.data.user?.id) {
      return failure('Sign in to link a program to a widget.', 'signed_out');
    }
    const result = await client
      .from('task_installs')
      .update({ program_id: expectedProgramId })
      .eq('id', expectedInstallId)
      .eq('nonprofit_id', nonprofitId)
      .is('retired_at', null)
      .is('deleted_at', null)
      .select('id, program_id')
      .maybeSingle();
    if (result.error) {
      if (result.error.code === '23503' || result.error.code === '42501') {
        return failure('The widget or program is unavailable to this organization.', 'forbidden');
      }
      return failure('The program could not be linked to this widget.', 'database');
    }
    if (result.data === null) {
      return failure('The widget or program is unavailable to this organization.', 'forbidden');
    }
    if (
      !isRecord(result.data) ||
      typeof result.data.id !== 'string' ||
      result.data.id.toLowerCase() !== expectedInstallId ||
      typeof result.data.program_id !== 'string' ||
      result.data.program_id.toLowerCase() !== expectedProgramId
    ) {
      return failure('The program binding receipt was invalid.', 'unexpected_shape');
    }
    return {
      data: { installId: expectedInstallId, programId: expectedProgramId },
      error: null,
    };
  } catch {
    return failure('The program could not be linked to this widget.', 'database');
  }
}

export const widgetProgramBindingApi = { bind };
