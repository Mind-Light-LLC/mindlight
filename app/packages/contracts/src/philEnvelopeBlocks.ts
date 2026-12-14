/**
 * Canonical Phil card and typed-block render contracts shared across the web
 * application and Deno Edge functions.
 *
 * Rendering any block or card executes nothing: actions on cards carry LAM
 * TaskActionV1 steps that route through the governed runner. No any.
 */

import type { TaskActionV1 } from './lamSchema.ts';
import type { PhilCitation } from './philCitation.ts';

/** One input field of a form-style PhilCard. */
export interface PhilCardField {
  key: string;
  label: string;
  type: 'text' | 'textarea' | 'number' | 'date' | 'select' | 'checkbox';
  value?: string | number | boolean | null;
  required?: boolean;
  options?: string[];
}

/** Generic extensible artifact card rendered by the client card registry. */
export interface PhilCard {
  id: string;
  kind: string;
  title: string;
  summary?: string;
  fields?: PhilCardField[];
  actions?: TaskActionV1[];
  data?: Record<string, unknown>;
  citations?: PhilCitation[];
}

/** Closed set of typed block kinds carried on the ordered message.blocks stream. */
export type PhilBlockKind =
  | 'prose'
  | 'metric'
  | 'table'
  | 'callout'
  | 'card'
  | 'document'
  | 'surface'
  | 'setup_step'
  | 'tool_inventory'
  | 'entity_chip'
  | 'background_task'
  | 'activity';

/** Markdown prose block rendered via the sanitized text renderer. */
export interface PhilProseBlock {
  kind: 'prose';
  markdown: string;
  citations?: PhilCitation[];
}

/** Optional pillar accent tint carried on metric and table blocks. */
export type PhilBlockAccent = 'financials' | 'donors' | 'grants' | 'programs';

/** Single KPI or metric stat with a pre-formatted display string. */
export interface PhilMetricBlock {
  kind: 'metric';
  label: string;
  value: string;
  unit?: string;
  delta?: string;
  deltaDirection?: 'up' | 'down' | 'flat';
  caption?: string;
  accent?: PhilBlockAccent;
  citations?: PhilCitation[];
}

/** Bounded data table normalized to column count before render. */
export interface PhilTableBlock {
  kind: 'table';
  caption?: string;
  columns: string[];
  rows: string[][];
  accent?: PhilBlockAccent;
  citations?: PhilCitation[];
}

/**
 * Callout tone. `block` marks an act only a person may do (Phil never refunds or
 * moves money); it names who can, where, and why instead of offering the act.
 * Older clients render an unknown tone as `info`.
 */
export type PhilCalloutTone = 'tip' | 'warning' | 'info' | 'block';

/** A person with approval rights for the act a `block` callout refuses, named so Phil can hand off. */
export interface PhilCalloutPerson {
  name: string;
  /** Their role in the org, for example `Finance director`. */
  role?: string;
  profileId?: string;
}

/** Tip, warning, info, or human-only (`block`) callout block. */
export interface PhilCalloutBlock {
  kind: 'callout';
  tone: PhilCalloutTone;
  title?: string;
  body: string;
  /** People who can do the act themselves (`block` tone), by name and role. */
  who?: PhilCalloutPerson[];
  /** Where the act is done, for example `in Stripe`. */
  where?: string;
  /** Machine reason for the refusal, for example `refund_gift`. */
  reasonCode?: string;
  citations?: PhilCitation[];
}

/** Generated long-form markdown document block (board report, LOI, grant narrative). */
export interface PhilDocumentBlock {
  kind: 'document';
  title: string;
  format: 'markdown';
  body: string;
  downloadName?: string;
  citations?: PhilCitation[];
}

/** Composed workspace surface validated client-side against the trusted component catalog. */
export interface PhilSurfaceBlock {
  kind: 'surface';
  title?: string;
  surface: Record<string, unknown>;
  citations?: PhilCitation[];
}

/** Credential or owner handoff card in guided workspace setup. */
export interface PhilSetupStepBlock {
  kind: 'setup_step';
  stepKey: string;
  ask: string;
  why?: string;
  cost: 'derived' | 'owner_knowledge' | 'credential';
  actionLabel: string;
  provider?: string;
  citations?: PhilCitation[];
}

/** Single tool option offered on a multi-select tool_inventory block. */
export interface PhilToolInventoryOption {
  key: string;
  label: string;
}

/** Multi-select tool inventory reply block in guided setup. */
export interface PhilToolInventoryBlock {
  kind: 'tool_inventory';
  stepKey: string;
  ask: string;
  why?: string;
  options: PhilToolInventoryOption[];
  actionLabel: string;
  noneLabel?: string;
  citations?: PhilCitation[];
}

/** Card block wrapping an existing PhilCard. */
export interface PhilCardBlock {
  kind: 'card';
  card: PhilCard;
}

/**
 * Where a person asked to hear that a background task ended: the Phil notice channel names.
 * The inbox always gets it; any other choice makes the end notice worth a push.
 */
