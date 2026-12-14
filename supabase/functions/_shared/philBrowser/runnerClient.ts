/**
 * The call to the browser runner (G3) and the strict read of its answer
 * (cell G4). Edge / Deno. No `any`, no em dashes.
 *
 * Contract: POST JSON to PHIL_BROWSER_RUNNER_URL with header
 * `x-mindlight-browser-secret: <PHIL_BROWSER_RUNNER_SECRET>`. Request and
 * response shapes are in types.ts and must match
 * infra/aws/lambda/philBrowserRunner/request.mjs exactly.
 *
 * THE CREDENTIAL CROSSES THIS CALL. The connector vault lives in Supabase, so
 * the portal username and password ride in the request body to the runner for
 * one session. That differs from the design's "runner reads one secret". This
 * module never logs the request, never logs a response body, and every error it
 * raises is a fixed code. `scrubSecrets` removes the credential from anything
 * the runner sends back before a byte of it is stored.
 */

import { isRecord } from './guards.ts';
import type {
  PortalCredential,
  RunnerHandoff,
  RunnerRequest,
  RunnerResponse,
  RunnerStatus,
  RunnerStep,
  StepAction,
  StepOutcome,
} from './types.ts';

export const RUNNER_URL_ENV = 'PHIL_BROWSER_RUNNER_URL' as const;
export const RUNNER_SECRET_ENV = 'PHIL_BROWSER_RUNNER_SECRET' as const;
export const RUNNER_SECRET_HEADER = 'x-mindlight-browser-secret' as const;
/** Inside the handler's 35 s budget, with room to write steps after. */
export const RUNNER_TIMEOUT_MS = 28_000;

export type RunnerCallErrorCode =
  | 'runner_not_configured'
  | 'runner_timeout'
  | 'runner_unreachable'
  | 'runner_http_error'
  | 'runner_bad_response';

/** A failed call. The message is the code; nothing from the request or response. */
export class RunnerCallError extends Error {
  override readonly name = 'RunnerCallError';
  constructor(
    readonly code: RunnerCallErrorCode,
    readonly httpStatus: number | null = null,
  ) {
    super(code);
  }
}

export type RunnerCall = (request: RunnerRequest, signal: AbortSignal) => Promise<RunnerResponse>;

const STATUSES: ReadonlySet<string> = new Set([
  'done',
  'handoff',
  'refused',
  'error',
  'step_limit',
]);
const ACTIONS: ReadonlySet<string> = new Set([
  'navigate',
  'read_page',
  'sign_in',
  'fill_field',
  'upload_file',
  'click',
  'save_draft',
  'handoff',
  'stop',
]);
const OUTCOMES: ReadonlySet<string> = new Set(['ok', 'refused', 'error', 'handoff']);

function clip(value: unknown, max: number): string | null {
  if (typeof value !== 'string') return null;
  const text = value.trim();
  return text.length === 0 ? null : text.slice(0, max);
}

/** One step as the audit table can hold it (G1 checks), or null to drop and count. */
function readStep(raw: unknown): RunnerStep | null {
  if (!isRecord(raw)) return null;
  const stepNo = raw.step_no;
  if (typeof stepNo !== 'number' || !Number.isInteger(stepNo) || stepNo < 1 || stepNo > 10_000) {
    return null;
  }
  if (typeof raw.action !== 'string' || !ACTIONS.has(raw.action)) return null;
  if (typeof raw.outcome !== 'string' || !OUTCOMES.has(raw.outcome)) return null;
  const url = typeof raw.url === 'string' ? raw.url : '';
  if (!url.startsWith('https://') || url.length > 2048) return null;
  const refusalReason = clip(raw.refusal_reason, 500);
  if (raw.outcome === 'refused' && !refusalReason) return null;
  return {
    step_no: stepNo,
    action: raw.action as StepAction,
    target_role: clip(raw.target_role, 80),
    target_name: clip(raw.target_name, 300),
    url,
    outcome: raw.outcome as StepOutcome,
    refusal_reason: refusalReason,
    screenshot_key: clip(raw.screenshot_key, 1024),
    model_call_id: clip(raw.model_call_id, 200),
  };
}

