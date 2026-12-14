/**
 * Client-side fallback when onboarding-orchestrate is unreachable.
 * Mirrors supabase/functions/onboarding-orchestrate/heuristics.ts.
 */
export type PortfolioHeuristic = {
  jobTitle: string;
  department: string;
  adminIntent: boolean;
  teamRoleKey: string;
};

const ROLE_MAP: Record<string, PortfolioHeuristic> = {
  'executive director': {
    jobTitle: 'Executive Director',
    department: 'Executive',
    adminIntent: true,
    teamRoleKey: 'executive_director',
  },
  'board member': {
    jobTitle: 'Board Member',
    department: 'Board',
    adminIntent: true,
    teamRoleKey: 'board_member',
  },
  'program staff': {
    jobTitle: 'Program Staff',
    department: 'Programs',
    adminIntent: false,
    teamRoleKey: 'staff',
  },
  'development officer': {
    jobTitle: 'Development Officer',
    department: 'Development',
    adminIntent: true,
    teamRoleKey: 'development_director',
  },
  'communications manager': {
    jobTitle: 'Communications Manager',
    department: 'Communications',
    adminIntent: false,
    teamRoleKey: 'communications',
  },
  'volunteer lead': {
    jobTitle: 'Volunteer Lead',
    department: 'Volunteer Operations',
    adminIntent: false,
    teamRoleKey: 'volunteer_coordinator',
  },
  other: {
    jobTitle: 'Other',
    department: 'Operations',
    adminIntent: false,
    teamRoleKey: 'staff',
  },
};

export function resolvePortfolioHeuristicClient(positionTitle: string): PortfolioHeuristic {
  const key = positionTitle.trim().toLowerCase();
  return ROLE_MAP[key] ?? ROLE_MAP.other;
}
