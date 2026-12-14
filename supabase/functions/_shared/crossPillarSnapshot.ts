/**
 * Cross-pillar workspace view for Phil. This is a PROJECTION of
 * `WorldModelSnapshot`, not a second hydrator. `loadCrossPillarSnapshot` calls
 * `createPerceivePort` then `projectCrossPillarFromSnapshot`.
 */

import type { SupabaseClient } from 'npm:@supabase/supabase-js@2.39.3';
import type { WorldModelSnapshot } from './world-model/domain/snapshot.ts';
import { createPerceivePort } from './perceivePort.ts';

const PROMPT_CHAR_BUDGET = 2800;

export type CrossPillarProgramRow = {
  programId: string;
  name: string;
  status: string | null;
  budget: number | null;
  grantApplicationsOpen: number;
  grantApplicationsAwarded: number;
  amountRequestedOpenSum: number;
  amountAwardedSum: number;
  linkedCampaigns: number;
  donationsCompletedCount: number;
  donationsCompletedSum: number;
  upcomingEvents60d: number;
  teamAssignmentsActive: number;
};

export type CrossPillarOrgRollup = {
  activePrograms: number;
  openGrantApplicationsOrg: number;
  awardedGrantApplicationsOrg: number;
  donations90dLinkedCount: number;
  donations90dLinkedSum: number;
  upcomingEvents30dOrg: number;
  /** Null when finance was not loaded. Never treat null as a fabricated $0. */
  financialRevenue: number | null;
  hasFinancialData: boolean;
  hasDonationsData: boolean;
};

export type CrossPillarSnapshot = {
  generatedAt: string;
  nonprofitId: string;
  programs: CrossPillarProgramRow[];
  orgRollup: CrossPillarOrgRollup;
};

const CLOSED_GRANT = new Set(['awarded', 'declined', 'dismissed']);

const num = (v: unknown): number | null => {
  const n = typeof v === 'number' ? v : Number(v);
  return Number.isFinite(n) ? n : null;
};

const str = (v: unknown): string | null => (typeof v === 'string' && v.trim() ? v.trim() : null);

export type CrossPillarSnapshotLoadResult =
  { data: CrossPillarSnapshot; error: null } | { data: null; error: { message: string } };

