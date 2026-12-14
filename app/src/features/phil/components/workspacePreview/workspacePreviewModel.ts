/**
 * The workspace preview card (thread 8, "set up a workspace for our food
 * pantry"): the pure half. It reads the `workspace_preview` card the server
 * projects from a staged `stage_workspace_create` (T23,
 * `_shared/lam/lamTaskActionCardProjection.ts`), holds the person's edits, and
 * builds the reviewed draft Create sends. Nothing here loads data or writes.
 *
 * Product facts only (no model facts):
 *   - who sees the page is one of the three page audiences (T28);
 *   - a card with no data source is shown as "Can't show yet" and is never created;
 *   - open decision #12 default: only the person who asked, or an admin, gets an
 *     enabled Create. Everyone else sees it disabled with the reason. The server
 *     enforces the same rule; this only says so before the click.
 */
import type { PhilV3Card } from '@/types/philV3Envelope';
import type { TaskActionV1 } from '../../lam';

export const WORKSPACE_PREVIEW_CARD_KIND = 'workspace_preview' as const;
export const WORKSPACE_CREATE_TARGET = 'stage_workspace_create' as const;
export const CANNOT_SHOW_LABEL = "Can't show yet";
export const CREATE_RULE_TEXT =
  'Only the person who asked for this workspace, or an admin, can create it.';
export const READ_ONLY_TEXT = 'This thread is read only, so the workspace cannot be created here.';
export const DEFAULT_NOTICE =
  'Nothing is created or copied until you press Create. Your data stays where it is.';
export const TITLE_MAX = 80;
/** Em and en dashes, built from char codes so no source line carries one. */
const LONG_DASHES = new RegExp(`[${String.fromCharCode(0x2014, 0x2013)}]`, 'g');

export const PREVIEW_AUDIENCES = ['team', 'coordinators', 'admins'] as const;
export type PreviewAudience = (typeof PREVIEW_AUDIENCES)[number];

/** One starter card as the person reviews it. `raw` is the server's row, sent back as is. */
export interface PreviewCardRow {
  key: string;
  title: string;
  ready: boolean;
  face: string | null;
  sourceLabel: string;
  reason: string | null;
  raw: Record<string, unknown>;
}

export interface WorkspacePreviewModel {
  cardId: string;
  title: string;
  purpose: string | null;
  colorId: string;
  cards: PreviewCardRow[];
  sources: string[];
  audience: PreviewAudience;
  coordinatorName: string | null;
  requesterUserId: string | null;
  deferred: string[];
  notice: string;
  /** The staged action, to find the approval row the server bridged for it. */
  action: TaskActionV1;
}

export interface PreviewEdits {
  title: string;
  cards: PreviewCardRow[];
  audience: PreviewAudience;
}

type Row = Record<string, unknown>;
const isRecord = (v: unknown): v is Row => typeof v === 'object' && v !== null && !Array.isArray(v);
const str = (v: unknown): string => (typeof v === 'string' ? v.trim() : '');
const strList = (v: unknown): string[] =>
  Array.isArray(v) ? v.map((x) => str(isRecord(x) ? x.label : x)).filter(Boolean) : [];

const humanize = (key: string): string => {
  const words = key.replace(/[._-]+/g, ' ').trim();
  return words ? words.charAt(0).toUpperCase() + words.slice(1) : '';
};

/** A person-typed name: one line, no em or en dashes, bounded. */
export function cleanTitle(raw: string): string {
  return raw.replace(LONG_DASHES, '-').replace(/\s+/g, ' ').trim().slice(0, TITLE_MAX);
}

export const isPreviewAudience = (v: unknown): v is PreviewAudience =>
  typeof v === 'string' && (PREVIEW_AUDIENCES as readonly string[]).includes(v);

function readCard(raw: unknown, index: number): PreviewCardRow | null {
  if (!isRecord(raw)) return null;
  const title = str(raw.title);
  if (!title) return null;
  const ready = raw.status === 'ready' && raw.source !== 'none';
  const dataset = str(raw.dataset);
  const sourceLabel =
    raw.source === 'starter' ? 'Starter card' : dataset ? humanize(dataset) : 'No data source yet';
  return {
    key: `${index}:${str(raw.cardKey) || dataset || title.toLowerCase()}`,
    title,
    ready,
    face: str(raw.face) ? humanize(str(raw.face)) : null,
    sourceLabel,
    reason: str(raw.reason) || null,
    raw,
  };
}

