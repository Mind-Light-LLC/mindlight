import { invokePhilAction } from './philInvoke';

/**
 * What one connected outside agent did, as phil-ops `agent-activity-list`
 * returns it: every read it made (one audit row per capability call) and every
 * change it proposed, newest first, a page at a time. Owner or admin only,
 * enforced in phil-ops, not here.
 */

type ActingPerson = { actingPersonId: string | null; actingPersonName: string | null };

export type AgentActivityRead = {
  kind: 'read';
  id: string;
  at: string;
  capability: string;
  /** 'ok', 'refused' or 'error' as recorded; null on rows that predate it. */
  outcome: string | null;
} & ActingPerson;

export type AgentActivityProposal = {
  kind: 'proposal';
  id: string;
  at: string;
  title: string;
  status: string;
} & ActingPerson;

export type AgentActivityEntry = AgentActivityRead | AgentActivityProposal;

export type AgentActivityPage = {
  keyId: string;
  entries: AgentActivityEntry[];
  /** Pass back as `cursor` for the next page; null when nothing older exists. */
  nextCursor: string | null;
};

export type AgentActivityResult = { data: AgentActivityPage | null; error: Error | null };

const INCOMPLETE = 'The agent activity came back incomplete. Please retry.';

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

const textOrNull = (value: unknown): string | null => (typeof value === 'string' ? value : null);

function parseEntry(value: unknown): AgentActivityEntry | null {
  if (!isRecord(value) || typeof value.id !== 'string' || typeof value.at !== 'string') {
    return null;
  }
  const person: ActingPerson = {
    actingPersonId: textOrNull(value.actingPersonId),
    actingPersonName: textOrNull(value.actingPersonName),
  };
  if (value.kind === 'read' && typeof value.capability === 'string') {
    return {
      kind: 'read',
      id: value.id,
      at: value.at,
      capability: value.capability,
      outcome: textOrNull(value.outcome),
      ...person,
    };
  }
  if (
    value.kind === 'proposal' &&
    typeof value.title === 'string' &&
    typeof value.status === 'string'
  ) {
    return {
      kind: 'proposal',
      id: value.id,
      at: value.at,
      title: value.title,
      status: value.status,
      ...person,
    };
  }
  return null;
}

/** The page, or null when any part of it is not the shape above. Never a partial list. */
export function parseAgentActivityPage(value: unknown): AgentActivityPage | null {
  if (!isRecord(value) || typeof value.keyId !== 'string' || !Array.isArray(value.entries)) {
    return null;
  }
  const entries = value.entries.map(parseEntry);
  if (entries.some((entry) => entry === null)) return null;
  const cursor = value.nextCursor;
  const nextCursor = typeof cursor === 'string' ? cursor : cursor === null ? null : undefined;
  if (nextCursor === undefined) return null;
  return {
    keyId: value.keyId,
    entries: entries.filter((entry): entry is AgentActivityEntry => entry !== null),
    nextCursor,
  };
}

export function intelligenceApiAgentActivityMethods() {
  return {
    /** One page of a connected agent's reads and proposals, newest first. */
    listAgentActivity: async (params: {
      nonprofitId: string;
      keyId: string;
      cursor?: string | null;
      limit?: number;
    }): Promise<AgentActivityResult> => {
      const payload: Record<string, unknown> = {
        nonprofitId: params.nonprofitId,
        keyId: params.keyId,
      };
      if (params.cursor) payload.cursor = params.cursor;
      if (typeof params.limit === 'number') payload.limit = params.limit;
      const { data, error } = await invokePhilAction('agent-activity-list', payload);
      if (error) {
        return { data: null, error: error instanceof Error ? error : new Error(INCOMPLETE) };
      }
      const page = parseAgentActivityPage(data);
      return page ? { data: page, error: null } : { data: null, error: new Error(INCOMPLETE) };
    },
  };
}
