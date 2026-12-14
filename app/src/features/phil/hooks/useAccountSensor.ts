import { useMemo } from 'react';

/**
 * useAccountSensor — Phil's deterministic "sensor" system.
 *
 * Inspects the nonprofit's data footprint and returns a structured
 * report of what's been set up, what's missing, and what Phil
 * should proactively suggest.
 *
 * @param {Object}  nonprofit   – The active nonprofit record
 * @param {Object}  opts        – { donations, events, volunteers, team }
 * @returns {Object} sensor report
 */
export const useAccountSensor = (
  nonprofit,
  { donations = [], events = [], volunteers = [], team = [] } = {},
) => {
  return useMemo(() => {
    const np = nonprofit || {};
    const hour = new Date().getHours();

    // ── Time-of-Day Greeting ──────────────────────────────────
    let greeting;
    if (hour < 12) greeting = 'Good morning';
    else if (hour < 17) greeting = 'Good afternoon';
    else greeting = 'Good evening';

    // ── Profile Completeness ─────────────────────────────────
    const profileFields = {
      name: !!np.name,
      ein: !!np.ein,
      mission: !!np.mission_statement,
      location: !!(np.location?.city || np.location?.state),
      focusAreas: !!(np.focus_areas?.length > 0),
      logo: !!np.logo_url,
      website: !!np.website,
    };
    const profileScore = Object.values(profileFields).filter(Boolean).length;
    const profileTotal = Object.keys(profileFields).length;
    const profileComplete = profileScore === profileTotal;

    // ── Module Activation ────────────────────────────────────
    const modules = {
      donations: donations.length > 0,
      events: events.length > 0,
      volunteers: volunteers.length > 0,
      team: team.length > 1, // More than just the owner
      programs: false, // Will be checked via separate query in Phil
    };

    const activeModules = Object.entries(modules)
      .filter(([, v]) => v)
      .map(([k]) => k);
    const missingModules = Object.entries(modules)
      .filter(([, v]) => !v)
      .map(([k]) => k);

    // ── Setup Level Classification ───────────────────────────
    let setupLevel;
    if (profileScore <= 2 && activeModules.length === 0) {
      setupLevel = 'brand-new'; // Just signed up
    } else if (profileScore <= 4 || activeModules.length <= 1) {
      setupLevel = 'getting-started'; // Has some basics
    } else if (!profileComplete || activeModules.length < 3) {
      setupLevel = 'building'; // Getting there
    } else {
      setupLevel = 'established'; // Well set up
    }

    // ── Priority Suggestions ─────────────────────────────────
    const suggestions = [];

    if (!profileFields.mission) {
      suggestions.push({
        id: 'add-mission',
        icon: 'FileText',
        label: 'Add your mission statement',
        description: 'This helps Phil find better grants and write compelling proposals.',
        action: 'settings:profile',
        priority: 1,
      });
    }
    if (!profileFields.ein) {
      suggestions.push({
        id: 'add-ein',
        icon: 'Shield',
        label: 'Add your EIN',
        description: 'Required for grant applications and donor tax receipts.',
        action: 'settings:profile',
        priority: 1,
      });
    }
    if (!modules.donations) {
      suggestions.push({
        id: 'first-donation',
        icon: 'Heart',
        label: 'Record your first donation',
        description: 'I can help you import donors or create your first entry.',
        action: 'chat:import-donors',
        priority: 2,
      });
    }
    if (!modules.events) {
      suggestions.push({
        id: 'first-event',
        icon: 'Calendar',
        label: 'Plan your first event',
        description: "Tell me what kind of event and I'll help set it up.",
        action: 'chat:create-event',
        priority: 2,
      });
    }
    if (!modules.team) {
      suggestions.push({
        id: 'invite-team',
        icon: 'Users',
        label: 'Invite your team',
        description: 'Add team members so everyone can collaborate.',
        action: 'team',
        priority: 3,
      });
    }

    // ── Agency-oriented suggestions (for accounts with some data) ──
    if (modules.donations) {
      suggestions.push({
        id: 'analyze-donors',
        icon: 'Heart',
        label: 'Analyze my donor trends',
        description: "I'll identify your top donors, retention rates, and lapsed giving.",
        action: 'chat:Analyze my donor trends and identify any lapsed donors',
        priority: 4,
      });
    }

    if (profileFields.mission) {
      suggestions.push({
        id: 'find-grants',
        icon: 'FileText',
        label: 'Find grants we qualify for',
        description: "I'll search our database and match grants to your mission.",
        action: "chat:Find grants we're eligible for based on our mission",
        priority: 4,
      });
    }

    suggestions.push({
      id: 'quarterly-plan',
      icon: 'Calendar',
      label: 'What should we focus on this quarter?',
      description: 'Cross-tab analysis with prioritized recommendations.',
      action: 'chat:What should we focus on this quarter? Give me a strategic overview.',
      priority: 5,
    });

    if (!modules.events && modules.donations) {
      suggestions.push({
        id: 'plan-fundraiser',
        icon: 'Calendar',
        label: 'Plan a fundraising event',
        description: "I'll draft the whole event setup for your review.",
        action: 'chat:Help me plan a fundraising event for our donors',
        priority: 5,
      });
    }

    // The board document is the Report Studio board package under
    // Finance > Reporting (decided 2026-09-23), so this opens that tab rather
    // than asking Phil to compose a second, parallel board report in chat.
    suggestions.push({
      id: 'board-package',
      icon: 'FileText',
      label: 'Prepare the board package',
      description: 'Open Report Studio in Finance > Reporting to build the board package.',
      action: 'financials:reports',
      priority: 6,
    });

    // Sort by priority
    suggestions.sort((a, b) => a.priority - b.priority);

    return {
      greeting,
      setupLevel,
      profileScore,
      profileTotal,
      profileComplete,
      profileFields,
      modules,
      activeModules,
      missingModules,
      suggestions: suggestions.slice(0, 5), // Max 5 suggestions to showcase agency
      stats: {
        donationCount: donations.length,
        eventCount: events.length,
        volunteerCount: volunteers.length,
        teamSize: team.length,
      },
    };
  }, [nonprofit, donations, events, volunteers, team]);
};
