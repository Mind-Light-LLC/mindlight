import { describe, expect, it } from 'vitest';
import {
  DASHBOARD_TAB_ACCENTS,
  FEATURED_SERVICES,
  WORKSPACE_NAV_ITEMS,
  WORKSPACE_NAV_PILLS,
} from './navigation';
import { getItemState } from './PhilWorkspaceSidebar';

/** A free-tier nonprofit admin: the strictest context a normal workspace has. */
const FREE_TIER_CONTEXT = {
  allowedTabs: null,
  isAdmin: false,
  isDemo: false,
  isVideoClient: false,
  meetsTierRequirement: () => false,
  profileUserType: 'nonprofit_admin',
  userCapabilities: [],
  userEmail: 'person@rivercare.org',
};

describe('the two nav lists agree about what is on screen', () => {
  /**
   * `WORKSPACE_NAV_PILLS` is the rail the user actually sees (`SceneRail`,
   * `PhilWorkspaceSidebar`). `WORKSPACE_NAV_ITEMS` feeds `NAV_ITEMS`, which is
   * what `workspaceAtlasParity` measures Phil's atlas and navigate catalog
   * against. When they disagree about a tab, that parity gate is asking the
   * wrong list and answers confidently anyway.
   *
   * That is exactly how `campaigns` ended up stageable: the Fundraising pill was
   * `hidden: true` from the Home convergence, the `WORKSPACE_NAV_ITEMS` row
   * carried no flag at all, so the atlas gate saw a visible tab and the registry
   * kept `navigable: true`. Phil could offer to open a window nobody has.
   *
   * Only ids present in BOTH lists are compared: `home` is a pill with no items
   * row, `trail` and `platform-admin` are items rows with no pill, and those are
   * deliberate.
   */
  it('never marks the same tab hidden in one list and visible in the other', () => {
    const pillById = new Map(WORKSPACE_NAV_PILLS.map((p) => [p.id, Boolean(p.hidden)]));
    const disagreements = WORKSPACE_NAV_ITEMS.filter(
      (item) => pillById.has(item.id) && pillById.get(item.id) !== Boolean(item.hidden),
    ).map(
      (item) =>
        `${item.id} (items hidden=${Boolean(item.hidden)}, pill hidden=${pillById.get(item.id)})`,
    );

    expect(
      disagreements,
      `nav lists disagree about visibility: ${disagreements.join(', ')}`,
    ).toEqual([]);
  });

  it('shows Campaigns in both lists (founder answer 2026-10-27: back under More)', () => {
    // Campaigns was config-hidden in both lists from 2026-08-18 (as the
    // Fundraising pill). The reshape brings it back under More, and the two
    // lists must agree on that the same way they had to agree on the hide.
    expect(WORKSPACE_NAV_PILLS.find((p) => p.id === 'campaigns')?.hidden).toBeUndefined();
    expect(WORKSPACE_NAV_ITEMS.find((i) => i.id === 'campaigns')?.hidden).toBeUndefined();
    expect(WORKSPACE_NAV_PILLS.find((p) => p.id === 'campaigns')?.label).toBe('Campaigns');
  });
});

