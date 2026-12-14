/**
 * Projection functions — pure transformations that produce consumer-safe views.
 *
 * SECURITY-CRITICAL: toPublicProfile is the ONLY gateway for exposing org data
 * to anonymous/public consumers (Discovery Map, public API). A field is public
 * ONLY if it is explicitly included here. The safe default is exclusion.
 *
 * Design: projector functions, not parallel types. This ensures a single edit
 * point when exposing a new field publicly, rather than maintaining three
 * near-duplicate types.
 */

import type { Organization } from './organization.ts';
import type { Program } from './program.ts';
import type { Campaign } from './campaign.ts';
import type { Event } from './event.ts';

/**
 * Public profile — the anonymous-safe representation of an organization.
 * Exposed via Discovery Map and the public MCP endpoint.
 *
 * NEVER includes: planType, subscriptionStatus, annualBudget, qualityScore,
 * isPriority, fiscalYearEnd, or any internal operational data.
 */
export type PublicNonprofitProfile = {
  id: string;
  name: string;
  ein: string | null;
  mission: string | null;
  tagline: string | null;
  description: string | null;
  category: string | null;
  location: string | null;
  geo: { latitude: number; longitude: number } | null;
  websiteUrl: string | null;
  foundedYear: number | null;
  programs: PublicProgramSummary[];
  campaigns: PublicCampaignSummary[];
  upcomingEvents: PublicEventSummary[];
};

export type PublicProgramSummary = {
  id: string;
  name: string;
  description: string | null;
  focusArea: string | null;
};

export type PublicCampaignSummary = {
  id: string;
  name: string;
  description: string | null;
  goal: number | null;
  raised: number | null;
};

export type PublicEventSummary = {
  id: string;
  title: string;
  description: string | null;
  startDate: string | null;
  location: string | null;
};

/**
 * Project an Organization + related entities into an anonymous-safe public profile.
 *
 * SECURITY GATE: returns null if publicContextEnabled is false.
 * This is the ONLY function that should be used to expose org data publicly.
 */
export function toPublicProfile(
  org: Organization,
  opts?: {
    programs?: Program[];
    campaigns?: Campaign[];
    events?: Event[];
  },
): PublicNonprofitProfile | null {
  if (!org.publicContextEnabled) {
    return null;
  }

  const programs: PublicProgramSummary[] = (opts?.programs ?? [])
    .filter((p) => p.status === 'active')
    .map((p) => ({
      id: p.id,
      name: p.name,
      description: p.description,
      focusArea: p.focusArea,
    }));

  const campaigns: PublicCampaignSummary[] = (opts?.campaigns ?? [])
    .filter((c) => c.status === 'active')
    .map((c) => ({
      id: c.id,
      name: c.name,
      description: c.description,
      goal: c.goal,
      raised: c.raised,
    }));

  const now = new Date().toISOString();
  const upcomingEvents: PublicEventSummary[] = (opts?.events ?? [])
    .filter((e) => e.isPublic && e.startDate && e.startDate > now)
    .map((e) => ({
      id: e.id,
      title: e.title,
      description: e.description,
      startDate: e.startDate,
      location: e.location,
    }));

  return {
    id: org.id,
    name: org.name,
    ein: org.ein,
    mission: deriveMission(org),
    tagline: org.tagline,
    description: org.description,
    category: org.category,
    location: org.location,
    geo: org.geo,
    websiteUrl: org.websiteUrl,
    foundedYear: org.foundedYear,
    programs,
    campaigns,
    upcomingEvents,
  };
}

/**
 * Mission-field fallback chain: mission_statement -> issue -> solution -> description.
 * Lives once here; all consumers use this.
 */
export function deriveMission(org: Organization): string | null {
  if (org.mission && org.mission.trim()) return org.mission.trim();
  if (org.issue && org.issue.trim()) return org.issue.trim();
  if (org.solution && org.solution.trim()) return org.solution.trim();
  if (org.description && org.description.trim()) return org.description.trim();
  return null;
}