/** Pure merge for unit tests — shapes DB rows into per-program rollups. */
export function mergeCrossPillarSnapshot(args: {
  nonprofitId: string;
  generatedAt: string;
  programs: Array<Record<string, unknown>>;
  grants: Array<Record<string, unknown>>;
  campaigns: Array<Record<string, unknown>>;
  donationsByProgram: Array<Record<string, unknown>>;
  events60dByProgram: Array<Record<string, unknown>>;
  teamByProgram: Array<Record<string, unknown>>;
  donations90dLinked: Array<Record<string, unknown>>;
  events30dOrg: Array<Record<string, unknown>>;
}): CrossPillarSnapshot {
  const programRows: CrossPillarProgramRow[] = args.programs.map((p) => {
    const programId = String(p.id ?? '');
    const name = str(p.name) || 'Untitled program';
    return {
      programId,
      name,
      status: str(p.status),
      budget: num(p.budget),
      grantApplicationsOpen: 0,
      grantApplicationsAwarded: 0,
      amountRequestedOpenSum: 0,
      amountAwardedSum: 0,
      linkedCampaigns: 0,
      donationsCompletedCount: 0,
      donationsCompletedSum: 0,
      upcomingEvents60d: 0,
      teamAssignmentsActive: 0,
    };
  });

  const byId = new Map(programRows.map((r) => [r.programId, r]));

  for (const g of args.grants) {
    const pid = str(g.program_id as string | null);
    if (!pid || !byId.has(pid)) continue;
    const row = byId.get(pid)!;
    const status = str(g.status) || '';
    const req = num(g.amount_requested) ?? 0;
    const aw = num(g.amount_awarded) ?? 0;
    if (status === 'awarded') {
      row.grantApplicationsAwarded += 1;
      row.amountAwardedSum += aw;
    } else if (!CLOSED_GRANT.has(status)) {
      row.grantApplicationsOpen += 1;
      row.amountRequestedOpenSum += req;
    }
  }

  for (const c of args.campaigns) {
    const a = str(c.linked_program_id as string | null);
    const b = str(c.program_id as string | null);
    const targets = [a, b].filter((x): x is string => Boolean(x && byId.has(x)));
    const seen = new Set<string>();
    for (const t of targets) {
      if (seen.has(t)) continue;
      seen.add(t);
      byId.get(t)!.linkedCampaigns += 1;
    }
  }

  for (const d of args.donationsByProgram) {
    const pid = str(d.program_id as string | null);
    if (!pid || !byId.has(pid)) continue;
    if (str(d.status) !== 'completed') continue;
    const amt = num(d.amount) ?? 0;
    const r = byId.get(pid)!;
    r.donationsCompletedCount += 1;
    r.donationsCompletedSum += amt;
  }

  for (const e of args.events60dByProgram) {
    const pid = str(e.program_id as string | null);
    if (!pid || !byId.has(pid)) continue;
    byId.get(pid)!.upcomingEvents60d += 1;
  }

  for (const t of args.teamByProgram) {
    const pid = str(t.program_id as string | null);
    if (!pid || !byId.has(pid)) continue;
    if (str(t.status) !== 'active') continue;
    byId.get(pid)!.teamAssignmentsActive += 1;
  }

  let openGrantApplicationsOrg = 0;
  let awardedGrantApplicationsOrg = 0;
  for (const g of args.grants) {
    if (!str(g.program_id as string | null)) continue;
    const status = str(g.status) || '';
    if (status === 'awarded') awardedGrantApplicationsOrg += 1;
    else if (!CLOSED_GRANT.has(status)) openGrantApplicationsOrg += 1;
  }

  let d90c = 0;
  let d90s = 0;
  for (const d of args.donations90dLinked) {
    if (str(d.status) !== 'completed') continue;
    if (!str(d.program_id as string | null)) continue;
    d90c += 1;
    d90s += num(d.amount) ?? 0;
  }

  const orgRollup: CrossPillarOrgRollup = {
    activePrograms: programRows.filter((p) => (p.status || 'active') !== 'archived').length,
    openGrantApplicationsOrg,
    awardedGrantApplicationsOrg,
    donations90dLinkedCount: d90c,
    donations90dLinkedSum: d90s,
    upcomingEvents30dOrg: args.events30dOrg.length,
    financialRevenue: null,
    hasFinancialData: false,
    hasDonationsData: true,
  };

  return {
    generatedAt: args.generatedAt,
    nonprofitId: args.nonprofitId,
    programs: programRows,
    orgRollup,
  };
}

/**
 * Project the enterprise/prompt cross-pillar view from the canonical snapshot.
 * Does not query. Unloaded slices stay empty; finance is null when missing.
 */
export function projectCrossPillarFromSnapshot(snapshot: WorldModelSnapshot): CrossPillarSnapshot {
  const finance = snapshot.crossPillarRollup;
  const hasFinancialData = Boolean(finance?.hasFinancialData);
  const hasDonationsData = snapshot.loaded.has('donations');
  const hasEvents = snapshot.loaded.has('events');
  const hasCampaigns = snapshot.loaded.has('campaigns');
  const hasTeam = snapshot.loaded.has('team');
  const rollup = snapshot.orgRollup;
  const closedGrant = new Set(['awarded', 'declined', 'dismissed', 'withdrawn']);

  const programs: CrossPillarProgramRow[] = snapshot.programs.map((p) => {
    const linked = snapshot.grantApplications.filter((ga) => ga.programId === p.id);
    const awarded = linked.filter((ga) => ga.status === 'awarded');
    const open = linked.filter((ga) => ga.status && !closedGrant.has(String(ga.status)));
    const pr = snapshot.programRollups.get(p.id);
    return {
      programId: p.id,
      name: p.name || 'Untitled program',
      status: p.status || null,
      budget: typeof p.budget === 'number' && Number.isFinite(p.budget) ? p.budget : null,
      grantApplicationsOpen: pr?.grantApplicationsOpen ?? open.length,
      grantApplicationsAwarded: pr?.grantApplicationsAwarded ?? awarded.length,
      amountRequestedOpenSum: pr?.amountRequestedOpenSum ?? 0,
      amountAwardedSum: pr?.amountAwardedSum ?? 0,
      linkedCampaigns: hasCampaigns
        ? snapshot.campaigns.filter((c) => c.programId === p.id).length
        : (pr?.linkedCampaigns ?? 0),
      donationsCompletedCount: hasDonationsData ? (pr?.donationsCompletedCount ?? 0) : 0,
      donationsCompletedSum: hasDonationsData ? (pr?.donationsCompletedSum ?? 0) : 0,
      upcomingEvents60d: hasEvents ? (pr?.upcomingEvents60d ?? 0) : 0,
      teamAssignmentsActive: hasTeam ? (pr?.teamAssignmentsActive ?? 0) : 0,
    };
  });

  return {
    generatedAt: snapshot.generatedAt,
    nonprofitId: snapshot.nonprofitId,
    programs,
    orgRollup: {
      activePrograms:
        rollup?.activePrograms ?? snapshot.programs.filter((p) => p.status === 'active').length,
      openGrantApplicationsOrg: rollup?.openGrantApplications ?? 0,
      awardedGrantApplicationsOrg: rollup?.awardedGrantApplications ?? 0,
      donations90dLinkedCount: hasDonationsData ? (rollup?.donations90dCount ?? 0) : 0,
      donations90dLinkedSum: hasDonationsData ? (rollup?.donations90dSum ?? 0) : 0,
      upcomingEvents30dOrg: hasEvents ? (rollup?.upcomingEvents30d ?? 0) : 0,
      financialRevenue: hasFinancialData ? (finance?.totalRevenue ?? null) : null,
      hasFinancialData,
      hasDonationsData,
    },
  };
}

