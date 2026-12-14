/**
 * Universal in-turn workspace card producer (`emit_workspace_card`).
 *
 * Constructs typed, provenance-verified, editable `PhilCard` artifacts across
 * Grants, Financials, Donors, Programs, Settings, and D-2026-11-17b safety-net
 * rooms (Cases, Verification, Auditing). Supports canonical schema archetypes
 * (`staged_proposal`, `data_table`, `document_diff`, `connector_setup`), hard
 * confidentiality refusal (`inspectCardConfidentiality`), and live cite-or-strip.
 *
 * Pure except for awaiting `resolveCitation`. No cross-runtime import. No `any`. No em dashes.
 */

import type { TaskActionV1 } from '../../lam/lamTaskActionTypes.ts';
import { TASK_ACTION_SCHEMA_VERSION } from '../../lam/taskActionVersion.ts';
import { getSurface } from '../../platform/surfaceRegistry.ts';
import { buildCards, type CardProposal } from '../cardBuilder.ts';
import { CARD_FIELD_TYPES } from '../cards.io.ts';
import { isPhilV3Citation, type PhilV3Citation, type PhilV3LedgerTable } from '../citation.ts';
import type { PhilV3Card, PhilV3CardField } from '../envelope.ts';
import type { ResolveCitation } from '../validator.ts';
import { NAVIGATE_USER_TARGETS } from './navigateTool.ts';
import type { SpecialistCardCollector } from './specialistToolsCards.ts';
import type { AgentReadTool, ReadToolResult } from './types.ts';

export const EMIT_WORKSPACE_CARD_TOOL_NAME = 'emit_workspace_card' as const;
export const WORKSPACE_CARD_KINDS = ['form', 'draft', 'summary', 'cta'] as const;
export type WorkspaceCardKind = (typeof WORKSPACE_CARD_KINDS)[number];
// prettier-ignore
export const SCHEMA_CARD_ARCHETYPES = ['staged_proposal', 'data_table', 'document_diff', 'connector_setup'] as const;
export type SchemaCardArchetype = (typeof SCHEMA_CARD_ARCHETYPES)[number];
// prettier-ignore
export const WORKSPACE_CARD_ROOMS = ['grants', 'financials', 'donors', 'programs', 'settings', 'cases', 'verification', 'auditing'] as const;
export type WorkspaceCardRoom = (typeof WORKSPACE_CARD_ROOMS)[number];
// prettier-ignore
export type ConfidentialCardRefusalCode = 'ssn_detected' | 'bank_account_or_routing_detected' | 'confidential_survivor_case_detected';
// prettier-ignore
export type CardConfidentialityResult = { safe: true } | { safe: false; code: ConfidentialCardRefusalCode; reason: string };
export interface CreateEmitWorkspaceCardToolOptions {
  idPrefix: string;
  cardCollector: SpecialistCardCollector;
  resolveCitation?: ResolveCitation;
}

const LEDGER_TABLES = new Set(
  'nonprofit_mission,nonprofit_pillars,nonprofit_aspirations,nonprofit_voice_profile'.split(','),
);
// prettier-ignore
const CITATION_KEYS: Readonly<Record<string, string>> = Object.fromEntries('program:programId,outcome:outcomeId,opportunity:opportunityId,foundation:foundationId,financial:transactionId,transaction:transactionId,donation:donationId,event:eventId,campaign:campaignId,team:memberId,nonprofit:nonprofitId,grant_allocation:allocationId,grant:grantId,grant_application:applicationId,fund:fundId,budget:budgetId,aggregate:read,assertion:assertionId'.split(',').map((p) => p.split(':') as [string, string]));
// prettier-ignore
const ARCHETYPE_KIND: Record<SchemaCardArchetype, WorkspaceCardKind> = { staged_proposal: 'form', data_table: 'summary', document_diff: 'draft', connector_setup: 'cta' };
// prettier-ignore
const FOUR_ROOM_NAV: Record<string, { navTarget: string; label: string; room: WorkspaceCardRoom }> = { cases: { navTarget: 'programs:enrolled', label: 'Cases', room: 'cases' }, auditing: { navTarget: 'grants:audit', label: 'Auditing', room: 'auditing' } };
export const WORKSPACE_CARD_OPEN_TARGETS: readonly string[] = [
  ...new Set([...NAVIGATE_USER_TARGETS, 'cases', 'auditing']),
];
const TEXT_KEYS =
  'title,summary,sectionLabel,beforeText,before,afterText,after,approvalHint,connectorLabel'.split(
    ',',
  );
