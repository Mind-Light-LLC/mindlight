/**
 * Phil staged-action -> `phil_work_items` bridge (Edge / Deno runtime).
 *
 * THE GAP THIS CLOSES. The product has two approval channels that never met:
 *   A. `phil_work_items` rows with `status: 'pending_approval'` feed the "Needs you"
 *      inbox a human already trusts ("Phil prepared work that only runs after you
 *      say so").
 *   B. A Phil chat turn STAGES a `TaskActionV1` onto `envelope.artifacts.draftAction`.
 *      Nothing reads that channel without the dark client flag `VITE_PHIL_LAM_EXECUTE`,
 *      so a decision Phil makes in chat dead-ends in the browser.
 * This module turns a channel-B stage into a channel-A row. It writes ONE
 * `pending_approval` proposal and NOTHING else.
 *
 * STAGE, NEVER EXECUTE. Recording a proposal is not executing it. The row is
 * always `pending_approval`; nothing here runs a write.
 *
 * WHICH SHAPE THE ROW CARRIES (Track C1, 2026-07-28). The two halves of the
 * approval path speak different languages: `resolveWorkItemDraftExecution`
 * resolves an `assistantActions` HANDLER name, while a staged action's `target`
 * is whatever names the capability. Before this, EVERY row was written
 * `executable: false` on the assumption that the target is always a world-model
 * capability name, so "Approve and Run" always answered "this draft action no
 * longer has an execution handler".
 *
 * The platform surface registry now DECLARES how each governed action runs, so
 * the bridge asks instead of assuming:
 *
 *   executor 'assistant_action'  the target IS a handler name -> emit the
 *                                canonical `{ actionName, payload, nonprofitId }`
 *                                shape the resolver understands, `executable: true`
 *   anything else                keep the verbatim `taskAction` + `executable: false`,
 *                                and say WHY in `approval_route.executor`
 *
 * Marking a row executable does not execute it and does not widen what Phil may
 * propose: the write gate still adjudicates at execute time, and the offered
 * action set is unchanged. It only stops an approved proposal from dead-ending
 * when a real handler exists.
 *
 * STILL UNWIRED: `world_model` executors (the three Discovery Map toggles) have
 * no client-side execute path, because their handlers live edge-side behind a
 * `CapabilityContext`. Wiring those needs a new authenticated endpoint and is
 * red-tier work of its own. They keep `executable: false` and now say so.
 *
 * WHICH STAGES BECOME ROWS. Only `risk: 'commits_on_approve'` + `actionKind:
 * 'assistant_action'`. This matters: `navigate_user` is an `AgentActionTool` that is
 * enabled by DEFAULT in production and stages a `read_only` / `navigate` action.
 * Opening a dashboard window is not work awaiting a human decision, so it must never
 * reach the inbox. Everything else is skipped silently.
 *
 * FAIL-SOFT. Every path returns a bounded outcome and NEVER throws, so a bridge
 * failure can never break a chat turn. A missing verified org id is a skip, not an error.
 *
 * Consumes the spine ONLY via sibling agent modules + the LAM mirror + the registry
 * types. No cross-runtime import. No `any`. No em dashes.
 */

import { resolveSurfaceExecutor } from '../../platform/surfaceRegistry.ts';
import type { CapabilityContext } from '../../world-model/registry/types.ts';
import type { TaskActionV1 } from '../../lam/lamTaskActionTypes.ts';
import { formatWorkItemRecordLine } from './workItemRecordCopy.ts';
import type { SupabaseClient as FullSupabaseClient } from 'npm:@supabase/supabase-js@2.39.3';
import { resolveApprover } from '../../philApproverResolver.ts';
import { escalationAtFor } from '../../philNamedApprover.ts';
import { isRunnableWorkItemTarget } from '../../philWorkItemRun.ts';
import { uuidFromKey } from '../../taskRuns/steps.ts';
import type { WorldModelSnapshot } from '../../world-model/domain/snapshot.ts';
import { previewAttachment } from './sandboxPreview.ts';

function resolveWorkItemExecutor(t: string) {
  const ex = resolveSurfaceExecutor(t);
  return isRunnableWorkItemTarget(t) && (ex === 'edge_action' || ex === 'world_model')
    ? ('edge_action' as const)
    : ex;
}