/** Thin wrapper. Hydrates via `createPerceivePort` only; then projects. */
export async function loadCrossPillarSnapshot(
  admin: SupabaseClient,
  nonprofitId: string,
): Promise<CrossPillarSnapshotLoadResult> {
  const { snapshot } = await createPerceivePort(admin).perceive(nonprofitId);
  return { data: projectCrossPillarFromSnapshot(snapshot), error: null };
}

/** Compact markdown block for Phil system prompt (bounded). */
export function formatCrossPillarSnapshotForPrompt(snap: CrossPillarSnapshot): string {
  const money = snap.orgRollup.hasFinancialData
    ? `financial ledger revenue ~$${Math.round(snap.orgRollup.financialRevenue ?? 0).toLocaleString()}`
    : snap.orgRollup.hasDonationsData
      ? `completed donations (last ~90d) tied to a program: ${snap.orgRollup.donations90dLinkedCount} gifts, ~$${Math.round(snap.orgRollup.donations90dLinkedSum).toLocaleString()}`
      : 'money not loaded (honest gap, not $0)';
  const lines: string[] = [
    '',
    '### Cross-pillar workspace snapshot (read-only; keyed by program_id)',
    `Generated: ${snap.generatedAt}. Use only these IDs and numbers when citing org-specific pipeline, fundraising, or program links, or call a list tool for freshness.`,
    `Org rollup: activePrograms=${snap.orgRollup.activePrograms}; open grant applications=${snap.orgRollup.openGrantApplicationsOrg}; awarded=${snap.orgRollup.awardedGrantApplicationsOrg}; ${money}; upcoming events (next ~30d, org-wide)=${snap.orgRollup.upcomingEvents30dOrg}.`,
  ];

  if (snap.programs.length === 0) {
    lines.push(
      '- No programs found in workspace (or none returned). Use `list_active_programs` before claiming program names or IDs.',
    );
  } else {
    lines.push('Per program (programId · name · status):');
    for (const p of snap.programs) {
      const money = `open grants=${p.grantApplicationsOpen} (~req $${Math.round(p.amountRequestedOpenSum).toLocaleString()}), awarded=${p.grantApplicationsAwarded} (~$${Math.round(p.amountAwardedSum).toLocaleString()})`;
      const rest = `campaigns=${p.linkedCampaigns}, gifts=${p.donationsCompletedCount} ($${Math.round(p.donationsCompletedSum).toLocaleString()}), events≤60d=${p.upcomingEvents60d}, team=${p.teamAssignmentsActive}`;
      lines.push(`- \`${p.programId}\` · ${p.name} · ${p.status || 'unknown'} — ${money}; ${rest}`);
    }
  }

  let out = lines.join('\n');
  if (out.length > PROMPT_CHAR_BUDGET) {
    out = `${out.slice(0, PROMPT_CHAR_BUDGET - 20)}\n…[truncated]`;
  }
  return out;
}
