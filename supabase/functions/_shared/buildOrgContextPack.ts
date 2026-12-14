/**
 * Org context pack: a PROJECTION of `WorldModelSnapshot`.
 * Hydration is `createPerceivePort` only. Campaigns and events are empty when
 * those entity classes were not loaded (honest gap, not a second query).
 */
import type { SupabaseClient } from 'npm:@supabase/supabase-js@2.39.3';
import type { WorldModelSnapshot } from './world-model/domain/snapshot.ts';
import { createPerceivePort } from './perceivePort.ts';

const MAX_STRING = 200;
const MAX_PROGRAMS = 12;
const MAX_CAMPAIGNS = 12;
const MAX_EVENTS = 15;

const trunc = (s: string | null | undefined, max = MAX_STRING) => {
  const t = String(s || '').trim();
  if (!t) return '';
  return t.length > max ? `${t.slice(0, max - 1)}…` : t;
};

export type OrgContextPackV1 = {
  schemaVersion: 1;
  generatedAt: string;
  nonprofitSummary: {
    id: string;
    name: string;
    mission: string;
    planType: string;
    ein: string | null;
  };
  programs: Array<{ id: string; name: string; status: string }>;
  campaigns: Array<{ id: string; name: string; status: string }>;
  eventsLite: Array<{ id: string; title: string; startDate: string | null }>;
  settingsFlags: {
    hasMission: boolean;
    hasEin: boolean;
  };
};

/** Pure projection. Does not query. */
export function projectOrgContextPack(snapshot: WorldModelSnapshot): OrgContextPackV1 {
  const org = snapshot.organization;
  const name = trunc(org?.name || 'Organization', 120);
  const mission = trunc(org?.mission || '', 400);
  const planType = trunc(org?.planType || 'unknown', 64);
  const ein = org?.ein ? trunc(String(org.ein), 32) : null;

  const programs = snapshot.programs.slice(0, MAX_PROGRAMS).map((p) => ({
    id: p.id,
    name: trunc(p.name || 'Program', 120),
    status: trunc(p.status || 'active', 48),
  }));

  const campaigns = snapshot.loaded.has('campaigns')
    ? snapshot.campaigns.slice(0, MAX_CAMPAIGNS).map((c) => ({
        id: c.id,
        name: trunc(c.name || 'Campaign', 120),
        status: trunc(c.status || 'active', 48),
      }))
    : [];

  const eventsLite = snapshot.loaded.has('events')
    ? snapshot.events.slice(0, MAX_EVENTS).map((e) => ({
        id: e.id,
        title: trunc(e.title || 'Event', 120),
        startDate: e.startDate ? String(e.startDate).slice(0, 32) : null,
      }))
    : [];

  return {
    schemaVersion: 1,
    generatedAt: snapshot.generatedAt,
    nonprofitSummary: {
      id: snapshot.nonprofitId,
      name,
      mission,
      planType,
      ein,
    },
    programs,
    campaigns,
    eventsLite,
    settingsFlags: {
      hasMission: mission.length > 0,
      hasEin: Boolean(ein),
    },
  };
}

/** Thin wrapper. Hydrates via `createPerceivePort`, then projects. */
export async function buildOrgContextPack({
  supabase,
  nonprofitId,
}: {
  supabase: SupabaseClient;
  nonprofitId: string;
  nonprofit?: {
    id?: string;
    name?: string | null;
    mission?: string | null;
    plan_type?: string | null;
    ein?: string | null;
  } | null;
}): Promise<OrgContextPackV1> {
  const { snapshot } = await createPerceivePort(supabase).perceive(nonprofitId);
  return projectOrgContextPack(snapshot);
}