describe('Phil workspace sidebar pills (Home is the signed-in landing tab)', () => {
  it('leads with Home as the first pill, in the brand gold', () => {
    expect(WORKSPACE_NAV_PILLS[0]?.id).toBe('home');
    expect(WORKSPACE_NAV_PILLS[0]?.label).toBe('Home');
    expect(WORKSPACE_NAV_PILLS[0]?.hidden).toBeUndefined();
    expect(DASHBOARD_TAB_ACCENTS.home).toBe('#D4AF37');
  });

  it('puts Home, Finances, Donors, Programs and Grants in the primary rail group, in that order', () => {
    const primary = WORKSPACE_NAV_PILLS.filter((p) => p.railGroup === 'primary')
      .sort((a, b) => (a.railOrder ?? 0) - (b.railOrder ?? 0))
      .map((p) => p.id);
    expect(primary).toEqual(['home', 'financials', 'donors', 'programs', 'grants']);
  });

  it('keeps every other visible pill in the list, so More can still reach it', () => {
    const more = WORKSPACE_NAV_PILLS.filter((p) => !p.hidden && p.railGroup !== 'primary').map(
      (p) => p.id,
    );
    expect(more).toEqual([
      'discovery-map',
      'events',
      'campaigns',
      'team',
      'team-chat',
      'verification',
    ]);
  });

  it('shows Team Chat as its own More pill, open to every member', () => {
    // Founder direction 2026-11-16: team chat is a workspace of its own, not a
    // Team sub-tab (it left Team on 2026-10-31). No tier, capability or admin
    // flag: every signed-in team member can open it.
    const pill = WORKSPACE_NAV_PILLS.find((p) => p.id === 'team-chat');
    expect(pill?.label).toBe('Team Chat');
    expect(pill?.hidden).toBeUndefined();
    expect(pill?.railGroup).toBeUndefined();
    expect(pill?.requiredTier).toBeUndefined();
    expect(pill?.requiredCapability).toBeUndefined();
    expect(pill?.orgAdminOnly).toBeUndefined();
    expect(getItemState(pill!, FREE_TIER_CONTEXT, false).visible).toBe(true);
    expect(DASHBOARD_TAB_ACCENTS['team-chat']).toBe('#0891b2');
    expect(DASHBOARD_TAB_ACCENTS['team-chat']).not.toBe(DASHBOARD_TAB_ACCENTS.team);
  });

  it('gives Team Chat no WORKSPACE_NAV_ITEMS row, the way Home has none', () => {
    // Dishant, 2026-11-17. `WORKSPACE_NAV_ITEMS` feeds `NAV_ITEMS`, which Phil's
    // capability map and workspace atlas are measured against, and Team Chat is
    // a chat window with no Phil mode of its own. A row here would promise one.
    const itemIds = WORKSPACE_NAV_ITEMS.map((item) => item.id);
    expect(itemIds).not.toContain('team-chat');
    expect(itemIds).not.toContain('home');
  });

  it('keeps Phil registered but off the primary rail pills', () => {
    const phil = WORKSPACE_NAV_PILLS.find((p) => p.id === 'phil');
    expect(phil?.label).toBe('Phil');
    expect(phil?.hidden).toBe(true);
    expect(phil?.railGroup).toBeUndefined();
  });

  it('drops the separate Overview and Trail pills', () => {
    const ids = WORKSPACE_NAV_PILLS.map((p) => p.id);
    expect(ids).not.toContain('overview');
    expect(ids).not.toContain('trail');
  });

  it('shows the reshape pill set (Volunteers folded into Team; Phil and Impact config-hidden)', () => {
    const visibleIds = WORKSPACE_NAV_PILLS.filter((p) => !p.hidden).map((p) => p.id);
    expect(visibleIds).toEqual([
      // The signed-in landing tab since the 2026-10-27 reshape.
      'home',
      'grants',
      // Beachhead wedge: donor relationships ride next to grants.
      'donors',
      // Giving Map reconnected 2026-07-24 (was config-hidden pre-launch).
      'discovery-map',
      'programs',
      // Finances is in the rail: thesis requires the money surface visible;
      // orgs can ignore it. Not required to use.
      'financials',
      // Events restored 2026-07-28: event pins are part of the Giving Map story.
      'events',
      // Campaigns back under More (founder answer 2026-10-27).
      'campaigns',
      'team',
      // Team Chat: its own workspace under More (founder direction 2026-11-16).
      'team-chat',
      // Verification restored 2026-08-24 (founder direction: the claim story
      // ends with the org verifying itself, visibly, in the workspace).
      'verification',
    ]);
  });

  it('keeps phil and impact present but config-hidden (reversible)', () => {
    const phil = WORKSPACE_NAV_PILLS.find((p) => p.id === 'phil');
    const impact = WORKSPACE_NAV_PILLS.find((p) => p.id === 'impact');
    expect(phil?.hidden).toBe(true);
    expect(impact?.hidden).toBe(true);
  });

  it('keeps the Giving Map pill present and visible (reconnected 2026-07-24)', () => {
    const pill = WORKSPACE_NAV_PILLS.find((p) => p.id === 'discovery-map');
    expect(pill, 'pill discovery-map must stay in the list').toBeDefined();
    expect(pill?.hidden, 'Giving Map is reconnected, no longer config-hidden').toBeUndefined();
    expect(pill?.label).toBe('Giving Map');
  });

  it('has no Volunteers pill: folded into the Team workspace (2026-08-12)', () => {
    const pill = WORKSPACE_NAV_PILLS.find((p) => p.id === 'volunteers');
    expect(pill, 'volunteers left the rail; TeamView owns the Volunteers group').toBeUndefined();
  });

  it('shows the Events pill in the rail (restored 2026-07-28)', () => {
    const pill = WORKSPACE_NAV_PILLS.find((p) => p.id === 'events');
    expect(pill, 'pill events must stay in the list').toBeDefined();
    expect(pill?.hidden, 'Events is restored, no longer config-hidden').toBeUndefined();
    expect(pill?.label).toBe('Events');
  });

  it('shows Finances in the rail (thesis surface; optional to use)', () => {
    const finance = WORKSPACE_NAV_PILLS.find((p) => p.id === 'financials');
    expect(finance).toBeDefined();
    expect(finance?.hidden).toBeUndefined();
    // Plural since the 2026-10-27 reshape (founder answer to question 1).
    expect(finance?.label).toBe('Finances');
  });

  it('resolves Finance as visible for a free-tier org via getItemState', () => {
    const finance = WORKSPACE_NAV_PILLS.find((p) => p.id === 'financials');
    const state = getItemState(
      finance!,
      {
        allowedTabs: null,
        isAdmin: false,
        isDemo: false,
        isVideoClient: false,
        meetsTierRequirement: () => false,
        profileUserType: 'nonprofit_admin',
        userCapabilities: [],
        userEmail: 'person@rivercare.org',
      },
      false,
    );
    expect(state.visible).toBe(true);
    expect(state.locked).toBe(false);
    expect(state.badge).toBe('Limited');
  });

  it('resolves Phil as nav-hidden via getItemState (config-hide wins)', () => {
    // Volunteers was this test's specimen until it folded into Team
    // (2026-08-12), then campaigns until the reshape unhid it; phil is the
    // remaining config-hidden pill a person could otherwise open.
    const pill = WORKSPACE_NAV_PILLS.find((p) => p.id === 'phil');
    const state = getItemState(pill!, FREE_TIER_CONTEXT, false);
    expect(state.visible, 'phil must resolve nav-hidden').toBe(false);
  });

  it('resolves Events as visible on a free workspace (creating events is free)', () => {
    const pill = WORKSPACE_NAV_PILLS.find((p) => p.id === 'events');
    const state = getItemState(pill!, FREE_TIER_CONTEXT, false);
    expect(state.visible, 'events must resolve visible').toBe(true);
    expect(state.locked, 'events must not be locked on free').toBe(false);
  });

  it('keeps the Phil featured service visible (Phil interaction stays on)', () => {
    const phil = FEATURED_SERVICES.find((p) => p.id === 'phil');
    expect(phil).toBeDefined();
    expect(phil?.hidden).toBeUndefined();
  });

  it('every workspace pill carries non-empty one-line utility copy', () => {
    for (const pill of WORKSPACE_NAV_PILLS) {
      expect(pill.utility?.trim(), `pill ${pill.id} is missing utility copy`).toBeTruthy();
      expect(pill.utility).not.toContain('\n');
    }
  });

  it('utility copy stays descriptive (no claim phrases)', () => {
    for (const pill of WORKSPACE_NAV_PILLS) {
      expect(pill.utility ?? '').not.toMatch(/AI-powered|saves you hours/i);
    }
  });

  it('includes the Compliance pill with no tier flags (compliance is free)', () => {
    for (const list of [WORKSPACE_NAV_PILLS, WORKSPACE_NAV_ITEMS]) {
      const verification = list.find((p) => p.id === 'verification');
      expect(verification).toBeDefined();
      // Renamed 2026-09-07. The route id stays `verification` so links survive;
      // the pill reads Compliance because that is what the tab now leads with.
      expect(verification?.label).toBe('Compliance');
      expect(verification?.requiredTier).toBeUndefined();
      expect(verification?.freeLimited).toBeUndefined();
      expect(verification?.orgAdminOnly).toBe(true);
    }
  });

  it('keeps pill order static and tier-independent', () => {
    // Post Home convergence: overview and trail merged into the home pill.
    expect(WORKSPACE_NAV_PILLS.map((p) => p.id)).toEqual([
      'home',
      'phil',
      'grants',
      'donors',
      'discovery-map',
      'programs',
      'financials',
      'events',
      'campaigns',
      'impact',
      'team',
      'team-chat',
      'verification',
    ]);
  });
});

