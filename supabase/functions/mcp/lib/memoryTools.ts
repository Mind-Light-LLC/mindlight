/**
 * MCP memory bridge capabilities (`recall_org_memory` and `propose_org_memory`).
 *
 * Gives outside MCP agents (Claude Desktop, ChatGPT, Cursor, custom org agents)
 * governed read + stage access to the nonprofit's shared organizational memory:
 *   - `recall_org_memory`: read-only lookup over active organization-scoped
 *     `phil_memory_entries` rows (`scope = 'organization'`,
 *     `visibility = 'organization'`, `status = 'active'`, `valid_to IS NULL`).
 *     Never returns personal/private memories or donor PII, strips legacy
 *     directory scraper noise, and attaches provenance (`updatedByName`,
 *     `channel`, `updatedAt`, `supersedesId`) plus a receipt.
 *   - `propose_org_memory`: stage-only write capability (`mcp:stage`) that
 *     validates a proposed organizational fact, records a `status = 'candidate'`
 *     memory row for 1-click review in `Memory and files`, and stages a
 *     `pending_approval` work item for a named human approver.
 *
 * No `any`. No em dashes.
 */

import { clampLimit } from '../../_shared/world-model/registry/helpers.ts';
import type {
  Capability,
  CapabilityContext,
  CapabilityHandler,
  ParameterDef,
} from '../../_shared/world-model/registry/types.ts';

const ALLOWED_MEMORY_TYPES = ['semantic', 'episodic', 'procedural'] as const;
type AllowedMemoryType = (typeof ALLOWED_MEMORY_TYPES)[number];

const ALLOWED_DOMAIN_TAGS = new Set([
  'grants',
  'finance',
  'programs',
  'compliance',
  'board',
  'operations',
  'general',
  'organization_profile',
  'onboarding',
]);
const ALLOWED_PERSONAL_DOMAIN_TAGS = new Set([
  ...ALLOWED_DOMAIN_TAGS,
  ...'preferences,causes,skills,giving,volunteering,personal'.split(','),
]);
const PERSONAL_LIVE_STATUSES: readonly string[] = ['active', 'approved', 'candidate'];
const MEMORY_COLS =
  'id, profile_id, scope, visibility, status, content, memory_type, domain_tags, confidence, structured_payload, observed_at, updated_at, valid_to, expires_at, supersedes_id';

export interface RecalledOrgMemoryItem {
  id: string;
  content: string;
  memoryType: string;
  domainTags: string[];
  confidence: number;
  updatedAt: string;
  updatedByName: string | null;
  channel: 'imessage' | 'web' | 'mcp' | 'import' | 'system';
  supersedesId: string | null;
}
export type RecalledPersonalMemoryItem = Omit<RecalledOrgMemoryItem, 'updatedByName'> & {
  status: string;
  subject: string | null;
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}
const trimStr = (v: unknown): string => (typeof v === 'string' ? v.trim() : '');

