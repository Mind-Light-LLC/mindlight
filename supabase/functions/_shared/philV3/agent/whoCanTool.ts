/**
 * The in-turn read tool `who_can_do` (thread 9, "refund this duplicate gift").
 *
 * Given a human-only act (`humanOnly/humanOnlyActs.ts`), it reads the people who
 * hold approval rights for that act through the existing `listApprovers`, and
 * returns them by name (decision #6), whether the asker is one of them, who the
 * asker could hand it off to, and a `block` tone callout for the turn to show.
 * It writes nothing, stages nothing and sends nothing. Phil never does a
 * human-only act (decision #13); a hand-off goes through the existing
 * `member-task-assign` action, staged by the model afterwards.
 *
 * Dark: offered only when the org flag `phil.human_only_handoff` is on. The
 * turn runner reads the flag and passes it to `whoCanToolFor`, which returns
 * null when it is off, so the turn is unchanged. Registering the tool in
 * packs, the router, labels and catalogs is the wiring cell's job (T24).
 *
 * Access: only a signed-in member of the org gets an answer, and the answer
 * carries only what any teammate may see: names, roles and profile ids of the
 * people with approval rights. No contact details, no gift or ledger rows.
 *
 * Model dependence: none. The description is product text about the tool.
 * No `any`. No em dashes.
 */

import type { SupabaseClient } from 'npm:@supabase/supabase-js@2.39.3';
import { type ApproverListEntry, listApprovers } from '../../philApproverResolver.ts';
import type { PhilV3CalloutBlock } from '../envelope.ts';
import {
  HUMAN_ONLY_ACT_IDS,
  humanOnlyAct,
  humanOnlyActSummary,
  type HumanOnlyAct,
} from '../humanOnly/humanOnlyActs.ts';
import {
  HUMAN_ONLY_MAX_NAMED,
  humanOnlyCallout,
  type HumanOnlyPerson,
} from '../humanOnly/humanOnlyCallout.ts';
import type { AgentReadTool, ReadToolResult } from './types.ts';

export const WHO_CAN_DO_TOOL_NAME = 'who_can_do' as const;

/** Reads the approver list for one capability key in one org. */
export type ApproverReader = (input: {
  nonprofitId: string;
  capabilityKey: string;
}) => Promise<ApproverListEntry[]>;

export interface WhoCanScope {
  nonprofitId: string;
  /** The asker's profile id. Null for anyone who is not a signed-in member. */
  userId: string | null;
}

export interface CreateWhoCanToolOptions {
  readApprovers: ApproverReader;
  scope: WhoCanScope;
}

/** The production reader: the existing `listApprovers` over the turn's admin client. */
export function approverReaderFor(admin: SupabaseClient): ApproverReader {
  return (input) => listApprovers(admin, input);
}

function failure(error: string, extra: Record<string, unknown> = {}): ReadToolResult {
  return { ok: false, payload: { error, ...extra }, retrieved: [] };
}

function toPeople(entries: readonly ApproverListEntry[], userId: string): HumanOnlyPerson[] {
  return entries
    .filter((entry) => entry.profileId.length > 0)
    .map((entry) => ({
      name: entry.displayName,
      role: entry.role,
      profileId: entry.profileId,
      isAsker: entry.profileId === userId,
    }));
}

/** The asker first when they qualify, so the callout never hides "you". */
function askerFirst(people: readonly HumanOnlyPerson[]): HumanOnlyPerson[] {
  return [...people.filter((p) => p.isAsker), ...people.filter((p) => !p.isAsker)];
}

/** The plain-text fact the model cites. */
export function whoCanModelText(act: HumanOnlyAct, callout: PhilV3CalloutBlock): string {
  return `${act.id} (${act.label}): human only, Phil never does it. ${callout.body}`;
}

async function runWhoCan(
  args: Record<string, unknown>,
  options: CreateWhoCanToolOptions,
): Promise<ReadToolResult> {
  const act = humanOnlyAct(args.act);
  if (!act) return failure('unknown_act', { acts: [...HUMAN_ONLY_ACT_IDS] });
  const { nonprofitId, userId } = options.scope;
  if (!userId || !nonprofitId) return failure('who_can_do_needs_member');

  let entries: ApproverListEntry[];
  try {
    entries = await options.readApprovers({ nonprofitId, capabilityKey: act.capabilityKey });
  } catch {
    return failure('who_can_do_unavailable');
  }
  const people = askerFirst(toPeople(entries, userId));
  const shown = people.slice(0, HUMAN_ONLY_MAX_NAMED);
  const callout = humanOnlyCallout(act, shown, people.length - shown.length);
  const askerCanDoIt = people.some((p) => p.isAsker);
  const handOffTo = shown
    .filter((p) => !p.isAsker)
    .map((p) => ({ name: p.name, profileId: p.profileId }));
  const text = whoCanModelText(act, callout);

  return {
    ok: true,
    payload: {
      act: act.id,
      label: act.label,
      humanOnly: true,
      philCanDoIt: false,
      askerCanDoIt,
      where: act.where,
      people: shown.map((p) => ({
        name: p.name,
        role: p.role,
        profileId: p.profileId,
        ...(p.isAsker ? { isAsker: true } : {}),
      })),
      more: people.length - shown.length,
      handOffTo,
      callout,
      facts: text,
    },
    retrieved: [
      {
        label: WHO_CAN_DO_TOOL_NAME,
        snippet: text,
        citation: { kind: 'aggregate', read: WHO_CAN_DO_TOOL_NAME },
      },
    ],
  };
}

export function createWhoCanTool(options: CreateWhoCanToolOptions): AgentReadTool {
  return {
    capabilityName: WHO_CAN_DO_TOOL_NAME,
    tool: {
      name: WHO_CAN_DO_TOOL_NAME,
      description:
        'For an act only a person may do, read who on this team holds approval rights for it, ' +
        'by name, whether the person asking is one of them, and where it is done. Phil never ' +
        'does these acts, even with approval. Writes nothing.',
      inputSchema: {
        type: 'object',
        properties: {
          act: {
            type: 'string',
            enum: [...HUMAN_ONLY_ACT_IDS],
            description: `The human-only act: ${humanOnlyActSummary()}.`,
          },
        },
        required: ['act'],
      },
    },
    run: (args: Record<string, unknown>) => runWhoCan(args, options),
  };
}

/**
 * The tool for one turn, or null when `phil.human_only_handoff` is off for the
 * org, so a turn with the flag off offers exactly what it offers on main.
 */
export function whoCanToolFor(args: {
  enabled: boolean | undefined;
  readApprovers: ApproverReader;
  scope: WhoCanScope;
}): AgentReadTool | null {
  if (args.enabled !== true) return null;
  return createWhoCanTool({ readApprovers: args.readApprovers, scope: args.scope });
}