const DV_RE =
  /\b(?:domestic[\s_-]*violence|intimate[\s_-]*partner[\s_-]*violence|dv[\s_-]*(?:survivor|shelter|case|client|household|intake)|survivor[\s_-]*(?:address|location|shelter|case|name|phone)|safe[\s_-]*house(?:\s*(?:address|location|unit))?|confidential[\s_-]*(?:survivor|case|client|household)|vawa[\s_-]*(?:case|survivor|client|confidential))\b/i;
// prettier-ignore
const SAFETY_RULES: ReadonlyArray<[ConfidentialCardRefusalCode, RegExp, RegExp, string]> = [
  ['ssn_detected', /\b(?:ssn|social[\s_-]*security(?:\s*(?:number|num|no|#))?|itin|taxpayer[\s_-]*id[\s_-]*number)\b/i, /\b(?!000|666|9\d\d)\d{3}[-\s](?!00)\d{2}[-\s](?!0000)\d{4}\b|\b(?:ssn|social\s*security(?:\s*number)?)\s*[:=#-]?\s*\d{4,9}\b/i, 'Social Security Numbers or taxpayer IDs cannot appear or be collected on a card.'],
  ['bank_account_or_routing_detected', /\b(?:bank[\s_-]*account(?:[\s_-]*(?:number|num|no|#))?|account[\s_-]*(?:number|num|no|#)|routing[\s_-]*(?:number|num|no|#)?|aba[\s_-]*routing|iban|swift[\s_-]*code|bank[\s_-]*(?:login|password|credentials)|plaid[\s_-]*access[\s_-]*token)\b/i, /\b(?:routing(?:\s*(?:number|num|no|#))?|aba(?:\s*routing)?)\s*[:=#-]?\s*\d{8,9}\b|\b(?:bank\s*account(?:\s*(?:number|num|no|#))?|account\s*(?:number|num|no|#)|acct\s*(?:number|num|no|#))\s*[:=#-]?\s*[x*\d-]{0,4}\d{6,17}\b|\b[A-Z]{2}\d{2}[A-Z0-9]{11,30}\b/i, 'Raw bank account or routing numbers cannot appear on a card; use income bands only.'],
  ['confidential_survivor_case_detected', DV_RE, DV_RE, 'Domestic-violence and confidential survivor case details cannot appear on a card.'],
];

const clean = (v: unknown, max = 600): string =>
  typeof v === 'string' ? v.trim().slice(0, max) : '';
const trimArr = (raw: unknown, lim: number, max: number): string[] =>
  Array.isArray(raw)
    ? raw
        .map((s) => clean(s, max))
        .filter(Boolean)
        .slice(0, lim)
    : [];
const inSet = <T extends string>(list: readonly T[], val: string): T | null =>
  (list as readonly string[]).includes(val) ? (val as T) : null;

export function inspectCardConfidentiality(
  args: Record<string, unknown>,
): CardConfidentialityResult {
  const flagged = Boolean(
    args.confidential || args.isConfidential || args.restrictedCase || args.domesticViolence,
  );
  if (flagged && args.redacted !== true)
    return { safe: false, code: 'confidential_survivor_case_detected', reason: SAFETY_RULES[2][3] };
  const keys: string[] = [];
  const texts: string[] = [];
  const push = (v: unknown) => {
    if (typeof v === 'string' && v.trim()) texts.push(v);
    else if (typeof v === 'number' && Number.isFinite(v)) texts.push(String(v));
  };
  for (const k of TEXT_KEYS) push(args[k]);
  if (Array.isArray(args.columns)) args.columns.forEach(push);
  if (Array.isArray(args.rows)) for (const r of args.rows) if (Array.isArray(r)) r.forEach(push);
  for (const item of Array.isArray(args.fields) ? args.fields : []) {
    if (!item || typeof item !== 'object') continue;
    const rec = item as Record<string, unknown>;
    if (typeof rec.key === 'string') keys.push(rec.key.replace(/([a-z0-9])([A-Z])/g, '$1 $2'));
    if (typeof rec.label === 'string') keys.push(rec.label.replace(/([a-z0-9])([A-Z])/g, '$1 $2'));
    push(rec.label);
    push(rec.value);
    if (Array.isArray(rec.options)) rec.options.forEach(push);
  }
  for (const [code, keyRe, textRe, reason] of SAFETY_RULES) {
    if (keys.some((k) => keyRe.test(k)) || texts.some((t) => textRe.test(t)))
      return { safe: false, code, reason };
  }
  return { safe: true };
}

export function parseCitationMarker(raw: string): PhilV3Citation | null {
  const t = raw
    .trim()
    .replace(/^\[|\]$/g, '')
    .trim();
  const idx = t.indexOf(':');
  const kind = idx > 0 ? t.slice(0, idx).trim().toLowerCase() : '';
  const rest = idx > 0 ? t.slice(idx + 1).trim() : '';
  if (!kind || !rest) return null;
  if (CITATION_KEYS[kind])
    return { kind, [CITATION_KEYS[kind]]: rest } as unknown as PhilV3Citation;
  if (kind === 'chunk' || kind === 'sector') return { kind, chunkId: rest, score: 1 };
  if (kind === 'past_answer') return { kind: 'past_answer', entryId: rest, score: 1 };
  if (kind !== 'ledger') return null;
  const sub = rest.indexOf(':');
  const tbl = sub > 0 ? rest.slice(0, sub).trim() : '';
  const row = sub > 0 ? rest.slice(sub + 1).trim() : rest;
  const ok = LEDGER_TABLES.has(tbl) && row.length > 0;
  return {
    kind: 'ledger',
    table: (ok ? tbl : 'nonprofit_mission') as PhilV3LedgerTable,
    rowId: ok ? row : rest,
  };
}

function buildOpenSurfaceAction(rawTarget: unknown): {
  target: string | null;
  aliasedRoom: WorkspaceCardRoom | null;
  actions: TaskActionV1[];
} {
  const req = clean(rawTarget, 80).toLowerCase();
  const fb = req ? FOUR_ROOM_NAV[req] : undefined;
  const target =
    fb && NAVIGATE_USER_TARGETS.includes(fb.navTarget)
      ? fb.navTarget
      : inSet(NAVIGATE_USER_TARGETS, req);
  if (!target) return { target: null, aliasedRoom: null, actions: [] };
  const entry = getSurface(target);
  const parent = entry && entry.subTab !== null ? getSurface(entry.tab) : null;
  const label = fb
    ? fb.label
    : !entry
      ? target
      : entry.subTab === null
        ? entry.label
        : parent
          ? `${parent.label}, ${entry.label}`
          : entry.label;
  const stepArgs = fb ? { label: `Open ${label}`, room: fb.room } : { label: `Open ${label}` };
  // prettier-ignore
  const step: TaskActionV1 = { taskActionVersion: TASK_ACTION_SCHEMA_VERSION, stepIndex: 0, intent: `Open ${label}`, actionKind: 'navigate', target, args: stepArgs, risk: 'read_only' };
  return { target, aliasedRoom: fb?.room ?? null, actions: [step] };
}

function coerceFields(raw: unknown): PhilV3CardField[] | undefined {
  if (!Array.isArray(raw)) return undefined;
  const out: PhilV3CardField[] = [];
  for (const item of raw) {
    if (!item || typeof item !== 'object') continue;
    const rec = item as Record<string, unknown>;
    const type = inSet(CARD_FIELD_TYPES, clean(rec.type, 24).toLowerCase()) ?? 'text';
    const f: PhilV3CardField = {
      key: typeof rec.key === 'string' ? rec.key : '',
      label: typeof rec.label === 'string' ? rec.label : '',
      type,
    };
    const v = rec.value;
    if (typeof v === 'string' || typeof v === 'number' || typeof v === 'boolean' || v === null)
      f.value = v;
    if (typeof rec.required === 'boolean') f.required = rec.required;
    if (Array.isArray(rec.options))
      f.options = rec.options.filter((o): o is string => typeof o === 'string');
    out.push(f);
  }
  return out.length > 0 ? out : undefined;
}

// prettier-ignore
function projectArchetype(args: Record<string, unknown>, archetype: SchemaCardArchetype | null, room: WorkspaceCardRoom | null, baseSummary: string | undefined, baseFields: PhilV3CardField[] | undefined) {
  let summary = baseSummary;
  let fields = baseFields;
  const data: Record<string, unknown> = {};
  if (archetype) {
    data.archetype = archetype;
    data.schemaArchetype = archetype;
  }
  if (room) data.room = room;
  if (clean(args.approvalHint, 200)) data.approvalHint = clean(args.approvalHint, 200);
  if (archetype === 'data_table' || Array.isArray(args.columns) || Array.isArray(args.rows)) {
    const columns = trimArr(args.columns, 8, 80);
    const w = Math.max(columns.length, 8);
    const rows = Array.isArray(args.rows) ? args.rows.filter(Array.isArray).slice(0, 20).map((r) => r.slice(0, w).map((c) => (c == null ? '' : String(c).trim().slice(0, 160)))) : [];
    Object.assign(data, { columns, rows });
    if (rows.length > 0 && !summary) summary = `${rows.length} recorded row${rows.length === 1 ? '' : 's'}.`;
  }
  if (archetype === 'document_diff' || typeof (args.beforeText ?? args.before ?? args.afterText ?? args.after) === 'string') {
    const beforeText = clean(args.beforeText ?? args.before, 600);
    const afterText = clean(args.afterText ?? args.after, 600);
    const sectionLabel = clean(args.sectionLabel, 80) || 'Proposed text';
    Object.assign(data, { beforeText, afterText, sectionLabel });
    if (!fields && afterText) fields = [{ key: 'afterText', label: sectionLabel, type: 'textarea', value: afterText }];
    else if (!fields && beforeText && !summary) summary = 'Document revision grounded in cited workspace record.';
  }
  if (archetype === 'connector_setup' || typeof args.connectorKey === 'string') {
    const connectorKey = clean(args.connectorKey, 60).toLowerCase();
    Object.assign(data, { connectorKey, connectorLabel: clean(args.connectorLabel, 80) || connectorKey || 'Integration', scopes: trimArr(args.scopes, 8, 80) });
  }
  return { summary, fields, data: Object.keys(data).length > 0 ? data : undefined };
}

const S = { type: 'string' } as const;
const SA = { type: 'array', items: S } as const;
// prettier-ignore
const SCHEMA_PROPS = {
  archetype: { type: 'string', enum: [...SCHEMA_CARD_ARCHETYPES] }, room: { type: 'string', enum: [...WORKSPACE_CARD_ROOMS] }, kind: { type: 'string', enum: [...WORKSPACE_CARD_KINDS] },
  title: S, summary: S, columns: SA, rows: { type: 'array', items: SA }, sectionLabel: S, beforeText: S, afterText: S, connectorKey: S, connectorLabel: S, scopes: SA, approvalHint: S, citationMarkers: SA,
  openTarget: { type: 'string', enum: [...WORKSPACE_CARD_OPEN_TARGETS] },
  fields: { type: 'array', items: { type: 'object', properties: { key: S, label: S, type: { type: 'string', enum: [...CARD_FIELD_TYPES] }, value: {}, required: { type: 'boolean' }, options: SA }, required: ['key', 'label', 'type'] } },
};

// prettier-ignore
async function runEmitCard(args: Record<string, unknown>, options: CreateEmitWorkspaceCardToolOptions, seq: number): Promise<ReadToolResult> {
  const safety = inspectCardConfidentiality(args);
  if (!safety.safe) return { ok: false, payload: { cardEmitted: false, error: safety.code, reason: safety.reason }, retrieved: [] };
  const archetype = inSet(SCHEMA_CARD_ARCHETYPES, clean(args.archetype, 40).toLowerCase());
  const explicitRoom = inSet(WORKSPACE_CARD_ROOMS, clean(args.room, 40).toLowerCase());
  const kind = inSet(WORKSPACE_CARD_KINDS, clean(args.kind, 40).toLowerCase()) ?? (archetype ? ARCHETYPE_KIND[archetype] : 'summary');
  const rawTarget = args.openTarget !== undefined ? args.openTarget : archetype === 'connector_setup' ? 'settings:integrations' : undefined;
  const { target: openTarget, aliasedRoom, actions } = buildOpenSurfaceAction(rawTarget);
  const room = explicitRoom ?? aliasedRoom;
  const { summary, fields, data } = projectArchetype(args, archetype, room, clean(args.summary, 600) || undefined, coerceFields(args.fields));
  const markers = Array.isArray(args.citationMarkers) ? args.citationMarkers.map((m) => (typeof m === 'string' ? parseCitationMarker(m) : null)) : [];
  const citations = [...markers, ...(Array.isArray(args.citations) ? args.citations : [])].filter((c): c is PhilV3Citation => Boolean(c) && isPhilV3Citation(c));
  const id = `${options.idPrefix}-wcard-${seq}`;
  const proposal: CardProposal = { id, kind, title: clean(args.title, 200) };
  if (summary) proposal.summary = summary;
  if (fields) proposal.fields = fields;
  if (actions.length > 0) proposal.actions = actions;
  if (data) proposal.data = data;
  if (citations.length > 0) proposal.citations = citations;
  const card = (await buildCards([proposal], { idPrefix: id, resolveCitation: options.resolveCitation }))[0];
  if (!card) return { ok: false, payload: { cardEmitted: false, error: 'card_dropped_ungrounded_or_invalid', hint: 'Provide a non-empty `title` and live `citationMarkers` whenever `summary`, rows, diff text, or pre-filled values are set.' }, retrieved: [] };
  const added = options.cardCollector.addCards([card]);
  const fText = (card.fields ?? []).filter((f) => f.value != null && String(f.value).trim()).map((f) => `${f.label}: ${String(f.value)}`).join('; ');
  const rText = Array.isArray(card.data?.rows) ? (card.data.rows as unknown[][]).slice(0, 3).map((r) => (Array.isArray(r) ? r.join(' ') : '')).join('; ') : '';
  const snippet = [card.title, card.summary ?? '', fText, rText].filter(Boolean).join(' | ').slice(0, 280);
  const payload: Record<string, unknown> = { cardEmitted: added > 0, cardId: card.id, kind: card.kind, title: card.title, fieldCount: card.fields?.length ?? 0, citationCount: card.citations?.length ?? 0, openTarget, note: 'This card is shown directly to the user below your reply for editable review and confirmation. Summarize briefly rather than repeating every field.' };
  if (archetype) payload.archetype = archetype;
  if (room) payload.room = room;
  return { ok: true, payload, retrieved: (card.citations ?? []).map((citation) => ({ label: EMIT_WORKSPACE_CARD_TOOL_NAME, snippet, citation })) };
}

export function createEmitWorkspaceCardTool(
  options: CreateEmitWorkspaceCardToolOptions,
): AgentReadTool {
  let sequence = 0;
  return {
    capabilityName: EMIT_WORKSPACE_CARD_TOOL_NAME,
    tool: {
      name: EMIT_WORKSPACE_CARD_TOOL_NAME,
      description:
        'Render a structured, editable workspace card across Grants, Financials, Donors, Programs, Settings, Cases, Verification, and Auditing. Supports archetypes (`staged_proposal`, `data_table`, `document_diff`, `connector_setup`). Factual cards require `citationMarkers`. Raw SSNs, bank/routing numbers, and confidential survivor details are refused.',
      inputSchema: { type: 'object', properties: SCHEMA_PROPS, required: ['title'] },
    },
    run: (args: Record<string, unknown>) => runEmitCard(args, options, (sequence += 1)),
  };
}