export type PhilBackgroundTaskChannel = 'inbox' | 'imessage' | 'sms' | 'email';

/**
 * A long task Phil proposes to run after the chat closes. Rendering it starts nothing: the
 * person's Start click is the confirmation, and `taskId` appears only once a task row exists.
 */
export interface PhilBackgroundTaskBlock {
  kind: 'background_task';
  title: string;
  /** Machine kind of the task: `workspace`, `import`, `report` or `research`. */
  taskKind: string;
  /** The planned steps, in order, as the person reads them before Start. */
  steps: string[];
  estimatedMinutes: number;
  notifyChannels: PhilBackgroundTaskChannel[];
  /** What Phil will do, in the words the person reviewed before Start. */
  instructions?: string;
  /** Closed set of action kinds the task may stage for review. */
  allowedActions?: string[];
  taskId?: string;
  citations?: PhilCitation[];
}

/** The teammate an activity block describes. Phil may use teammates' real names. */
export interface PhilActivityPerson {
  name: string;
  role?: string;
  /** Up to three letters for the avatar, for example `MR`. */
  initials?: string;
  profileId?: string;
}

/** The window an activity block covers, stated so the reader knows what "this week" meant. */
export interface PhilActivitySpan {
  label: string;
  /** ISO 8601 start of the window. */
  since?: string;
  /** ISO 8601 end of the window. */
  until?: string;
}

/** One changed field of an activity item, before and after. */
export interface PhilActivityChange {
  field: string;
  before?: string | null;
  after?: string | null;
}

/** The record an activity item touched, so the row can open it. */
export interface PhilActivityRecordRef {
  /** Entity type, for example `grant_application`. */
  entityType: string;
  entityId: string;
  /** Id of the audit or governance row the item was read from. */
  sourceRowId?: string;
  label?: string;
}

/** One thing a teammate (or Phil for them) did: what changed, where, and when. */
export interface PhilActivityItem {
  /** ISO 8601 time it happened. */
  at: string;
  /** What they did, for example `edited` or `approved`. */
  verb: string;
  /** What they did it to, for example `Hartwell application budget narrative`. */
  object: string;
  /** Workspace it happened in, for example `grants`. */
  workspace?: string;
  note?: string;
  /** `phil` when Phil did it on the person's behalf ("Phil, for Maria"). */
  by?: 'person' | 'phil';
  changes?: PhilActivityChange[];
  record?: PhilActivityRecordRef;
}

/**
 * What one teammate did over a window, built from tool data (never written by
 * the model). Rendering it changes nothing.
 */
export interface PhilActivityBlock {
  kind: 'activity';
  person: PhilActivityPerson;
  span?: PhilActivitySpan;
  items: PhilActivityItem[];
  footnote?: string;
  citations?: PhilCitation[];
}

/** Discriminated entry in the ordered message.blocks render stream. */
export type PhilBlock =
  | PhilProseBlock
  | PhilMetricBlock
  | PhilTableBlock
  | PhilCalloutBlock
  | PhilCardBlock
  | PhilDocumentBlock
  | PhilSurfaceBlock
  | PhilSetupStepBlock
  | PhilToolInventoryBlock
  | PhilBackgroundTaskBlock
  | PhilActivityBlock;

// Temporary bridge aliases for Wave 4 edge _shared/philV3 migration.
export type PhilV3CardField = PhilCardField;
export type PhilV3Card = PhilCard;
export type PhilV3BlockKind = PhilBlockKind;
export type PhilV3ProseBlock = PhilProseBlock;
export type PhilV3BlockAccent = PhilBlockAccent;
export type PhilV3MetricBlock = PhilMetricBlock;
export type PhilV3TableBlock = PhilTableBlock;
export type PhilV3CalloutTone = PhilCalloutTone;
export type PhilV3CalloutPerson = PhilCalloutPerson;
export type PhilV3CalloutBlock = PhilCalloutBlock;
export type PhilV3DocumentBlock = PhilDocumentBlock;
export type PhilV3SurfaceBlock = PhilSurfaceBlock;
export type PhilV3SetupStepBlock = PhilSetupStepBlock;
export type PhilV3ToolInventoryOption = PhilToolInventoryOption;
export type PhilV3ToolInventoryBlock = PhilToolInventoryBlock;
export type PhilV3CardBlock = PhilCardBlock;
export type PhilV3BackgroundTaskChannel = PhilBackgroundTaskChannel;
export type PhilV3BackgroundTaskBlock = PhilBackgroundTaskBlock;
export type PhilV3ActivityPerson = PhilActivityPerson;
export type PhilV3ActivitySpan = PhilActivitySpan;
export type PhilV3ActivityChange = PhilActivityChange;
export type PhilV3ActivityRecordRef = PhilActivityRecordRef;
export type PhilV3ActivityItem = PhilActivityItem;
export type PhilV3ActivityBlock = PhilActivityBlock;
export type PhilV3Block = PhilBlock;