describe('org-admin nav scoping (getItemState)', () => {
  const verificationPill = WORKSPACE_NAV_PILLS.find((p) => p.id === 'verification');
  const platformAdminItem = WORKSPACE_NAV_ITEMS.find((p) => p.id === 'platform-admin');
  const baseContext = {
    allowedTabs: null,
    isAdmin: false,
    isDemo: false,
    isVideoClient: false,
    meetsTierRequirement: () => false,
    profileUserType: 'nonprofit_admin' as string | null,
    userCapabilities: [] as string[],
    userEmail: 'person@rivercare.org',
  };

  it('hides orgAdminOnly items from non-admin staff', () => {
    expect(getItemState(verificationPill!, baseContext, false).visible).toBe(false);
  });

  it('shows orgAdminOnly items to org leadership even when no tier requirement is met', () => {
    // Verification was this test's specimen until it was config-hidden on
    // 2026-08-05. A hidden pill can never be visible, so keeping it here would
    // have turned a real assertion into one that passes for the wrong reason.
    // getItemState is asked about the definition directly instead.
    const orgAdminItem = { ...verificationPill!, hidden: false };
    const state = getItemState(orgAdminItem, { ...baseContext, isAdmin: true }, false);
    expect(state.visible).toBe(true);
    expect(state.locked).toBe(false);
    expect(state.badge).toBeNull();
  });

  it('keeps platform adminOnly items platform-strict (org leadership is not enough)', () => {
    expect(getItemState(platformAdminItem!, { ...baseContext, isAdmin: true }, false).visible).toBe(
      false,
    );
    expect(
      getItemState(
        platformAdminItem!,
        { ...baseContext, isAdmin: true, profileUserType: 'platform_admin' },
        false,
      ).visible,
    ).toBe(true);
  });
});

