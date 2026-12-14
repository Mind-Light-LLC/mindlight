/**
 * Rollup recomputation — recalculate derived fields after snapshot mutation.
 *
 * Phase 4 primitive: after applying effects to a forked snapshot, the
 * derived rollup fields (orgRollup, programRollups) may be stale.
 * This module recomputes them from the entity collections.
 *
 * This is the "bookkeeping" that makes the transition function exact:
 * after you add a program, the orgRollup.activePrograms count must
 * increment. After you record a donation, the programRollup totals
 * must update. These are not predictions — they are arithmetic.
 */

import type { WorldModelSnapshot } from '../domain/snapshot.ts';
import type { OrgRollup } from '../domain/snapshot.ts';
import type { ProgramFinancialRollup } from '../domain/program.ts';
import type { EntityId } from '../domain/types.ts';

/**
 * Recompute the org-level rollup from entity collections.
 *
 * Counts programs, grants, donations, and events from the current
 * snapshot state. Only counts from loaded collections.
 */
export function recomputeOrgRollup(snapshot: WorldModelSnapshot): OrgRollup {
  const now = Date.now();
  const thirtyDaysFromNow = now + 30 * 24 * 60 * 60 * 1000;
  const ninetyDaysAgo = now - 90 * 24 * 60 * 60 * 1000;

  const activePrograms = snapshot.programs.filter((p) => p.status === 'active').length;

  const openGrantApplications = snapshot.grantApplications.filter((ga) => {
    const status = (ga as Record<string, unknown>).status as string | undefined;
    return status && !['awarded', 'declined', 'withdrawn'].includes(status);
  }).length;

  const awardedGrantApplications = snapshot.grantApplications.filter((ga) => {
    const status = (ga as Record<string, unknown>).status as string | undefined;
    return status === 'awarded';
  }).length;

  const donations90dCount = snapshot.donations.filter((d) => {
    if (d.status !== 'completed') return false;
    if (!d.receivedAt) return false;
    return new Date(d.receivedAt).getTime() >= ninetyDaysAgo;
  }).length;

  const donations90dSum = snapshot.donations
    .filter((d) => {
      if (d.status !== 'completed') return false;
      if (!d.receivedAt) return false;
      return new Date(d.receivedAt).getTime() >= ninetyDaysAgo;
    })
    .reduce((sum, d) => sum + (d.amount || 0), 0);

  const upcomingEvents30d = snapshot.events.filter((e) => {
    const startDate = (e as Record<string, unknown>).startDate as string | undefined;
    if (!startDate) return false;
    const eventTime = new Date(startDate).getTime();
    return eventTime >= now && eventTime <= thirtyDaysFromNow;
  }).length;

  return {
    activePrograms,
    openGrantApplications,
    awardedGrantApplications,
    donations90dCount,
    donations90dSum,
    upcomingEvents30d,
  };
}

/**
 * Recompute per-program financial rollups from entity collections.
 *
 * For each program, counts linked grant applications, donations,
 * events, and team assignments.
 */
export function recomputeProgramRollups(
  snapshot: WorldModelSnapshot,
): Map<EntityId, ProgramFinancialRollup> {
  const rollups = new Map<EntityId, ProgramFinancialRollup>();
  const now = Date.now();
  const sixtyDaysFromNow = now + 60 * 24 * 60 * 60 * 1000;

  for (const program of snapshot.programs) {
    const programId = program.id;

    const linkedGAs = snapshot.grantApplications.filter(
      (ga) => (ga as Record<string, unknown>).programId === programId,
    );

    const openGAs = linkedGAs.filter((ga) => {
      const status = (ga as Record<string, unknown>).status as string | undefined;
      return status && !['awarded', 'declined', 'withdrawn'].includes(status);
    });

    const awardedGAs = linkedGAs.filter((ga) => {
      const status = (ga as Record<string, unknown>).status as string | undefined;
      return status === 'awarded';
    });

    const amountRequestedOpenSum = openGAs.reduce((sum, ga) => {
      const amount = (ga as Record<string, unknown>).amountRequested as number | undefined;
      return sum + (amount || 0);
    }, 0);

    const amountAwardedSum = awardedGAs.reduce((sum, ga) => {
      const amount = (ga as Record<string, unknown>).amountAwarded as number | undefined;
      return sum + (amount || 0);
    }, 0);

    const linkedCampaigns = snapshot.campaigns.filter(
      (c) => (c as Record<string, unknown>).programId === programId,
    ).length;

    const completedDonations = snapshot.donations.filter(
      (d) => d.programId === programId && d.status === 'completed',
    );

    const upcomingEvents60d = snapshot.events.filter((e) => {
      if ((e as Record<string, unknown>).programId !== programId) return false;
      const startDate = (e as Record<string, unknown>).startDate as string | undefined;
      if (!startDate) return false;
      const eventTime = new Date(startDate).getTime();
      return eventTime >= now && eventTime <= sixtyDaysFromNow;
    }).length;

    const teamAssignmentsActive = snapshot.team.filter(
      (t) => t.programId === programId && t.status === 'active',
    ).length;

    const donationsCompletedSum = completedDonations.reduce((s, d) => s + (d.amount || 0), 0);
    const restrictedDonationsSum = completedDonations
      .filter((d) => d.isRestricted)
      .reduce((s, d) => s + (d.amount || 0), 0);
    const unrestrictedDonationsSum = donationsCompletedSum - restrictedDonationsSum;

    rollups.set(programId, {
      programId,
      grantApplicationsOpen: openGAs.length,
      grantApplicationsAwarded: awardedGAs.length,
      amountRequestedOpenSum,
      amountAwardedSum,
      linkedCampaigns,
      donationsCompletedCount: completedDonations.length,
      donationsCompletedSum,
      upcomingEvents60d,
      teamAssignmentsActive,
      restrictedDonationsSum,
      unrestrictedDonationsSum,
      // World Model Donation carries no grantId, so donation grant attribution
      // is not derivable here; transactions are not program-keyed in this path.
      // Keep honest: grant-funded stays 0, the remainder is "other".
      grantFundedSum: 0,
      otherFundedSum: unrestrictedDonationsSum + restrictedDonationsSum,
    });
  }

  return rollups;
}

/**
 * Recompute all derived fields on a snapshot after mutation.
 *
 * Call this after applying effects to ensure rollups are consistent
 * with the entity collections. Mutates the snapshot in place.
 */
export function recomputeRollups(snapshot: WorldModelSnapshot): void {
  snapshot.orgRollup = recomputeOrgRollup(snapshot);
  snapshot.programRollups = recomputeProgramRollups(snapshot);
}