/** The `draft_action` payload for one staged action. */
function buildDraftAction(a: TaskActionV1, nonprofitId: string): Record<string, unknown> {
  const executor = resolveWorkItemExecutor(a.target);
  // WAVE4-COMPAT: flip to 'phil_staged_action' in W4-C1 alongside philv3-work-item-bridge.test.ts
  const b = { kind: 'phil_v3_staged_action', capabilityName: a.target, nonprofitId, taskAction: a };
  if (executor === 'edge_action' && isRunnableWorkItemTarget(a.target))
    return { ...b, executable: true, executor, runOn: 'server' };
  if (executor !== 'assistant_action')
    return { ...b, executable: false, executor: executor ?? 'unwired' };
  const payload = { ...(a.args ?? {}) };
  return { ...b, executable: true, executor, actionName: a.target, payload };
}

/** The assistant every Phil-authored work item is attributed to. */
const ASSISTANT_KEY = 'phil';

/** Bounds so one turn can never write an unbounded row. */
const [MAX_TITLE, MAX_DESCRIPTION, MAX_USER_MESSAGE, MAX_RECORD_REFS] = [200, 1200, 600, 8];

/** What the bridge did with one staged action. Never a throw. */
export type WorkItemBridgeOutcome =
  | { status: 'queued' | 'duplicate'; workItemId: string; dedupeKey: string }
  | { status: 'skipped'; reason: 'not_committing' | 'no_org' }
  | { status: 'failed'; reason: string };

/** The per-turn context the bridge needs beyond the action itself. */
export interface WorkItemBridgeContext {
  /** The membership-verified world-model context the loop already holds. */
  capabilityContext: CapabilityContext;
  /** The user's verbatim turn text: the conversation this proposal came from. */
  userMessage: string;
  /**
   * The organization's logical clock the turn started reading at (the org clock,
   * docs/engineering/ADR_ORG_CLOCK.md): a lower bound on the history this
   * proposal reflects. Stamped on the row as `observed_clock` so the approver can
   * be shown what landed after Phil looked. Omitted or null writes NULL.
   */
  observedClock?: number | null;
  /** Existing conversation uuid. Absent or invalid stays null. */
  conversationId?: string | null;
  /** Existing task uuid. Absent or invalid stays null. */
  taskId?: string | null;
  /**
   * Who staged this, when it was not Phil. The MCP server sets it so an outside
   * agent's proposal says so in the inbox, the route and the trace, instead of
   * reading as Phil's. Absent means Phil, and the row is exactly what it was.
   */
  proposer?: StagedProposer;
  /**
   * Ties the items one run staged together. The approve path runs ONE action
   * per work item, so a headless run that proposes several actions stages one
   * row each, and this key on `trace.groupKey` and `approval_route.groupKey`
   * is what says they came from the same run. Absent writes nothing.
   */
  groupKey?: string;
  /**
   * The durable step this write belongs to (`_shared/taskRuns/steps.ts`), set
   * by a task run. The row id is derived from it, so a retried step that
   * re-stages lands on the same id: the first row is returned as `queued`
   * (it IS this step's row, so the run still waits on it), never a second one,
   * even when two attempts race. A content duplicate of ANOTHER run's pending
   * row stays `duplicate`. Absent keeps the content dedupe alone.
   */
  stepKey?: string;
  /**
   * The turn's baseline world-model snapshot, for the sandbox preview (T694,
   * `sandboxPreview.ts`). Read only, never mutated. Used only when
   * `PHIL_ACTION_PREVIEW_ENABLED` is on; absent with the flag on attaches the
   * plain "no preview" statement. Flag off ignores it and the row is unchanged.
   */
  previewSnapshot?: WorldModelSnapshot | null;
  /** Injectable env getter for the preview flag. Defaults to `Deno.env.get`. */
  env?: (key: string) => string | undefined;
}

/** The non-Phil source of a staged proposal, as the approver will read it. */
export interface StagedProposer {
  /** Stamped on `approval_route.origin` and `trace.origin`. */
  origin: string;
  /** Label for the line that quotes what was asked, e.g. "Asked by the agent". */
  askLabel: string;
  /** Replaces "Phil staged this from a chat turn." */
  stagedLine: string;
  /**
   * Who staged it, as data: stamped on `approval_route.proposer` so the Tasks
   * row can name the key without parsing prose. Absent writes nothing.
   */
  record?: StagedProposerRecord;
}