function readHandoff(raw: unknown): RunnerHandoff | null {
  if (!isRecord(raw)) return null;
  return {
    reason: clip(raw.reason, 500) ?? 'needs a person',
    url: typeof raw.url === 'string' ? raw.url : '',
    control_name: clip(raw.control_name, 300),
  };
}

/** The runner's JSON to a typed response. An unknown status reads as `error`. */
export function readRunnerResponse(body: unknown): RunnerResponse {
  if (!isRecord(body)) throw new RunnerCallError('runner_bad_response');
  const status: RunnerStatus =
    typeof body.status === 'string' && STATUSES.has(body.status)
      ? (body.status as RunnerStatus)
      : 'error';
  const rawSteps = Array.isArray(body.steps) ? body.steps : [];
  const steps: RunnerStep[] = [];
  const seen = new Set<number>();
  for (const raw of rawSteps) {
    const step = readStep(raw);
    if (step && !seen.has(step.step_no)) {
      seen.add(step.step_no);
      steps.push(step);
    }
  }
  return {
    status,
    answer: isRecord(body.answer) ? body.answer : null,
    steps,
    droppedSteps: rawSteps.length - steps.length,
    handoff: status === 'handoff' ? readHandoff(body.handoff) : null,
    usage: isRecord(body.usage) ? body.usage : {},
  };
}

/**
 * Replace every occurrence of the credential's username and password with
 * `[redacted]` in every string (and key) of a value, the same rule the runner
 * applies (G3 controls.mjs createRedactor), plus their URL-encoded forms, since
 * a portal can carry a username in a page URL the runner reports. A runner bug
 * or a hostile page that echoes the password still cannot get it into a step,
 * a memory entry or a notice.
 */
export function scrubSecrets<T>(value: T, credential: PortalCredential | null): T {
  if (!credential) return value;
  const raw = [credential.password, credential.username].filter((s) => s.length > 0);
  const encoded = raw.flatMap((s) => {
    const uri = encodeURIComponent(s);
    return [uri, uri.replace(/%20/g, '+'), encodeURI(s)];
  });
  const secrets = [...new Set([...raw, ...encoded])].sort((a, b) => b.length - a.length);
  const text = (s: string): string =>
    secrets.reduce((acc, secret) => acc.split(secret).join('[redacted]'), s);
  const deep = (v: unknown): unknown => {
    if (typeof v === 'string') return text(v);
    if (Array.isArray(v)) return v.map(deep);
    if (isRecord(v)) {
      return Object.fromEntries(Object.entries(v).map(([k, x]) => [text(k), deep(x)]));
    }
    return v;
  };
  return deep(value) as T;
}

/** The live call over fetch. `readEnv` reads the URL and secret by name only. */
export function createRunnerCall(
  readEnv: (name: string) => string | undefined = (name) => Deno.env.get(name),
  fetchImpl: typeof fetch = fetch,
): RunnerCall {
  return async (request, signal) => {
    const url = readEnv(RUNNER_URL_ENV)?.trim() ?? '';
    const secret = readEnv(RUNNER_SECRET_ENV) ?? '';
    if (!url.startsWith('https://') || secret.length === 0) {
      throw new RunnerCallError('runner_not_configured');
    }
    const timeout = AbortSignal.timeout(RUNNER_TIMEOUT_MS);
    let res: Response;
    try {
      res = await fetchImpl(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', [RUNNER_SECRET_HEADER]: secret },
        body: JSON.stringify(request),
        signal: AbortSignal.any([signal, timeout]),
      });
    } catch {
      const timedOut = timeout.aborted || signal.aborted;
      throw new RunnerCallError(timedOut ? 'runner_timeout' : 'runner_unreachable');
    }
    if (!res.ok) {
      await res.body?.cancel();
      throw new RunnerCallError('runner_http_error', res.status);
    }
    let body: unknown;
    try {
      body = await res.json();
    } catch {
      throw new RunnerCallError('runner_bad_response', res.status);
    }
    return readRunnerResponse(body);
  };
}