export function sanitizeMcpMemoryContent(raw: string): string {
  if (!raw) return '';
  let text = raw
    .replace(/\(\s*EIN\s+00-?0000000\s*\)/gi, '')
    .replace(/\bEIN\s*:?\s*00-?0000000\b/gi, '');

  const findingsIdx = text.search(/Public web & history findings:\s*#/i);
  if (findingsIdx >= 0) {
    text = text.slice(0, findingsIdx).trim();
  }
  text = text
    .replace(/#\s*[A-Z0-9][A-Z0-9 &.,'()-]{6,}(?:FINANCIAL SUMMARY|NTEE|EIN)[^|]*/g, '')
    .replace(/\(\s*source:\s*(?:www\.)?(?:intellispect|charityindex)[^)]*\)/gi, '')
    .replace(/\bOnly\s+null%\s+goes\s+to\s+programs\b/gi, '')
    .replace(/\s*\|\s*(?=\||$)/g, '')
    .replace(/\s{2,}/g, ' ')
    .trim();
  return text;
}

function resolveMemoryChannel(
  payload: Record<string, unknown>,
): 'imessage' | 'web' | 'mcp' | 'import' | 'system' {
  const ch = typeof payload.channel === 'string' ? payload.channel.toLowerCase() : '';
  const via = typeof payload.recorded_via === 'string' ? payload.recorded_via.toLowerCase() : '';
  if (ch === 'imessage' || via.includes('imessage')) return 'imessage';
  if (ch === 'mcp' || via.includes('mcp')) return 'mcp';
  if (ch === 'import' || via.includes('import')) return 'import';
  if (ch === 'web' || ch === 'workspace' || via.includes('web') || via.includes('workspace')) {
    return 'web';
  }
  return 'system';
}

function matchRow(raw: Record<string, unknown>, args: Record<string, unknown>) {
  if (raw.valid_to !== null && raw.valid_to !== undefined) return null;
  const id = trimStr(raw.id);
  const content = sanitizeMcpMemoryContent(typeof raw.content === 'string' ? raw.content : '');
  const memoryType = trimStr(raw.memory_type) || 'semantic';
  const typeRaw = trimStr(args.memory_type);
  if (!id || !content) return null;
  if ((ALLOWED_MEMORY_TYPES as readonly string[]).includes(typeRaw) && memoryType !== typeRaw)
    return null;
  const domainTags = Array.isArray(raw.domain_tags)
    ? raw.domain_tags.filter((t): t is string => typeof t === 'string')
    : [];
  const tagFilter = trimStr(args.domain_tag).toLowerCase();
  if (tagFilter && !domainTags.some((t) => t.toLowerCase() === tagFilter)) return null;
  const payload = isRecord(raw.structured_payload) ? raw.structured_payload : {};
  const tokens = trimStr(args.query).toLowerCase().split(/\s+/).filter(Boolean);
  const hay = `${content} ${domainTags.join(' ')} ${JSON.stringify(payload)}`.toLowerCase();
  if (tokens.length > 0 && !tokens.every((t) => hay.includes(t))) return null;
  const confidence =
    typeof raw.confidence === 'number' && Number.isFinite(raw.confidence) ? raw.confidence : 0.9;
  const updatedAt = trimStr(raw.updated_at) || trimStr(raw.observed_at) || new Date().toISOString();
  const channel = resolveMemoryChannel(payload);
  const supersedesId = trimStr(raw.supersedes_id) || null;
  return {
    base: { id, content, memoryType, domainTags, confidence, updatedAt, channel, supersedesId },
    payload,
  };
}

export const recallOrgMemoryHandler: CapabilityHandler = async (args, ctx) => {
  if (!ctx.nonprofitId)
    return { ok: false, error: 'Missing organization context for recall_org_memory' };
  const limit = clampLimit(args.limit, 1, 25, 10);
  const { data, error } = await ctx.db
    .from('phil_memory_entries')
    .select(MEMORY_COLS)
    .eq('nonprofit_id', ctx.nonprofitId)
    .eq('scope', 'organization')
    .eq('visibility', 'organization')
    .eq('status', 'active')
    .order('updated_at', { ascending: false })
    .limit(50);
  if (error) return { ok: false, error: error.message || 'Failed to recall organization memories' };
  const memories: RecalledOrgMemoryItem[] = [];
  for (const raw of Array.isArray(data) ? data : []) {
    const m = isRecord(raw) ? matchRow(raw, args) : null;
    if (!m || m.base.domainTags.some((t) => /^donors?$/i.test(t))) continue;
    memories.push({ ...m.base, updatedByName: trimStr(m.payload.updated_by_name) || null });
    if (memories.length >= limit) break;
  }
  const asOf = new Date().toISOString();
  const receipt = { source: 'phil_memory_entries', scope: 'organization', asOf };
  return {
    ok: true,
    data: { nonprofitId: ctx.nonprofitId, count: memories.length, memories, receipt },
    provenance: { source: 'phil_memory_entries', asOf },
  };
};

const personalReceipt = (profileId: string, asOf: string) => ({
  source: 'phil_memory_entries',
  scope: 'user',
  visibility: 'private',
  profileId,
  asOf,
});

export const recallPersonalMemoryHandler: CapabilityHandler = async (args, ctx) => {
  const userId = trimStr(ctx.userId);
  if (!userId)
    return { ok: false, error: 'recall_personal_memory requires an authenticated userId' };
  const limit = clampLimit(args.limit, 1, 25, 10);
  let q = ctx.db
    .from('phil_memory_entries')
    .select(MEMORY_COLS)
    .eq('profile_id', userId)
    .eq('scope', 'user')
    .eq('visibility', 'private');
  if (typeof q.in === 'function') q = q.in('status', [...PERSONAL_LIVE_STATUSES]);
  const { data, error } = await q.order('updated_at', { ascending: false }).limit(50);
  if (error) return { ok: false, error: error.message || 'Failed to recall personal memories' };
  const memories: RecalledPersonalMemoryItem[] = [];
  const nowMs = Date.now();
  for (const raw of Array.isArray(data) ? data : []) {
    if (!isRecord(raw) || raw.profile_id !== userId) continue;
    if (raw.scope !== 'user' || raw.visibility !== 'private') continue;
    const status = trimStr(raw.status);
    if (!PERSONAL_LIVE_STATUSES.includes(status)) continue;
    if (typeof raw.expires_at === 'string' && Date.parse(raw.expires_at) <= nowMs) continue;
    const m = matchRow(raw, args);
    if (!m) continue;
    memories.push({ ...m.base, status, subject: trimStr(m.payload.subject) || null });
    if (memories.length >= limit) break;
  }
  const asOf = new Date().toISOString();
  return {
    ok: true,
    data: { userId, count: memories.length, memories, receipt: personalReceipt(userId, asOf) },
    provenance: { source: 'phil_memory_entries', asOf },
  };
};

async function resolveAnchorOrg(ctx: CapabilityContext, userId: string): Promise<string> {
  if (ctx.nonprofitId?.trim()) return ctx.nonprofitId.trim();
  for (const [t, c, fc, fv] of [
    ['donations', 'nonprofit_id', 'profile_id', userId],
    ['nonprofits', 'id', 'status', 'active'],
  ] as const) {
    try {
      const r = await ctx.db.from(t).select(c).eq(fc, fv).limit(1);
      const val = isRecord(r.data?.[0]) ? trimStr(r.data[0][c]) : '';
      if (val) return val;
    } catch {
      /* minimal mock */
    }
  }
  return 'personal-memory-anchor';
}

type WriteSpec = {
  orgId: string;
  userId?: string;
  content: string;
  tags: string[];
  personal: boolean;
  meta: Record<string, unknown>;
  ref: Record<string, unknown>;
};

async function writeEntry(ctx: CapabilityContext, args: Record<string, unknown>, s: WriteSpec) {
  const iso = new Date().toISOString();
  const supId = trimStr(args.supersedes_id) || null;
  const sup = supId ? { supersedes_id: supId } : {};
  const row: Record<string, unknown> = {
    nonprofit_id: s.orgId,
    ...(s.personal && s.userId ? { profile_id: s.userId, assistant_key: 'phil' } : {}),
    scope: s.personal ? 'user' : 'organization',
    visibility: s.personal ? 'private' : 'organization',
    status: s.personal ? 'active' : 'candidate',
    confidence: s.personal ? 0.9 : 0.85,
    provided_or_inferred: s.personal ? 'provided' : 'inferred',
    memory_type: normalizeProposedMemoryType(args.memory_type),
    content: s.content,
    domain_tags: s.tags,
    structured_payload: { fact: s.content, channel: 'mcp', ...s.meta, ...sup },
    source_refs: [{ ...s.ref, observed_at: iso }],
    ...sup,
    valid_from: iso,
    observed_at: iso,
    recorded_at: iso,
    updated_at: iso,
  };
  const { data, error } = await ctx.db
    .from('phil_memory_entries')
    .insert(row)
    .select('id')
    .limit(1);
  const id = Array.isArray(data) && isRecord(data[0]) ? trimStr(data[0].id) || null : null;
  return { id, error, iso };
}

export const savePersonalMemoryHandler: CapabilityHandler = async (args, ctx) => {
  const userId = trimStr(ctx.userId);
  if (!userId) return { ok: false, error: 'save_personal_memory requires an authenticated userId' };
  const content = sanitizeMcpMemoryContent(trimStr(args.content)).slice(0, 600);
  if (content.length < 4)
    return { ok: false, error: 'content must be at least 4 characters of clear personal memory.' };
  const subject = trimStr(args.subject).slice(0, 80) || 'user:note';
  const orgId = await resolveAnchorOrg(ctx, userId);
  const tags = normalizePersonalDomainTags(args.domain_tags);
  const meta = {
    kind: 'personal_memory',
    subject,
    recorded_via: 'mcp_save_personal_memory',
    updated_by: userId,
  };
  const ref = { kind: 'mcp_personal_memory', actor_id: ctx.actor?.id ?? 'mcp', channel: 'mcp' };
  const { id, error, iso } = await writeEntry(ctx, args, {
    orgId,
    userId,
    content,
    tags,
    personal: true,
    meta,
    ref,
  });
  if (error) return { ok: false, error: error.message || 'Failed to save personal memory' };
  const data = {
    saved: true,
    memoryId: id,
    userId,
    scope: 'user',
    visibility: 'private',
    status: 'active',
    receipt: personalReceipt(userId, iso),
  };
  return { ok: true, data, provenance: { source: 'phil_memory_entries', asOf: iso } };
};

const pStr = (description: string, e?: readonly string[]): ParameterDef => ({
  type: 'string',
  description,
  ...(e ? { enum: [...e] } : {}),
});
const ENUM_TYPE = pStr('Memory layer.', ALLOWED_MEMORY_TYPES);
const READ_PROPS: Record<string, ParameterDef> = {
  query: pStr('Optional keyword filter.'),
  memory_type: ENUM_TYPE,
  domain_tag: pStr('Optional domain tag filter.'),
  limit: { type: 'integer', description: 'Max memories (1-25).', minimum: 1, maximum: 25 },
};
const WRITE_PROPS: Record<string, ParameterDef> = {
  content: pStr('Fact, preference, or rule (4 to 600 chars).'),
  memory_type: ENUM_TYPE,
  domain_tags: { type: 'array', description: 'Optional domain tags.' },
  supersedes_id: pStr('Optional superseded memory UUID.'),
};
const PERSONAL_PROPS = { ...WRITE_PROPS, subject: pStr('Optional topic key (e.g. user:causes).') };

function mkCap(
  name: string,
  mode: 'rw' | 'rp' | 'wp' | 'ww',
  description: string,
  handler: CapabilityHandler,
): Capability {
  const access = mode.startsWith('r') ? 'read' : 'write';
  const scope = mode.endsWith('p') ? 'public' : 'workspace';
  const properties = access === 'read' ? READ_PROPS : mode === 'wp' ? PERSONAL_PROPS : WRITE_PROPS;
  return {
    name,
    description,
    access,
    scope,
    domain: 'strategy',
    input: { type: 'object', properties, required: access === 'read' ? [] : ['content'] },
    output: { type: 'object', description: 'Memory capability result with provenance receipt.' },
    preconditions: { requiredEntities: [], requiresAuth: true },
    handler,
    tags: scope === 'public' ? ['memory', 'personal'] : ['memory', 'governance'],
  };
}

const STAGE_ERR =
  'propose_org_memory is a staged MCP capability and never executes without approval.';
const STAGE_ONLY: CapabilityHandler = () => Promise.resolve({ ok: false, error: STAGE_ERR });
const ORG_DESC =
  "Recall the organization's shared memory facts, playbooks, and notes. Never returns private or donor data.";
const PERS_R_DESC =
  'Recall the signed-in person own private Mind Light memories across iMessage, Web, and MCP.';
const PERS_W_DESC =
  'Save a private personal memory preference, cause interest, skill, or note to the signed-in person profile.';
const STAGE_DESC =
  "Propose a shared organizational memory fact for the nonprofit's record (stages Pending review).";

export const recallOrgMemoryCapability = mkCap(
  'recall_org_memory',
  'rw',
  ORG_DESC,
  recallOrgMemoryHandler,
);
export const recallPersonalMemoryCapability = mkCap(
  'recall_personal_memory',
  'rp',
  PERS_R_DESC,
  recallPersonalMemoryHandler,
);
export const savePersonalMemoryCapability = mkCap(
  'save_personal_memory',
  'wp',
  PERS_W_DESC,
  savePersonalMemoryHandler,
);
export const proposeOrgMemoryCapability = mkCap('propose_org_memory', 'ww', STAGE_DESC, STAGE_ONLY);

function normalizeTags(raw: unknown, allowed: ReadonlySet<string>, fallback: string): string[] {
  if (!Array.isArray(raw)) return [fallback];
  const cleaned = raw
    .filter((i): i is string => typeof i === 'string')
    .map((i) => i.trim().toLowerCase())
    .filter((i) => allowed.has(i));
  return cleaned.length > 0 ? [...new Set(cleaned)] : [fallback];
}

export const normalizeProposedDomainTags = (raw: unknown) =>
  normalizeTags(raw, ALLOWED_DOMAIN_TAGS, 'general');
export const normalizePersonalDomainTags = (raw: unknown) =>
  normalizeTags(raw, ALLOWED_PERSONAL_DOMAIN_TAGS, 'personal');
export const normalizeProposedMemoryType = (raw: unknown): AllowedMemoryType =>
  typeof raw === 'string' && (ALLOWED_MEMORY_TYPES as readonly string[]).includes(raw)
    ? (raw as AllowedMemoryType)
    : 'semantic';

export async function recordCandidateOrgMemory(
  ctx: CapabilityContext,
  keyRowId: string,
  client: string | null,
  args: Record<string, unknown>,
  reason: string,
): Promise<string | null> {
  if (!ctx.nonprofitId || typeof ctx.db?.from !== 'function') return null;
  const content = sanitizeMcpMemoryContent(trimStr(args.content)).slice(0, 600);
  if (content.length < 4) return null;
  const cName = client ?? 'Outside agent';
  const tags = normalizeProposedDomainTags(args.domain_tags);
  const meta = {
    recorded_via: 'mcp_propose_org_memory',
    client: cName,
    updated_by: ctx.userId ?? null,
    updated_by_name: `${cName} (MCP)`,
    reason_for_approver: reason,
  };
  const ref = { kind: 'mcp_proposal', key_id: keyRowId, client: cName, reason };
  try {
    const { id, error } = await writeEntry(ctx, args, {
      orgId: ctx.nonprofitId,
      content,
      tags,
      personal: false,
      meta,
      ref,
    });
    return error ? null : id;
  } catch {
    return null;
  }
}

export const MCP_MEMORY_READ_CAPABILITIES: readonly Capability[] = Object.freeze([
  recallOrgMemoryCapability,
  recallPersonalMemoryCapability,
]);
export const MCP_PERSONAL_MEMORY_WRITE_CAPABILITIES: readonly Capability[] = Object.freeze([
  savePersonalMemoryCapability,
]);
export const MCP_MEMORY_STAGE_CAPABILITIES: readonly Capability[] = Object.freeze([
  proposeOrgMemoryCapability,
]);