/**
 * The structured proposer on `approval_route.proposer`. `keyName` is the name an
 * admin gave the key; `clientLabel` is only what the agent says it is, kept
 * apart so nothing shows the self-reported name as who proposed the change.
 */
export type StagedProposerRecord = {
  kind: 'mcp_key';
  keyId: string;
  keyName: string | null;
  actsForUserId: string | null;
  clientLabel: string | null;
};

/**
 * The row shape written to `phil_work_items`. Every field is deliberate; see the map below.
 * A type alias, not an interface: the narrow client's `insert` takes `Record<string, unknown>`,
 * and only alias-declared object shapes carry the implicit index signature that satisfies it.
 */
export type StagedWorkItemRow = {
  /** Set only for a keyed write (`stepKey`); the database mints it otherwise. */
  id?: string;
  nonprofit_id: string;
  assistant_key: string;
  conversation_id: string | null;
  task_id: string | null;
  capability_key: string;
  title: string;
  description: string;
  status: 'pending_approval';
  priority: 'normal';
  draft_action: Record<string, unknown>;
  approval_route: Record<string, unknown>;
  trace: Record<string, unknown>;
  requested_by: string | null;
  /** The org clock the staging turn started reading at; null when unknown. */
  observed_clock: number | null;
  /**
   * When the named approver's window closes (T408). Present only when the route
   * resolved to a person; an unrouted item carries no window and the tier floor
   * alone decides it, exactly as before.
   */
  escalation_at?: string;
};

/** What the route added to the row, or nothing when it named nobody. */
export type StagedRouteResolution = {
  approvalRoute: Record<string, unknown>;
  escalationAt: string;
} | null;

/**
 * Resolve the named approver for a staged item (T408): `resolveApprover` walks
 * `org_capability_routes` -> seat -> person, then the operator_role fallback,
 * and the route's own window (`metadata.window_hours`) sets when the window
 * closes. Returns null for an unrouted org (solo, no approver, self only) AND
 * for any read failure: staging must never depend on the resolver, and an
 * unrouted item is decidable at the tier floor, which is what every item was
 * before this existed. The proposer is never resolved as their own approver.
 */
export async function resolveStagedRoute(
  ctx: WorkItemBridgeContext,
  nonprofitId: string,
  capabilityKey: string,
  stagedAt: Date,
): Promise<StagedRouteResolution> {
  const requestedBy = ctx.capabilityContext.userId?.trim() ?? '';
  if (requestedBy.length === 0) return null;
  // The context carries the narrow client type the world-model registry declares
  // (no generics, no maybeSingle); at runtime it is the service-role client the
  // resolver was written against, so the widening is a type statement only.
  const db = ctx.capabilityContext.db as unknown as FullSupabaseClient;
  try {
    const resolution = await resolveApprover(db, {
      nonprofitId,
      capabilityKey,
      requestedByProfileId: requestedBy,
    });
    if (resolution.kind !== 'resolved') return null;
    let windowHours: unknown = null;
    try {
      const route = await ctx.capabilityContext.db
        .from('org_capability_routes')
        .select('metadata')
        .eq('nonprofit_id', nonprofitId)
        .eq('capability_key', capabilityKey)
        .limit(1);
      const first = Array.isArray(route.data) ? route.data[0] : null;
      const metadata = (first as { metadata?: Record<string, unknown> } | null)?.metadata;
      windowHours = metadata?.window_hours ?? null;
    } catch {
      windowHours = null;
    }
    const {
      approverTeamMemberId,
      approverProfileId,
      approverRole,
      via,
      routeSnapshot: route,
    } = resolution;
    const resolvedAt = stagedAt.toISOString();
    const approvalRoute = {
      approverTeamMemberId,
      approverProfileId,
      approverRole,
      via,
      capabilityKey,
      requiresApproval: true,
      resolvedAt,
      route,
    };
    return { approvalRoute, escalationAt: escalationAtFor(stagedAt, windowHours) };
  } catch {
    return null;
  }
}

/** Only a change that commits on approval is work a human must decide on. */
export const isApprovalWorthy = (a: TaskActionV1): boolean =>
  a.risk === 'commits_on_approve' && a.actionKind === 'assistant_action';

/** Deterministic 32-bit FNV-1a, so the dedupe key is short, stable, and hash-collision-rare. */
export function fnv1a(input: string): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < input.length; i += 1)
    h = Math.imul(h ^ input.charCodeAt(i), 0x01000193) >>> 0;
  return h.toString(16).padStart(8, '0');
}

