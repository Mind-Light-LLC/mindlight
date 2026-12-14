import { queryKeys } from './queryKeys';

/**
 * ═══════════════════════════════════════════════════════════════════════════
 * CASCADE MAP — Cross-Domain Cache Invalidation
 * ═══════════════════════════════════════════════════════════════════════════
 *
 * When data in one domain changes, this map defines which OTHER domains
 * need their caches refreshed. TanStack Query handles the actual invalidation.
 *
 * This map mirrors the database foreign key relationships:
 *   - donations.campaign_id, donations.event_id, donations.fund_id, donations.program_id
 *   - grant_applications.campaign_id, .program_id, .fund_id, .assignee_id
 *   - events.campaign_id
 *   - financial_transactions.campaign_id, .program_id, .grant_application_id, .event_id
 *   - team_assignments → programs, events, campaigns, grants
 *   - campaigns.program_id
 *   - goals.linked_fund_id
 *
 * Rules:
 *   1. Only currently-mounted queries refetch (lazy invalidation)
 *   2. Unmounted queries are marked stale → refetch on next mount
 *   3. Zero extra network calls for tabs the user hasn't opened
 */

// ─── Types ───────────────────────────────────────────────────────────

/** All data domains in the application. */
export type Domain =
  | 'grants'
  | 'donations'
  | 'campaigns'
  | 'events'
  | 'team'
  | 'funds'
  | 'goals'
  | 'programs'
  | 'nonprofit'
  | 'toolkit';

/** A query key array used by TanStack Query. */
export type QueryKey = readonly unknown[];

/** The cascade map type: domain → function that returns related query keys. */
export type CascadeMapType = Record<Domain, (nonprofitId: string) => QueryKey[]>;

// ─── The Map ─────────────────────────────────────────────────────────

