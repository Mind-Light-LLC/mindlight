/**
 * Pure checks for a browser task (cell G4): payload parsing, the site and
 * portal refusals, and the approved field map. No I/O. No `any`, no em dashes.
 *
 * Every refusal is decided here, before a credential is read or the runner is
 * called, and each one is a stable code (types.ts RefusalCode) that never
 * echoes a submitted value.
 */

import {
  type BrowserMode,
  type BrowserTaskPayload,
  type FieldMap,
  type PortalRow,
  type RefusalCode,
  RUNNER_MAX_STEPS_CAP,
  type SiteRow,
  type WorkItemRow,
} from './types.ts';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const MAX_GOAL = 4000;
const MAX_URL = 2048;
const MAX_ANSWER_KEYS = 50;
const MAX_FIELD_MAP_BYTES = 16 * 1024;
/**
 * Steps asked of the runner when the payload names none. The worker gives one
 * attempt about 35 s of wall clock (phil-job-worker WORKER_BUDGET_MS is 40 s)
 * and the runner answers synchronously, so a small default keeps one task
 * inside one attempt. An infra fact about the worker, not a model fact.
 */
export const DEFAULT_MAX_STEPS = 8;

const MODE_RANK: Record<BrowserMode, number> = { read: 0, draft: 1 };

export type Check<T> = { ok: true; value: T } | { ok: false; code: RefusalCode };

const refuse = <T>(code: RefusalCode): Check<T> => ({ ok: false, code });

export function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

/** A flat map of scalar values under 16 KiB, or null when the input is not one. */
export function parseFieldMap(value: unknown): FieldMap | null {
  if (!isRecord(value)) return null;
  const out: FieldMap = {};
  for (const [key, v] of Object.entries(value)) {
    if (key.length === 0 || key.length > 200) return null;
    if (typeof v === 'string' || typeof v === 'number' || typeof v === 'boolean' || v === null) {
      out[key] = v;
    } else {
      return null;
    }
  }
  if (new TextEncoder().encode(JSON.stringify(out)).length > MAX_FIELD_MAP_BYTES) return null;
  return out;
}

function parseAnswerKeys(value: unknown): string[] | null | undefined {
  if (value === undefined || value === null) return null;
  if (!Array.isArray(value) || value.length > MAX_ANSWER_KEYS) return undefined;
  const keys = value.filter((k): k is string => typeof k === 'string' && k.length >= 1);
  if (keys.length !== value.length || keys.some((k) => k.length > 100)) return undefined;
  return keys;
}

/** `phil_jobs.payload` to a typed task, or `invalid_payload`. */
export function parsePayload(payload: Record<string, unknown>): Check<BrowserTaskPayload> {
  const siteId = typeof payload.site_id === 'string' ? payload.site_id.trim() : '';
  const goal = typeof payload.goal === 'string' ? payload.goal.trim() : '';
  const startUrl = typeof payload.start_url === 'string' ? payload.start_url.trim() : '';
  const mode = payload.mode;
  if (!UUID.test(siteId)) return refuse('invalid_payload');
  if (goal.length === 0 || goal.length > MAX_GOAL) return refuse('invalid_payload');
  if (startUrl.length === 0 || startUrl.length > MAX_URL) return refuse('invalid_payload');
  if (mode !== 'read' && mode !== 'draft') return refuse('invalid_payload');
  const answerKeys = parseAnswerKeys(payload.answer_keys);
  if (answerKeys === undefined) return refuse('invalid_payload');
  const rawItem = payload.work_item_id;
  const workItemId = typeof rawItem === 'string' && rawItem.trim() ? rawItem.trim() : null;
  if (rawItem !== undefined && rawItem !== null && (!workItemId || !UUID.test(workItemId))) {
    return refuse('invalid_payload');
  }
  let proposedFieldMap: FieldMap | null = null;
  if (payload.field_map !== undefined && payload.field_map !== null) {
    proposedFieldMap = parseFieldMap(payload.field_map);
    if (!proposedFieldMap) return refuse('invalid_payload');
  }
  const rawSteps = payload.max_steps;
  let maxSteps = DEFAULT_MAX_STEPS;
  if (rawSteps !== undefined) {
    if (typeof rawSteps !== 'number' || !Number.isInteger(rawSteps) || rawSteps < 1) {
      return refuse('invalid_payload');
    }
    maxSteps = Math.min(rawSteps, RUNNER_MAX_STEPS_CAP);
  }
  return {
    ok: true,
    value: { siteId, goal, mode, startUrl, answerKeys, workItemId, proposedFieldMap, maxSteps },
  };
}

