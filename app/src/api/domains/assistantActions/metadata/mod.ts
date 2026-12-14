/**
 * Every area's client tool metadata, and the lists derived from it (cell F3).
 *
 * `assistantActionMetadata.ts`, the client LAM allowlist and the client risk
 * policy keep their pre-F3 literal entries and append what these return, so an
 * area cell adds a tool's client half by editing only `metadata/<area>.ts`.
 * Pure data. No `any`.
 */

import type { ClientToolAccess, ClientToolMeta, ClientToolMetaMap } from './types.ts';
import { GRANTS_CLIENT_META } from './grants.ts';
import { FINANCE_LEDGER_CLIENT_META } from './financeLedger.ts';
import { FINANCE_BILLS_CLIENT_META } from './financeBills.ts';
import { DONOR_CLIENT_META } from './donors.ts';
import { PROGRAM_CLIENT_META } from './programs.ts';
import { CAMPAIGN_CLIENT_META } from './campaigns.ts';
import { EVENT_VOLUNTEER_CLIENT_META } from './eventsVolunteers.ts';
import { ORG_PEOPLE_CLIENT_META } from './orgPeople.ts';
import { PLATFORM_CLIENT_META } from './platform.ts';

export type { ClientToolAccess, ClientToolMetaMap } from './types.ts';

const AREAS: readonly ClientToolMetaMap[] = [
  GRANTS_CLIENT_META,
  FINANCE_LEDGER_CLIENT_META,
  FINANCE_BILLS_CLIENT_META,
  DONOR_CLIENT_META,
  PROGRAM_CLIENT_META,
  CAMPAIGN_CLIENT_META,
  EVENT_VOLUNTEER_CLIENT_META,
  ORG_PEOPLE_CLIENT_META,
  PLATFORM_CLIENT_META,
];

/** Every declared tool's client metadata. A name in two area files fails the Edge tool-list parity test. */
export const CLIENT_TOOL_META: ClientToolMetaMap = Object.freeze(
  Object.fromEntries(AREAS.flatMap((area) => Object.entries(area))),
);

function commits(meta: ClientToolMeta): boolean {
  return (meta.risk ?? 'commits_on_approve') === 'commits_on_approve';
}

function namesWhere(test: (meta: ClientToolMeta) => boolean): string[] {
  return Object.entries(CLIENT_TOOL_META)
    .filter(([, meta]) => test(meta))
    .map(([name]) => name);
}

/** Every declared tool: the client LAM allowlist adds them all. */
export const declaredClientToolNames = (): string[] => Object.keys(CLIENT_TOOL_META);

/** Client-run tools that commit on approve: they join `WRITE_ACTIONS`. */
export const declaredClientWrites = (): string[] =>
  namesWhere((meta) => meta.runs === 'client' && commits(meta));

/** Edge-run tools that commit on approve: they join the client risk policy's Edge writes. */
export const declaredEdgeWrites = (): string[] =>
  namesWhere((meta) => meta.runs === 'edge' && commits(meta));

/** Routing keys declared by client tools. */
export function declaredCapabilityKeys(): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [name, meta] of Object.entries(CLIENT_TOOL_META)) {
    if (meta.runs === 'client' && meta.capabilityKey) out[name] = meta.capabilityKey;
  }
  return out;
}

/** Access requirements declared by client tools. */
export function declaredAccessRequirements(): Record<string, ClientToolAccess> {
  const out: Record<string, ClientToolAccess> = {};
  for (const [name, meta] of Object.entries(CLIENT_TOOL_META)) {
    if (meta.runs === 'client' && meta.access) out[name] = meta.access;
  }
  return out;
}