/** Stable JSON with sorted keys, so `{a,b}` and `{b,a}` dedupe to the same proposal. */
function canonicalJson(v: unknown): string {
  if (v === null || typeof v !== 'object') return JSON.stringify(v) ?? 'null';
  if (Array.isArray(v)) return `[${v.map(canonicalJson).join(',')}]`;
  const pairs = Object.entries(v as Record<string, unknown>).filter(([, x]) => x !== undefined);
  pairs.sort(([a], [b]) => a.localeCompare(b));
  return `{${pairs.map(([k, x]) => `${JSON.stringify(k)}:${canonicalJson(x)}`).join(',')}}`;
}

export const stagedActionDedupeKey = (orgId: string, a: TaskActionV1): string =>
  `phil:${a.target}:${fnv1a(`${orgId}|${a.target}|${canonicalJson(a.args)}`)}`;

const humanizeTarget = (target: string): string => {
  const w = target.trim().replace(/[_-]+/g, ' ').replace(/\s+/g, ' ').trim();
  return w.length === 0 ? 'Phil action' : w[0].toUpperCase() + w.slice(1);
};

const VERB_RE =
  /^(create|add|upsert|update|delete|remove|set|send|stage|record|log|draft|propose|retire|cancel|run|export|save)\b/i;
const SUFFIX_RE =
  /^(create|add|upsert|update|edit|delete|archive|approve|reject|publish|submit|send|cancel|assign|invite|allocate|match|categorize|intake|export)$/i;
const SPECIAL_MAP: Record<string, string> = Object.fromEntries(
  'donor-create:Add donor|donor_create:Add donor|donor-add:Add donor|donor_add:Add donor|team-invite:Invite teammate|team_invite:Invite teammate|member-task-assign:Assign member task|member_task_assign:Assign member task|grant-save-to-workspace:Save grant to workspace|budget_create_or_approve:Create or approve budget|sid-overhead-setup:Set up overhead'
    .split('|')
    .map((e) => e.split(':')),
);
const EMAIL_RE =
  /^(?:outbound[_-]?)?(?:email[_-]?send|send[_-]?email|outbound[_-]?send|stage[_-]?email)$/i;
const GENERIC_RE =
  /^(?:stage\s+[a-z0-9._-]+\s+for\s+(?:human\s+)?approval|run\s+[a-z0-9._-]+\s+once\s+approved)\.?$/i;
const MONEY_KEYS = 'amount,total_amount,totalAmount,balance'.split(',');
const LABEL_KEYS = 'name,title,subject,donor_name,donorName,funder_name,funderName,to'.split(',');
const EMAIL_KEYS = 'to,donor_name,donorName,recipient,name'.split(',');
const SUMMARY_KEYS = [...LABEL_KEYS, 'fiscal_year', 'fiscalYear', ...MONEY_KEYS, 'ein', 'status'];

function humanizeActionBase(target: string): string {
  const raw = target.trim();
  if (SPECIAL_MAP[raw.toLowerCase()]) return SPECIAL_MAP[raw.toLowerCase()];
  if (EMAIL_RE.test(raw)) return 'Send email';
  const stripped = raw.replace(/^sid[_-]+/i, '');
  const words = stripped.replace(/[_-]+/g, ' ').replace(/\s+/g, ' ').trim();
  const m = !VERB_RE.test(words) ? /^([a-z0-9][a-z0-9 ]*?)\s+([a-z]+)$/i.exec(words) : null;
  const v = m?.[2]?.toLowerCase() ?? '';
  if (m && SUFFIX_RE.test(v) && !/\b(or|and|to|for|in)$/i.test(m[1])) {
    const verb = v === 'upsert' || v === 'intake' ? 'Stage' : v[0].toUpperCase() + v.slice(1);
    return `${verb} ${m[1].trim().toLowerCase()}`;
  }
  return humanizeTarget(stripped);
}

const cleanScalar = (v: unknown, max = 80): string | null => {
  if (typeof v === 'number' && Number.isFinite(v)) return String(v);
  const s = typeof v === 'string' ? v.replace(/\s+/g, ' ').trim() : '';
  return s.length === 0 || LINK_ID.test(s) ? null : s.slice(0, max);
};

