import { api } from '../../client';

/**
 * Run now, and starting an org's task schedule, through the `task-run-now`
 * Edge function (supabase/functions/task-run-now). The function checks the
 * caller's seat, the org's `widgets` flag and the install itself; this file
 * only turns its answer into a sentence a person can act on.
 */

interface InvokeResult {
  data: unknown;
  error: { message?: string; context?: Response } | null;
}
interface FunctionsClient {
  functions: {
    invoke(name: string, options: { body: Record<string, unknown> }): Promise<InvokeResult>;
  };
}

export interface RunNowResult {
  error: string | null;
}

const REASONS: Readonly<Record<string, string>> = {
  unauthorized: 'sign in again and retry.',
  not_a_member: 'only people on this team can run its tasks.',
  widgets_off: 'tasks are not turned on for this organization yet.',
  install_not_found: 'this widget is no longer on the page.',
  install_inactive: 'this widget is turned off.',
  no_installer: 'nobody is recorded as having added this widget.',
  seat_check_unavailable: 'your team access could not be checked. Try again shortly.',
};

const FALLBACK = 'something went wrong on our side. Nothing was run.';

function client(): FunctionsClient {
  return api.supabase as unknown as FunctionsClient;
}

async function reasonOf(result: InvokeResult): Promise<string | null> {
  const body = result.data;
  if (!result.error) {
    const ok = body !== null && typeof body === 'object' && (body as { ok?: unknown }).ok === true;
    return ok ? null : FALLBACK;
  }
  try {
    const parsed: unknown = await result.error.context?.json();
    const code =
      parsed !== null && typeof parsed === 'object' ? (parsed as { error?: unknown }).error : null;
    return typeof code === 'string' ? (REASONS[code] ?? FALLBACK) : FALLBACK;
  } catch {
    return FALLBACK;
  }
}

async function invoke(body: Record<string, unknown>): Promise<RunNowResult> {
  try {
    return { error: await reasonOf(await client().functions.invoke('task-run-now', { body })) };
  } catch {
    return { error: FALLBACK };
  }
}

/** Queue one run of this task now. A second press in the same minute is the same run. */
function runNow(installId: string): Promise<RunNowResult> {
  return invoke({ installId });
}

/** Start the org's schedule so its tasks run on their own (after the starter set is added). */
function startSchedule(nonprofitId: string): Promise<RunNowResult> {
  return invoke({ nonprofitId, startSchedule: true });
}

export const taskRunNowApi = { runNow, startSchedule };
