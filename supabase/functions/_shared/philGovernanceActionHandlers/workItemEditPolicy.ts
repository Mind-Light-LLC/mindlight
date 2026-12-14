import { escalationAtFor } from '../philNamedApprover.ts';
import { stableJson } from '../taskRuns/steps.ts';

type Row = Record<string, unknown>;
const EDITABLE = new Set(['draft', 'pending_approval', 'approved']);
const PROPOSAL_FIELDS = ['title', 'description', 'draft_action', 'assigned_to'] as const;
const DECISION_FIELDS = [
  'approved_by',
  'approved_at',
  'executed_at',
  'rejected_at',
  'decision_observed_clock',
  'resolution_note',
  'decided_out_of_route_reason',
] as const;

export function workItemPayload(value: unknown): Row {
  if (value === undefined || value === null) return {};
  if (typeof value !== 'object' || Array.isArray(value))
    throw new Error('Invalid work item payload.');
  return value as Row;
}

export function buildWorkItemEdit(
  row: Row,
  payload: Row,
  now = new Date(),
): {
  patch: Row;
  previousDecision: Row | null;
} {
  if (typeof row.status !== 'string' || !EDITABLE.has(row.status)) {
    throw new Error('This work item cannot be edited. Stage a new proposal instead.');
  }
  for (const field of ['approval_route', 'trace']) {
    if (payload[field] !== undefined && stableJson(payload[field]) !== stableJson(row[field])) {
      throw new Error(
        'The approval route and provenance cannot be replaced through a proposal edit.',
      );
    }
  }
  const status = payload.status ?? row.status;
  if (
    typeof status !== 'string' ||
    (status !== row.status && !['draft', 'pending_approval', 'cancelled'].includes(status))
  ) {
    throw new Error(
      'Use the explicit approval, rejection or execution action to decide this work item.',
    );
  }
  const patch: Row = { status, approval_route: row.approval_route, trace: row.trace };
  for (const field of [...PROPOSAL_FIELDS, 'priority', 'resolution_note']) {
    patch[field] = payload[field] === undefined ? row[field] : payload[field];
  }
  for (const field of ['title', 'priority']) {
    const value = payload[field];
    if (value !== undefined && (typeof value !== 'string' || !value.trim())) {
      throw new Error(`Invalid work item ${field}.`);
    }
  }
  for (const field of ['description', 'assigned_to', 'resolution_note']) {
    if (
      payload[field] !== undefined &&
      payload[field] !== null &&
      typeof payload[field] !== 'string'
    ) {
      throw new Error(`Invalid work item ${field}.`);
    }
  }
  if (
    payload.draft_action !== undefined &&
    (payload.draft_action === null ||
      typeof payload.draft_action !== 'object' ||
      Array.isArray(payload.draft_action))
  ) {
    throw new Error('Invalid work item draft_action.');
  }
  const revised = PROPOSAL_FIELDS.some(
    (field) => stableJson(patch[field]) !== stableJson(row[field]),
  );
  const invalidated = revised || status !== row.status;
  if (!invalidated) {
    if (
      row.status === 'approved' &&
      stableJson(patch.resolution_note) !== stableJson(row.resolution_note)
    ) {
      throw new Error('An existing approval note cannot be rewritten through a proposal edit.');
    }
    return { patch, previousDecision: null };
  }

  const previousDecision: Row = Object.fromEntries(
    DECISION_FIELDS.map((field) => [field, row[field] ?? null]),
  );
  previousDecision.decided_out_of_route = row.decided_out_of_route ?? false;
  previousDecision.trace = row.trace;
  for (const field of DECISION_FIELDS) patch[field] = null;
  patch.decided_out_of_route = false;
  patch.status = status === 'cancelled' ? 'cancelled' : revised ? 'pending_approval' : status;
  const trace = { ...workItemPayload(row.trace) };
  delete trace.executedResult;
  delete trace.lastApprovedRuntimeVersion;
  delete trace.runFailure;
  patch.trace = trace;
  patch.escalation_at =
    patch.status === 'pending_approval'
      ? escalationAtFor(now, workItemPayload(row.approval_route).windowHours)
      : null;
  if (patch.status === 'cancelled') patch.resolution_note = payload.resolution_note ?? null;
  return { patch, previousDecision };
}