function formatDollars(v: unknown): string | null {
  if (typeof v === 'string' && v.trim().startsWith('$')) return v.trim().slice(0, 40);
  const s = typeof v === 'string' ? v.trim() : '';
  const numStr = /^-?\d[\d,]*(?:\.\d+)?$/.test(s) ? Number(s.replace(/,/g, '')) : Number.NaN;
  const n = typeof v === 'number' ? v : numStr;
  if (!Number.isFinite(n)) return null;
  const cents = n.toFixed(2).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  return Number.isInteger(n) ? `$${n.toLocaleString('en-US')}` : `$${cents}`;
}

const pickText = (a: Record<string, unknown>, ks: readonly string[]) =>
  ks.map((k) => cleanScalar(a[k])).find((v): v is string => v !== null) ?? null;
const pickMoney = (a: Record<string, unknown>) =>
  MONEY_KEYS.map((k) => formatDollars(a[k])).find((v): v is string => v !== null) ?? null;

function describeAction(action: TaskActionV1, titleMode: boolean): string {
  const args = action.args ?? {};
  if (EMAIL_RE.test(action.target.trim())) {
    const [r, s] = [pickText(args, EMAIL_KEYS), pickText(args, ['subject', 'title'])];
    if (titleMode) return r ? `Send email to ${r}` : s ? `Send email: ${s}` : 'Send email';
    if (r && s) return `Send email to ${r} ("${s}")`;
    return r ? `Send email to ${r}` : s ? `Send email "${s}"` : 'Send email once approved';
  }
  const base = humanizeActionBase(action.target);
  const lbl = pickText(args, titleMode ? LABEL_KEYS : LABEL_KEYS.slice(0, -1));
  const amt = pickMoney(args);
  const tag = lbl ? (titleMode ? `: ${lbl}` : ` "${lbl}"`) : '';
  const cash = amt ? (lbl || !titleMode ? ` (${amt})` : `: ${amt}`) : '';
  return tag || cash ? `${base}${tag}${cash}` : titleMode ? base : `${base} once approved`;
}

export const buildWorkItemTitle = (a: TaskActionV1): string =>
  describeAction(a, true).slice(0, MAX_TITLE);

export function extractSummaryFields(action: TaskActionV1): Record<string, string> {
  const [args, out, seen] = [action.args ?? {}, {} as Record<string, string>, new Set<string>()];
  for (const k of SUMMARY_KEYS) {
    if (Object.keys(out).length >= MAX_RECORD_REFS) break;
    const norm = k.replace(/([A-Z])/g, '_$1').toLowerCase();
    const val = (MONEY_KEYS.includes(k) && formatDollars(args[k])) || cleanScalar(args[k], 120);
    if (val && !seen.has(norm) && seen.add(norm)) out[k] = val;
  }
  return out;
}

const resolveIntent = (a: TaskActionV1): string =>
  a.intent.trim() && !GENERIC_RE.test(a.intent.trim()) ? a.intent.trim() : describeAction(a, false);

export function extractRecordRefs(action: TaskActionV1): Record<string, string> {
  const out: Record<string, string> = {};
  for (const src of [action.groundingRefs ?? {}, action.args]) {
    for (const [k, v] of Object.entries(src)) {
      if (Object.keys(out).length >= MAX_RECORD_REFS) return out;
      if (typeof v === 'string' && v.trim() && /(^id$|Id$|_id$)/.test(k) && out[k] === undefined) {
        out[k] = v.trim().slice(0, 120);
      }
    }
  }
  return out;
}

export function buildWorkItemDescription(
  action: TaskActionV1,
  userMessage: string,
  proposer?: StagedProposer,
  previewLine?: string,
): string {
  const recordLine = formatWorkItemRecordLine(action);
  const ask = userMessage.trim().slice(0, MAX_USER_MESSAGE);
  const parts = [
    resolveIntent(action),
    ...(recordLine ? [recordLine] : []),
    ask.length > 0
      ? `${proposer?.askLabel ?? 'Asked in chat'}: "${ask}"`
      : `${proposer?.askLabel ?? 'Asked in chat'}: (no message text captured)`,
    ...(previewLine ? [previewLine] : []),
    `${proposer?.stagedLine ?? 'Phil staged this from a chat turn.'} Nothing has run, and nothing runs until you approve it.`,
  ];
  return parts.join('\n').slice(0, MAX_DESCRIPTION);
}