/** The https host of a URL, lowercased, or '' when it is not a plain https URL. */
export function httpsHost(url: string): string {
  try {
    const parsed = new URL(url);
    if (parsed.protocol !== 'https:' || parsed.username || parsed.password) return '';
    return parsed.hostname.toLowerCase();
  } catch {
    return '';
  }
}

/** Exact host match, the same rule as the runner (G3 controls.mjs isAllowedUrl). */
export function isOnPortalDomains(url: string, domains: readonly string[]): boolean {
  const host = httpsHost(url);
  return host !== '' && domains.includes(host);
}

/** Site, portal, mode ceilings and start URL. Every failed check refuses. */
export function checkSiteAndPortal(
  task: BrowserTaskPayload,
  site: SiteRow | null,
  portal: PortalRow | null,
): Check<{ site: SiteRow; portal: PortalRow }> {
  if (!site || site.deleted_at !== null) return refuse('site_not_found');
  if (site.status !== 'active') return refuse('site_not_active');
  if (!portal || portal.deleted_at !== null || portal.portal_key !== site.portal_key) {
    return refuse('portal_not_found');
  }
  if (portal.terms_review_status !== 'passed') return refuse('portal_terms_not_passed');
  if (MODE_RANK[task.mode] > MODE_RANK[site.mode_ceiling]) return refuse('mode_above_site_ceiling');
  if (MODE_RANK[task.mode] > MODE_RANK[portal.mode_ceiling]) {
    return refuse('mode_above_portal_ceiling');
  }
  if (!isOnPortalDomains(task.startUrl, portal.domains)) return refuse('start_url_not_allowed');
  return { ok: true, value: { site, portal } };
}

/** What the draft gate concluded about a work item. */
export type DraftGate =
  | { kind: 'approved'; fieldMap: FieldMap; approvedBy: string; approvedAt: string; goal: string }
  | { kind: 'pending' }
  | { kind: 'refused'; code: RefusalCode };

/**
 * Whether an approval lets this draft run. The item must be this org's, made
 * for this site and start URL, decided `approved` by a named person, and carry
 * a valid field map (the approver may have edited it). `executed` means the
 * draft was already saved under this approval. On a federal portal only the
 * AOR the route named may approve: the 48 h escalation that lets another
 * approver decide (T408) does not stand in for an AOR.
 */
export function evaluateDraftApproval(
  item: WorkItemRow,
  task: BrowserTaskPayload,
  nonprofitId: string,
  portal: PortalRow,
): DraftGate {
  const action = item.draft_action;
  if (item.nonprofit_id !== nonprofitId || !isRecord(action)) {
    return { kind: 'refused', code: 'approval_mismatch' };
  }
  if (action.kind !== 'phil_browser_draft' || action.site_id !== task.siteId) {
    return { kind: 'refused', code: 'approval_mismatch' };
  }
  if (action.start_url !== task.startUrl) return { kind: 'refused', code: 'approval_mismatch' };
  if (item.status === 'pending_approval' || item.status === 'draft') return { kind: 'pending' };
  if (item.status === 'executed') return { kind: 'refused', code: 'already_saved' };
  if (item.status !== 'approved' || !item.approved_by || !item.approved_at) {
    return { kind: 'refused', code: 'approval_declined' };
  }
  if (portal.approver_role === 'aor') {
    const named = item.approval_route?.approverProfileId;
    if (item.decided_out_of_route || typeof named !== 'string' || named !== item.approved_by) {
      return { kind: 'refused', code: 'approval_not_by_aor' };
    }
  }
  const fieldMap = parseFieldMap(action.field_map);
  if (!fieldMap) return { kind: 'refused', code: 'approval_invalid_field_map' };
  const goal = typeof action.goal === 'string' && action.goal.trim() ? action.goal : task.goal;
  return {
    kind: 'approved',
    fieldMap,
    approvedBy: item.approved_by,
    approvedAt: item.approved_at,
    goal,
  };
}
