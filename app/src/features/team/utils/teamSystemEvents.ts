// ═══════════════════════════════════════════════════════════════════════════════
// Team chat system events — the "org activity feed" that surfaces inside channels.
//
// A system event is a message with `is_system = true` whose `message_meta.system`
// holds a typed payload. The plain-text `content` is a no-PII human summary so any
// client that does not understand the payload still renders something readable.
//
// PRIVACY: event titles and entity labels must never contain donor PII (names,
// emails, addresses). Use amounts, counts, and neutral descriptors only. Rendered
// org-internally to team members whose RLS already scopes them to the org.
// ═══════════════════════════════════════════════════════════════════════════════

/** Records elsewhere in the platform a chat message can point at. */
export type EntityKind =
  'grant' | 'donation' | 'program' | 'campaign' | 'event' | 'task' | 'member' | 'nonprofit';

export type EntityChip = {
  kind: EntityKind;
  /** Record id, when the chip should deep-link. */
  id?: string;
  /** Short human label, no PII. */
  label: string;
  /** Optional status pill (e.g. "Due Fri", "Submitted"). */
  status?: string;
  /** In-app route to open the record, e.g. `/grants/123`. */
  href?: string;
};

export type SystemEventKind =
  | 'donation_received'
  | 'grant_deadline'
  | 'grant_submitted'
  | 'grant_awarded'
  | 'task_assigned'
  | 'task_completed'
  | 'event_rsvp'
  | 'campaign_milestone'
  | 'member_joined'
  | 'phil_action';

export type SystemEventTone = 'positive' | 'info' | 'warning' | 'neutral';

export type TeamSystemEvent = {
  kind: SystemEventKind;
  /** Short human summary, no PII. Mirrored into the message `content` fallback. */
  title: string;
  /** Optional primary entity this event references. */
  entity?: EntityChip;
  /** ISO timestamp of the underlying event, if different from message time. */
  at?: string;
};

/** Icon key + tone per event kind. Icon keys are mapped to components in the UI. */
export const SYSTEM_EVENT_PRESENTATION: Record<
  SystemEventKind,
  { icon: string; tone: SystemEventTone }
> = {
  donation_received: { icon: 'gift', tone: 'positive' },
  grant_deadline: { icon: 'deadline', tone: 'warning' },
  grant_submitted: { icon: 'send', tone: 'info' },
  grant_awarded: { icon: 'award', tone: 'positive' },
  task_assigned: { icon: 'task', tone: 'info' },
  task_completed: { icon: 'check', tone: 'positive' },
  event_rsvp: { icon: 'ticket', tone: 'info' },
  campaign_milestone: { icon: 'trending', tone: 'positive' },
  member_joined: { icon: 'member', tone: 'info' },
  phil_action: { icon: 'phil', tone: 'neutral' },
};

const KNOWN_EVENT_KINDS = new Set<string>(Object.keys(SYSTEM_EVENT_PRESENTATION));
const KNOWN_ENTITY_KINDS = new Set<EntityKind>([
  'grant',
  'donation',
  'program',
  'campaign',
  'event',
  'task',
  'member',
  'nonprofit',
]);

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export function parseEntityChip(raw: unknown): EntityChip | null {
  if (!isRecord(raw)) return null;
  const { kind, label } = raw;
  if (typeof kind !== 'string' || !KNOWN_ENTITY_KINDS.has(kind as EntityKind)) return null;
  if (typeof label !== 'string' || !label.trim()) return null;
  return {
    kind: kind as EntityKind,
    label: label.trim(),
    id: typeof raw.id === 'string' ? raw.id : undefined,
    status: typeof raw.status === 'string' ? raw.status : undefined,
    href: typeof raw.href === 'string' ? raw.href : undefined,
  };
}

export function parseEntityChips(raw: unknown): EntityChip[] {
  if (!Array.isArray(raw)) return [];
  return raw.map(parseEntityChip).filter((chip): chip is EntityChip => chip !== null);
}

/** Validate an unknown value into a TeamSystemEvent, or null if it is not one. */
export function parseSystemEvent(raw: unknown): TeamSystemEvent | null {
  if (!isRecord(raw)) return null;
  const { kind, title } = raw;
  if (typeof kind !== 'string' || !KNOWN_EVENT_KINDS.has(kind)) return null;
  if (typeof title !== 'string' || !title.trim()) return null;
  const entity = parseEntityChip(raw.entity);
  return {
    kind: kind as SystemEventKind,
    title: title.trim(),
    entity: entity ?? undefined,
    at: typeof raw.at === 'string' ? raw.at : undefined,
  };
}

/** Wrap an event into the message_meta shape stored on a system message. */
export function buildSystemEventMeta(event: TeamSystemEvent): { system: TeamSystemEvent } {
  return { system: event };
}