describe('workspace nav items and featured services (Home convergence)', () => {
  it('nav-hides trail while keeping the row; volunteers row is gone (folded into Team)', () => {
    const byId = new Map(WORKSPACE_NAV_ITEMS.map((item) => [item.id, item]));
    expect(byId.get('trail')?.hidden).toBe(true);
    // Rows stay present so the hide is a config flip, not a deletion.
    expect(byId.has('trail')).toBe(true);
    // Volunteers folded into the Team workspace 2026-08-12; the id aliases to
    // `team` in normalizeDashboardTab and WORKSPACE_ALIASES, so it needs no row.
    expect(byId.has('volunteers')).toBe(false);
  });

  it('shows donors in the workspace nav (beachhead wedge, no tier flags on the nav row)', () => {
    const donors = WORKSPACE_NAV_ITEMS.find((item) => item.id === 'donors');
    expect(donors).toBeDefined();
    expect(donors?.hidden).toBeUndefined();
    expect(donors?.requiredTier).toBeUndefined();
  });

  it('removes the marketing featured service and restores events', () => {
    const byId = new Map(FEATURED_SERVICES.map((item) => [item.id, item]));
    // Marketing tab removed entirely (founder direction 2026-07): no nav row, no view.
    expect(byId.has('marketing')).toBe(false);
    // Events restored to the nav 2026-07-28 (founder direction).
    expect(byId.has('events')).toBe(true);
    expect(byId.get('events')?.hidden).toBeUndefined();
  });

  it('gives Home the signature gold accent', () => {
    expect(DASHBOARD_TAB_ACCENTS.home).toBe('#D4AF37');
  });
});
