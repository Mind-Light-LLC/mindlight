/**
 * Typed descriptors and deterministic archetype inference for Phil composable
 * schema cards across Grants, Financials, Donors, Programs, Settings, and the
 * D-2026-11-17b safety-net rooms (Cases, Verification, Auditing).
 *
 * Pure module: no I/O, no DB, no `any`, no em dashes.
 */

import { semantic, tint, workspaceAccent } from '@styles/palette';
import type { PhilCard, PhilCardField, PhilCitation } from '@/types/philEnvelope';
import type { TaskActionV1 } from '../../lam';

// prettier-ignore
export const SCHEMA_CARD_ARCHETYPES = ['staged_proposal', 'data_table', 'document_diff', 'connector_setup'] as const;
export type SchemaCardArchetype = (typeof SCHEMA_CARD_ARCHETYPES)[number];

// prettier-ignore
export const SCHEMA_CARD_ROOMS = ['grants', 'financials', 'donors', 'programs', 'settings', 'cases', 'verification', 'auditing'] as const;
export type SchemaCardRoom = (typeof SCHEMA_CARD_ROOMS)[number];

export type SchemaCardFieldValue = string | number | boolean;
export type SchemaCardFieldMap = Record<string, SchemaCardFieldValue>;

export interface SchemaCardTableData {
  columns: string[];
  rows: string[][];
}

export interface SchemaCardDiffData {
  sectionLabel: string;
  beforeText: string;
  afterText: string;
}

export interface SchemaCardConnectorData {
  connectorKey: string;
  connectorLabel: string;
  scopes: string[];
}

export interface PhilSchemaCardModel {
  id: string;
  archetype: SchemaCardArchetype;
  room: SchemaCardRoom | null;
  kind: string;
  title: string;
  summary: string | null;
  fields: PhilCardField[];
  actions: TaskActionV1[];
  citations: PhilCitation[];
  approvalHint: string | null;
  table: SchemaCardTableData | null;
  diff: SchemaCardDiffData | null;
  connector: SchemaCardConnectorData | null;
  rawCard: PhilCard;
}

const ROOM_LABELS: Readonly<Record<SchemaCardRoom, string>> = {
  grants: 'Grants',
  financials: 'Financials',
  donors: 'Donors',
  programs: 'Programs',
  settings: 'Settings',
  cases: 'Cases',
  verification: 'Verification',
  auditing: 'Auditing',
};

const ARCHETYPE_LABELS: Readonly<Record<SchemaCardArchetype, string>> = {
  staged_proposal: 'Staged Proposal',
  data_table: 'Data Table',
  document_diff: 'Document Diff',
  connector_setup: 'Connector Setup',
};

export function isSchemaCardArchetype(value: unknown): value is SchemaCardArchetype {
  return (
    typeof value === 'string' &&
    (SCHEMA_CARD_ARCHETYPES as readonly string[]).includes(value.trim().toLowerCase())
  );
}

export function isSchemaCardRoom(value: unknown): value is SchemaCardRoom {
  return (
    typeof value === 'string' &&
    (SCHEMA_CARD_ROOMS as readonly string[]).includes(value.trim().toLowerCase())
  );
}

export function roomDisplayLabel(room: SchemaCardRoom): string {
  return ROOM_LABELS[room];
}

export function archetypeDisplayLabel(archetype: SchemaCardArchetype): string {
  return ARCHETYPE_LABELS[archetype];
}

export interface RoomAccentPalette {
  accent: string;
  soft: string;
  border: string;
}

const ROOM_ACCENT_HEX_MAP: Readonly<Record<string, string>> = {
  grants: workspaceAccent.grants,
  financials: workspaceAccent.financials,
  donors: workspaceAccent.donors,
  programs: semantic.info,
  cases: semantic.info,
  verification: workspaceAccent.verification,
  auditing: workspaceAccent.verification,
  campaigns: workspaceAccent.campaigns,
  events: workspaceAccent.events,
  volunteers: workspaceAccent.volunteers,
  team: workspaceAccent.team,
  map: workspaceAccent.map,
  home: workspaceAccent.home,
  settings: workspaceAccent.settings,
  phil: workspaceAccent.phil,
};

/** Resolve the canonical `@styles/palette` accent hex for a schema-card room, falling back to Phil gold. */
export function resolveRoomAccentHex(room: SchemaCardRoom | string | null | undefined): string {
  if (typeof room !== 'string') return workspaceAccent.phil;
  const key = room.trim().toLowerCase();
  return ROOM_ACCENT_HEX_MAP[key] ?? workspaceAccent.phil;
}

/** Resolve accent, soft tint (12%), and border tint (28%) for a schema-card room. */
export function roomAccentPalette(
  room: SchemaCardRoom | string | null | undefined,
): RoomAccentPalette {
  const accent = resolveRoomAccentHex(room);
  return {
    accent,
    soft: tint(accent, 0.12),
    border: tint(accent, 0.28),
  };
}