const LINK_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** A uuid the turn already has. Anything else is null, never an invented id. */
const linkId = (v: string | null | undefined): string | null =>
  typeof v === 'string' && LINK_ID.test(v.trim()) ? v.trim() : null;

/**
 * Map a staged `TaskActionV1` onto a `phil_work_items` insert. PURE. Returns null when
 * the action is not approval-worthy or the org is not verified.
 *
 * FIELD MAP (every column, including the ones with no source):
 *   nonprofit_id   <- the membership-verified `capabilityContext.nonprofitId`.
 *   assistant_key  <- the constant 'phil'.
 *   conversation_id-> ctx.conversationId when it is a uuid, else NULL. The bridge
 *                     does not invent a conversation. The user message stays in
 *                     description and trace.userMessage either way.
 *   task_id        -> ctx.taskId when it is a uuid, else NULL. The bridge does not
 *                     create a phil_tasks row.
 *   capability_key <- `action.target` (the world-model capability name).
 *   title          <- the humanized target.
 *   description    <- intent + record refs + the ask (see buildWorkItemDescription).
 *   status         <- 'pending_approval' (the only status this bridge ever writes).
 *   priority       <- 'normal'. NO SOURCE: `TaskActionV1` carries no urgency signal,
 *                     and inferring one from prose would be a guess.
 *   draft_action   <- the staged action verbatim, marked NOT executable (see the
 *                     module docblock for why this is not the resolver's shape).
 *                     With PHIL_ACTION_PREVIEW_ENABLED on it also carries
 *                     `preview` (T694, sandboxPreview.ts), and the description
 *                     gains one "Preview:" line. Flag off adds neither.
 *   approval_route <- the provenance of the proposal (plus `proposer` when an
 *                     outside agent staged it); `recordStagedWorkItem` then
 *                     merges the resolved route onto it (approverTeamMemberId,
 *                     via, window) when the org has one (T408).
 *   escalation_at  <- set by `recordStagedWorkItem` when the route names a person;
 *                     absent otherwise, so the tier floor alone decides.
 *   trace          <- dedupe key + risk + intent + the ask + the record refs.
 *   requested_by   <- `capabilityContext.userId` (the acting user), null when anonymous.
 *   assigned_to    -> NULL. NO SOURCE: the inbox routes by approver ROLE, not assignee.
 *   approved_by / approved_at / executed_at / rejected_at / resolution_note
 *                  -> NULL. Decision fields. Writing any of them here would be the
 *                     bridge deciding on the human's behalf.
 *   id / created_at / updated_at / entity_version -> database defaults and triggers.
 */
export function buildStagedWorkItemRow(
  action: TaskActionV1,
  ctx: WorkItemBridgeContext,
): StagedWorkItemRow | null {
  const nonprofitId = isApprovalWorthy(action)
    ? (ctx.capabilityContext.nonprofitId?.trim() ?? '')
    : '';
  if (nonprofitId.length === 0) return null;
  const records = extractRecordRefs(action);
  const groupKey = ctx.groupKey?.trim().slice(0, MAX_TITLE) ?? '';
  const group = groupKey.length > 0 ? { groupKey } : {};
  const preview = previewAttachment(action, ctx.previewSnapshot, ctx.env);
  const draftAction = buildDraftAction(action, nonprofitId);
  const clock = ctx.observedClock;
  const observed_clock = typeof clock === 'number' && Number.isFinite(clock) ? clock : null;
  const msg = ctx.userMessage;
  const description = buildWorkItemDescription(action, msg, ctx.proposer, preview?.line);
  const executor = resolveWorkItemExecutor(action.target) ?? 'unwired';
  const proposer = ctx.proposer?.record ? { proposer: { ...ctx.proposer.record } } : {};
  const origin = ctx.proposer?.origin;
  return {
    nonprofit_id: nonprofitId,
    assistant_key: ASSISTANT_KEY,
    conversation_id: linkId(ctx.conversationId),
    task_id: linkId(ctx.taskId),
    capability_key: action.target,
    title: buildWorkItemTitle(action),
    description,
    status: 'pending_approval',
    priority: 'normal',
    draft_action: preview ? { ...draftAction, preview: preview.draft } : draftAction,
    approval_route: {
      // WAVE4-COMPAT: flip to 'phil_chat' in W4-C1 alongside philv3-work-item-bridge.test.ts
      origin: origin ?? 'phil_v3_chat',
      mode: 'human_approval_required',
      executor,
      ...proposer,
      ...group,
    },
    trace: {
      origin: origin ?? 'phil_aware_loop',
      dedupeKey: stagedActionDedupeKey(nonprofitId, action),
      actionKind: action.actionKind,
      risk: action.risk,
      stepIndex: action.stepIndex,
      intent: action.intent.trim().slice(0, MAX_TITLE),
      userMessage: msg.trim().slice(0, MAX_USER_MESSAGE),
      records,
      stagedAt: new Date().toISOString(),
      ...group,
    },
    requested_by: ctx.capabilityContext.userId,
    observed_clock,
  };
}

