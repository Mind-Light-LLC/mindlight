/**
 * Read one person's seat facts in one org and decide their record access
 * (packages/access). Edge / Deno runtime.
 *
 * Runs on the service-role client, behind the door that already proved the
 * person has a seat, and reads only their own rows: the active team row (role,
 * capabilities, tab allowlist), an active nonprofit_admins row, their profile
 * (platform admin), and the org's owner. Never from the request body or the
 * model.
 *
 * FAILS CLOSED. Any read that errors marks the facts unresolved, and
 * `decideRecordAccess` then denies every gated kind for this turn. A transient
 * fault costs a leader one turn of "you don't have access"; the other choice
 * would hand finances to anyone during an outage.
 *
 * Each call reads current facts. A caller may share this result within its
 * current turn, but a later turn cannot inherit a cached grant.
 * No em dashes.
 */

import type { SupabaseClient } from 'npm:@supabase/supabase-js@2.39.3';
import {
  decideRecordAccess,
  RECORD_KINDS,
  type MembershipFacts,
  type RecordAccess,
} from '../../../../../packages/access/mod.ts';
import {
  defaultCapabilitiesForRole,
  type RelationshipCallerScope,
} from '../toolPacks/relationshipToolGate.ts';

export interface RelationshipRecordAccess extends RecordAccess {
  role?: string | null;
  capabilities?: readonly string[];
  allowedTabs?: readonly string[] | null;
  callerScope?: RelationshipCallerScope;
}

/** Record access for an authenticated Donor Portal principal (zero internal org record kinds). */
export function buildDonorPortalRecordAccess(): RelationshipRecordAccess {
  return {
    basis: 'capabilities',
    allowed: [],
    denied: [...RECORD_KINDS],
    role: 'donor',
    capabilities: [],
    allowedTabs: [],
    callerScope: 'donor_portal',
  };
}

type Row = Record<string, unknown>;

function strings(v: unknown): string[] {
  return Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : [];
}

function resolveSeatCapabilities(role: string | null, rawCapabilities: unknown): string[] {
  if (Array.isArray(rawCapabilities)) return strings(rawCapabilities);
  return [...defaultCapabilitiesForRole(role)];
}

/** Read the facts. Exported for the test; callers use `loadRecordAccess`. */
export async function readMembershipFacts(
  client: SupabaseClient,
  nonprofitId: string,
  userId: string,
): Promise<MembershipFacts> {
  const unresolved: MembershipFacts = {
    resolved: false,
    isPlatformAdmin: false,
    isOwner: false,
    isOrgAdmin: false,
    team: null,
  };
  if (!nonprofitId || !userId) return unresolved;
  try {
    const [team, admins, profile, org] = await Promise.all([
      client
        .from('nonprofit_team')
        .select('role, capabilities, dashboard_allowed_tabs')
        .eq('nonprofit_id', nonprofitId)
        .eq('profile_id', userId)
        .eq('status', 'active')
        .limit(1),
      client
        .from('nonprofit_admins')
        .select('id')
        .eq('nonprofit_id', nonprofitId)
        .eq('user_id', userId)
        .eq('status', 'active')
        .limit(1),
      client.from('profiles').select('user_type, role').eq('id', userId).maybeSingle(),
      client.from('nonprofits').select('owner_id').eq('id', nonprofitId).maybeSingle(),
    ]);
    if (team.error || admins.error || profile.error || org.error) return unresolved;
    const t = (team.data as Row[] | null)?.[0];
    const p = profile.data as Row | null;
    const o = org.data as Row | null;
    const role = t && typeof t.role === 'string' ? t.role : null;
    return {
      resolved: true,
      isPlatformAdmin: p?.user_type === 'platform_admin' || p?.role === 'admin',
      isOwner: !!o?.owner_id && o.owner_id === userId,
      isOrgAdmin: ((admins.data as Row[] | null)?.length ?? 0) > 0,
      team: t
        ? {
            role,
            capabilities: resolveSeatCapabilities(role, t.capabilities),
            allowedTabs: Array.isArray(t.dashboard_allowed_tabs)
              ? strings(t.dashboard_allowed_tabs)
              : null,
          }
        : null,
    };
  } catch {
    return unresolved;
  }
}

function enrichRecordAccess(facts: MembershipFacts): RelationshipRecordAccess {
  const base = decideRecordAccess(facts);
  if (!facts.team) return base;
  return {
    ...base,
    role: facts.team.role,
    capabilities: facts.team.capabilities,
    allowedTabs: facts.team.allowedTabs,
  };
}

/** The person's current record access for this org. Never throws. */
export function loadRecordAccess(
  client: SupabaseClient,
  nonprofitId: string,
  userId: string | null | undefined,
): Promise<RelationshipRecordAccess> {
  return readMembershipFacts(client, nonprofitId, userId ?? '').then(enrichRecordAccess);
}

/** Retained for existing test callers; permission facts are no longer cached. */
export function clearRecordAccessMemo(): void {
  return;
}