export function inferSchemaCardRoom(card: PhilCard): SchemaCardRoom | null {
  const dataRoom = card.data?.room;
  if (typeof dataRoom === 'string') {
    const norm = dataRoom.trim().toLowerCase();
    if (isSchemaCardRoom(norm)) return norm;
  }
  for (const action of card.actions ?? []) {
    if (!action || typeof action !== 'object') continue;
    const argsRoom = (action.args as Record<string, unknown> | undefined)?.room;
    if (typeof argsRoom === 'string') {
      const norm = argsRoom.trim().toLowerCase();
      if (isSchemaCardRoom(norm)) return norm;
    }
    if (action.actionKind === 'navigate' && typeof action.target === 'string') {
      const root = action.target.trim().toLowerCase().split(':')[0] ?? '';
      if (isSchemaCardRoom(root)) return root;
    }
  }
  return null;
}

export function inferSchemaCardArchetype(card: PhilCard): SchemaCardArchetype {
  const explicit = card.data?.schemaArchetype ?? card.data?.archetype;
  if (typeof explicit === 'string') {
    const norm = explicit.trim().toLowerCase();
    if (isSchemaCardArchetype(norm)) return norm;
  }
  const kindNorm = card.kind.trim().toLowerCase();
  if (isSchemaCardArchetype(kindNorm)) return kindNorm;
  if (Array.isArray(card.data?.columns) || Array.isArray(card.data?.rows) || kindNorm === 'table') {
    return 'data_table';
  }
  if (
    typeof card.data?.beforeText === 'string' ||
    typeof card.data?.afterText === 'string' ||
    kindNorm === 'draft'
  ) {
    return 'document_diff';
  }
  const navTargetsIntegrations = (card.actions ?? []).some(
    (a) => a.actionKind === 'navigate' && a.target === 'settings:integrations',
  );
  if (
    typeof card.data?.connectorKey === 'string' ||
    typeof card.data?.connectorLabel === 'string' ||
    (kindNorm === 'cta' && navTargetsIntegrations)
  ) {
    return 'connector_setup';
  }
  return 'staged_proposal';
}

export function buildInitialFieldValues(model: PhilSchemaCardModel): SchemaCardFieldMap {
  const values: SchemaCardFieldMap = {};
  for (const field of model.fields) {
    if (field.type === 'checkbox') values[field.key] = field.value === true;
    else if (field.type === 'number' && typeof field.value === 'number')
      values[field.key] = field.value;
    else values[field.key] = field.value == null ? '' : String(field.value);
  }
  if (model.diff && values.afterText === undefined) {
    values.afterText = model.diff.afterText;
  }
  return values;
}

function readStringArray(raw: unknown): string[] {
  return Array.isArray(raw)
    ? raw
        .filter((v): v is string => typeof v === 'string' && v.trim().length > 0)
        .map((v) => v.trim())
    : [];
}

export function toPhilSchemaCardModel(card: PhilCard): PhilSchemaCardModel {
  const archetype = inferSchemaCardArchetype(card);
  const room = inferSchemaCardRoom(card);
  const data = card.data ?? {};
  const columns = readStringArray(data.columns);
  const rows = Array.isArray(data.rows)
    ? data.rows
        .filter(Array.isArray)
        .map((r) => r.map((cell) => (cell == null ? '' : String(cell))))
    : [];
  const table: SchemaCardTableData | null =
    archetype === 'data_table' || columns.length > 0 || rows.length > 0 ? { columns, rows } : null;

  const beforeText = typeof data.beforeText === 'string' ? data.beforeText : '';
  const afterField = (card.fields ?? []).find((f) => f.key === 'afterText');
  const afterText =
    typeof data.afterText === 'string'
      ? data.afterText
      : typeof afterField?.value === 'string'
        ? afterField.value
        : '';
  const sectionLabel =
    typeof data.sectionLabel === 'string' && data.sectionLabel.trim().length > 0
      ? data.sectionLabel.trim()
      : 'Proposed text';
  const diff: SchemaCardDiffData | null =
    archetype === 'document_diff' || beforeText.length > 0 || afterText.length > 0
      ? { sectionLabel, beforeText, afterText }
      : null;

  const connectorKey = typeof data.connectorKey === 'string' ? data.connectorKey.trim() : '';
  const connectorLabel =
    typeof data.connectorLabel === 'string' && data.connectorLabel.trim().length > 0
      ? data.connectorLabel.trim()
      : connectorKey;
  const scopes = readStringArray(data.scopes);
  const connector: SchemaCardConnectorData | null =
    archetype === 'connector_setup' || connectorKey.length > 0 || connectorLabel.length > 0
      ? { connectorKey, connectorLabel, scopes }
      : null;

  return {
    id: card.id,
    archetype,
    room,
    kind: card.kind,
    title: card.title,
    summary: typeof card.summary === 'string' && card.summary.trim() ? card.summary.trim() : null,
    fields: Array.isArray(card.fields) ? card.fields : [],
    actions: Array.isArray(card.actions) ? card.actions : [],
    citations: Array.isArray(card.citations) ? card.citations : [],
    approvalHint:
      typeof data.approvalHint === 'string' && data.approvalHint.trim()
        ? data.approvalHint.trim()
        : null,
    table,
    diff,
    connector,
    rawCard: card,
  };
}