/** The string `id` off a row the narrow client types as `unknown`; '' when absent. */
const rowIdOf = (r: unknown): string =>
  r && typeof r === 'object' && typeof (r as { id?: unknown }).id === 'string'
    ? (r as { id: string }).id
    : '';

type KeyedRowResult = { id: string; exists: boolean } | { error: string } | null;
export async function keyedRowFor(
  ctx: WorkItemBridgeContext,
  nonprofitId: string,
): Promise<KeyedRowResult> {
  const key = ctx.stepKey?.trim();
  if (!key) return null;
  const id = await uuidFromKey(key);
  const found = await ctx.capabilityContext.db
    .from('phil_work_items')
    .select('id')
    .eq('id', id)
    .eq('nonprofit_id', nonprofitId)
    .limit(1);
  if (found.error) return { error: 'keyed_read_failed' };
  return { id, exists: Array.isArray(found.data) && found.data.length > 0 };
}

export const isUniqueViolation = (e: unknown): boolean =>
  (e as { code?: unknown } | null)?.code === '23505';

export async function recordStagedWorkItem(
  a: TaskActionV1,
  ctx: WorkItemBridgeContext,
): Promise<WorkItemBridgeOutcome> {
  if (!isApprovalWorthy(a)) return { status: 'skipped', reason: 'not_committing' };
  const row = buildStagedWorkItemRow(a, ctx);
  if (!row) return { status: 'skipped', reason: 'no_org' };
  const dedupeKey = String((row.trace as { dedupeKey: string }).dedupeKey);
  // The route, when the org has one (T408). Merged onto the provenance the row
  // already carries; an unrouted org changes nothing about the row.
  const routed = await resolveStagedRoute(ctx, row.nonprofit_id, row.capability_key, new Date());
  if (routed) {
    row.approval_route = { ...row.approval_route, ...routed.approvalRoute };
    row.escalation_at = routed.escalationAt;
  }
  try {
    const keyed = await keyedRowFor(ctx, row.nonprofit_id);
    if (keyed && 'error' in keyed) return { status: 'failed', reason: keyed.error };
    // The first receipt of this same step: report it as this step's row, as a replay would.
    if (keyed?.exists) return { status: 'queued', workItemId: keyed.id, dedupeKey };
    if (keyed) row.id = keyed.id;
    const existing = await ctx.capabilityContext.db
      .from('phil_work_items')
      .select('id')
      .eq('nonprofit_id', row.nonprofit_id)
      .eq('capability_key', row.capability_key)
      .eq('status', 'pending_approval')
      .contains('trace', { dedupeKey })
      .limit(1);
    if (existing.error) return { status: 'failed', reason: 'dedupe_read_failed' };
    const foundId = rowIdOf(Array.isArray(existing.data) ? existing.data[0] : null);
    if (foundId.length > 0) return { status: 'duplicate', workItemId: foundId, dedupeKey };

    const inserted = await ctx.capabilityContext.db
      .from('phil_work_items')
      .insert(row)
      .select('id')
      .single();
    if (inserted.error) {
      if (row.id && isUniqueViolation(inserted.error)) {
        return { status: 'queued', workItemId: row.id, dedupeKey };
      }
      return { status: 'failed', reason: 'insert_failed' };
    }
    const id = rowIdOf(inserted.data);
    if (id.length === 0) return { status: 'failed', reason: 'insert_returned_no_id' };
    return { status: 'queued', workItemId: id, dedupeKey };
  } catch {
    // A bridge failure must never break a chat turn.
    return { status: 'failed', reason: 'unexpected_error' };
  }
}
