import type { AgentTaskProposer } from './types';

/**
 * Who proposed a work item, when it was not Phil.
 *
 * The MCP stage path stamps `approval_route.proposer` as
 * `{ kind: 'mcp_key', keyId, keyName, actsForUserId, clientLabel }`, where
 * `keyName` is the name an admin gave the key and `clientLabel` is only what
 * the agent says it is. Rows staged before that carry just the origin string
 * `mcp.key.<keyId>`, which still says an outside agent proposed them, without
 * the key's name. Every other origin (Phil's own `phil_chat` or historical
 * `phil_v3_chat`, anything unknown) maps to null, so those rows keep their current look.
 *
 * Pure and fail closed: a value that is not the shape above is never read as a
 * name, and nothing here invents one.
 */

const MCP_ORIGIN = /^mcp\.key\.([A-Za-z0-9-]{1,64})$/;
const MAX_NAME = 48;
const MAX_ID = 64;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** One trimmed line, bounded so a long key name cannot push the row's timestamp away. */
function boundedText(value: unknown, max: number): string | null {
  if (typeof value !== 'string') return null;
  const clean = value.replace(/\s+/g, ' ').trim();
  if (clean.length === 0) return null;
  return clean.length > max ? `${clean.slice(0, max - 1).trimEnd()}…` : clean;
}

function boundedId(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const clean = value.trim();
  return clean.length > 0 && clean.length <= MAX_ID ? clean : null;
}

/**
 * The proposer of one `phil_work_items` row, from its `approval_route` and,
 * for rows that predate the stamp, its `requested_by` (the stage path writes
 * the key's creator there, the person the agent acts for).
 */
export function parseTaskProposer(
  approvalRoute: unknown,
  requestedBy: string | null = null,
): AgentTaskProposer | null {
  if (!isRecord(approvalRoute)) return null;
  const stamped = approvalRoute.proposer;
  if (isRecord(stamped) && stamped.kind === 'mcp_key') {
    const keyId = boundedId(stamped.keyId);
    if (keyId) {
      return {
        kind: 'mcp_key',
        keyId,
        keyName: boundedText(stamped.keyName, MAX_NAME),
        actsForUserId: boundedId(stamped.actsForUserId) ?? boundedId(requestedBy),
        clientLabel: boundedText(stamped.clientLabel, MAX_NAME),
      };
    }
  }
  const origin =
    typeof approvalRoute.origin === 'string' ? MCP_ORIGIN.exec(approvalRoute.origin.trim()) : null;
  if (!origin) return null;
  return {
    kind: 'mcp_key',
    keyId: origin[1],
    keyName: null,
    actsForUserId: boundedId(requestedBy),
    clientLabel: null,
  };
}

/**
 * "Proposed by Grant scout", plus "for you" when the key acts for the person
 * looking. The key's own name, never the agent's self-reported one; a row with
 * no stamped name says "an outside agent" rather than guess. Other people are
 * not named here because no name for them is loaded on this screen.
 */
export function proposerMarkLabel(
  proposer: AgentTaskProposer,
  viewerUserId: string | null,
): string {
  const by = `Proposed by ${proposer.keyName ?? 'an outside agent'}`;
  const forViewer =
    viewerUserId !== null &&
    proposer.actsForUserId !== null &&
    proposer.actsForUserId === viewerUserId;
  return forViewer ? `${by} for you` : by;
}