/** The staged workspace action on a card, when the card carries exactly one. */
function stagedAction(card: PhilV3Card): TaskActionV1 | null {
  const actions = Array.isArray(card.actions) ? card.actions : [];
  const staged = actions.filter((a) => str(a?.target) === WORKSPACE_CREATE_TARGET);
  return staged.length === 1 ? (staged[0] ?? null) : null;
}

export function isWorkspacePreviewCard(card: PhilV3Card): boolean {
  return card.kind === WORKSPACE_PREVIEW_CARD_KIND;
}

/** Reads the preview a card shows. Null when it is not a usable workspace preview. */
export function readWorkspacePreview(card: PhilV3Card): WorkspacePreviewModel | null {
  if (!isWorkspacePreviewCard(card) || !isRecord(card.data)) return null;
  const action = stagedAction(card);
  const title = cleanTitle(str(card.title) || str(card.data.title));
  if (!action || !title) return null;
  const data = card.data;
  const access = isRecord(data.access) ? data.access : {};
  const who = isRecord(data.whoCanCreate) ? data.whoCanCreate : {};
  const cards = (Array.isArray(data.cards) ? data.cards : [])
    .map(readCard)
    .filter((c): c is PreviewCardRow => c !== null);
  return {
    cardId: card.id,
    title,
    purpose: str(data.purpose) || null,
    colorId: str(data.colorId) || 'programs',
    cards,
    sources: strList(data.sources),
    audience: isPreviewAudience(access.audience) ? access.audience : 'team',
    coordinatorName: str(access.coordinatorName) || null,
    requesterUserId: str(who.requesterUserId) || null,
    deferred: strList(data.deferred),
    notice: str(data.notice) || DEFAULT_NOTICE,
    action,
  };
}

export function initialEdits(model: WorkspacePreviewModel): PreviewEdits {
  return { title: model.title, cards: model.cards, audience: model.audience };
}

/** Moves one card up (-1) or down (+1). Out of range is a no-op. */
export function moveCard(cards: PreviewCardRow[], key: string, step: -1 | 1): PreviewCardRow[] {
  const from = cards.findIndex((c) => c.key === key);
  const to = from + step;
  if (from < 0 || to < 0 || to >= cards.length) return cards;
  const next = [...cards];
  const [moved] = next.splice(from, 1);
  if (moved) next.splice(to, 0, moved);
  return next;
}

export function removeCard(cards: PreviewCardRow[], key: string): PreviewCardRow[] {
  return cards.filter((c) => c.key !== key);
}

/** What the person changed, in plain words, for the approval record. */
export function editedFieldNames(model: WorkspacePreviewModel, edits: PreviewEdits): string[] {
  const out: string[] = [];
  if (cleanTitle(edits.title) !== model.title) out.push('name');
  const before = model.cards.map((c) => c.key).join('|');
  if (edits.cards.map((c) => c.key).join('|') !== before) out.push('cards');
  if (edits.audience !== model.audience) out.push('who sees it');
  return out;
}

export function resolutionNoteFor(changed: string[]): string {
  return changed.length > 0
    ? `Created from the chat preview. Changed before creating: ${changed.join(', ')}.`
    : 'Created from the chat preview as shown.';
}

/** The reviewed fields Create sends; the server merges them over the staged draft. */
export function buildEditedDraft(edits: PreviewEdits): Record<string, unknown> {
  return {
    title: cleanTitle(edits.title),
    cards: edits.cards.map((c) => c.raw),
    audience: edits.audience,
  };
}

export function audienceLabel(audience: PreviewAudience, coordinatorName: string | null): string {
  if (audience === 'admins') return 'Admins only';
  if (audience === 'coordinators') {
    return coordinatorName ? `Admins and ${coordinatorName}` : 'Admins and the person who runs it';
  }
  return 'Everyone on the team';
}

/** Open decision #12 default: the person who asked, or an admin. */
export function createPermission(input: {
  userId: string | null;
  isAdmin: boolean;
  requesterUserId: string | null;
  allowApply: boolean;
}): { allowed: boolean; reason: string | null } {
  if (!input.allowApply) return { allowed: false, reason: READ_ONLY_TEXT };
  const asker = Boolean(input.userId) && input.userId === input.requesterUserId;
  if (asker || input.isAdmin) return { allowed: true, reason: null };
  return { allowed: false, reason: CREATE_RULE_TEXT };
}