export const CASCADE_MAP: CascadeMapType = {
  /**
   * GRANTS — When a grant is created, updated, awarded, or rejected.
   *
   * → financials: Grant awards = revenue. Grant expenses = spending.
   * → campaigns:  Grants can be linked to campaigns (campaign_id FK).
   * → dashboard:  Overview stats (total awarded, pipeline count).
   * → goals:      Grants may fund specific goals.
   * → programs:   Grants fund programs (program_id FK).
   * → funds:      Grant money goes into specific funds (fund_id FK).
   */
  grants: (nonprofitId) => [
    queryKeys.financials.all(),
    queryKeys.campaigns.list(nonprofitId),
    queryKeys.dashboard.all(nonprofitId),
    queryKeys.goals.list(nonprofitId),
    queryKeys.programs.list(nonprofitId),
    queryKeys.funds.list(nonprofitId),
  ],

  /**
   * DONATIONS — When a donation is received, refunded, or updated.
   *
   * → financials: New transaction, budget impact.
   * → campaigns:  Campaign raised amount changes (campaign_id FK).
   * → funds:      Money allocated to specific fund (fund_id FK).
   * → programs:   Donation supports a program (program_id FK).
   * → events:     Ticket purchases create donations (event_id FK).
   * → dashboard:  Total raised, donor count, trends.
   */
  donations: (nonprofitId) => [
    queryKeys.financials.all(),
    queryKeys.campaigns.list(nonprofitId),
    queryKeys.funds.list(nonprofitId),
    queryKeys.programs.list(nonprofitId),
    queryKeys.events.list(nonprofitId),
    queryKeys.dashboard.all(nonprofitId),
  ],

  /**
   * CAMPAIGNS — When a campaign is created, updated, or completed.
   *
   * → dashboard:  Overview shows campaign progress.
   * → grants:     Grants can be linked to campaigns.
   * → events:     Events can be part of campaigns (event.campaign_id FK).
   * → programs:   Campaigns fund programs (campaigns.program_id FK).
   * → donations:  Donations tagged to this campaign.
   */
  campaigns: (nonprofitId) => [
    queryKeys.dashboard.all(nonprofitId),
    queryKeys.grants.list(nonprofitId),
    queryKeys.events.list(nonprofitId),
    queryKeys.programs.list(nonprofitId),
    queryKeys.donations.list(nonprofitId),
  ],

  /**
   * EVENTS — When an event is created, updated, or tickets sold.
   *
   * → dashboard:   Upcoming events, event count.
   * → campaigns:   Event linked to a campaign (campaign_id FK).
   * → financials:  Event revenue/expenses tracked.
   * → donations:   Ticket purchases = donations (donation.event_id FK).
   * → team:        Team assignments to events refresh.
   */
  events: (nonprofitId) => [
    queryKeys.dashboard.all(nonprofitId),
    queryKeys.campaigns.list(nonprofitId),
    queryKeys.financials.all(),
    queryKeys.donations.list(nonprofitId),
  ],

  /**
   * TEAM — When a team member is added, removed, or role changed.
   *
   * → dashboard:  Team size, activity.
   * → grants:     Grant proposals list team; assignee changes.
   * → events:     Team assignments to events.
   * → programs:   Staff assignments to programs.
   * → campaigns:  Campaign leads.
   */
  team: (nonprofitId) => [
    queryKeys.dashboard.all(nonprofitId),
    queryKeys.grants.list(nonprofitId),
    queryKeys.events.list(nonprofitId),
    queryKeys.programs.list(nonprofitId),
    queryKeys.campaigns.list(nonprofitId),
  ],

  /**
   * FUNDS — When a fund is created, balance changes, or restriction updates.
   *
   * → financials: Fund accounting totals.
   * → dashboard:  Cash position on overview.
   * → donations:  Donations tagged to funds.
   * → grants:     Grants depositing into funds.
   * → goals:      Goals linked to funds (goal.linked_fund_id FK).
   */
  funds: (nonprofitId) => [
    queryKeys.financials.all(),
    queryKeys.dashboard.all(nonprofitId),
    queryKeys.donations.list(nonprofitId),
    queryKeys.grants.list(nonprofitId),
    queryKeys.goals.list(nonprofitId),
  ],

  /**
   * GOALS — When a goal is created, progress updated, or completed.
   *
   * → financials: Strategic goals tab.
   * → grants:     Grant writer references goals.
   * → dashboard:  Funding goal widget.
   * → programs:   Programs tied to goals.
   */
  goals: (nonprofitId) => [
    queryKeys.financials.all(),
    queryKeys.grants.list(nonprofitId),
    queryKeys.dashboard.all(nonprofitId),
    queryKeys.programs.list(nonprofitId),
  ],

  /**
   * PROGRAMS — When a program is created, updated, or metrics change.
   *
   * → grants:     Grant writer references programs.
   * → goals:      Programs tied to goals.
   * → dashboard:  Active programs count.
   * → financials: Program budgets and expenses.
   * → campaigns:  Campaign funds programs.
   * → team:       Staff assignments refresh.
   * → donations:  Donations tagged to programs.
   */
  programs: (nonprofitId) => [
    queryKeys.grants.list(nonprofitId),
    queryKeys.goals.list(nonprofitId),
    queryKeys.dashboard.all(nonprofitId),
    queryKeys.financials.all(),
    queryKeys.campaigns.list(nonprofitId),
    queryKeys.donations.list(nonprofitId),
  ],

  /**
   * NONPROFIT — When the org profile is updated.
   *
   * → detail:     Profile view refreshes.
   * → list:       Map/discovery listing refreshes.
   * → grants:     Grant proposals reference profile (mission, EIN, etc.).
   * → dashboard:  Header, branding.
   */
  nonprofit: (nonprofitId) => [
    queryKeys.nonprofits.detail(nonprofitId),
    queryKeys.nonprofits.list(),
    queryKeys.grants.list(nonprofitId),
    queryKeys.dashboard.all(nonprofitId),
  ],

  /**
   * TOOLKIT — Generic data tables (social outreach, volunteer logs, etc.).
   *
   * → dashboard:  Overview widgets that read toolkit data.
   */
  toolkit: (nonprofitId) => [queryKeys.dashboard.all(nonprofitId)],
};
