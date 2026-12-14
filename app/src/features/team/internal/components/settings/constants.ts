import { TEAM_ROLE_TIER } from '@lib/teamRoleTiers';

export const TOP_TEAM_MANAGER_TIER = 1;

// Tier map lives in @lib/teamRoleTiers, kept in lockstep with the DB function
// public.nonprofit_team_role_tier (migration 20260706081144).
export const ROLE_TIER = TEAM_ROLE_TIER;

export const getRoleTier = (role, fallback = Number.POSITIVE_INFINITY) =>
  ROLE_TIER[role] ?? fallback;

export const formatRoleLabel = (role) =>
  (role || 'staff').replace(/_/g, ' ').replace(/\b\w/g, (char) => char.toUpperCase());

export const canManageTeamRoster = (actorRole) => getRoleTier(actorRole) <= TOP_TEAM_MANAGER_TIER;

export const canAssignTeamRole = (actorRole, targetRole) => {
  const actorTier = getRoleTier(actorRole);
  const targetTier = getRoleTier(targetRole, TOP_TEAM_MANAGER_TIER);
  return actorTier <= TOP_TEAM_MANAGER_TIER && actorTier < targetTier;
};

export const canManageTeamMemberAccess = ({ actorRole, targetRole, isSelf = false }) => {
  if (isSelf) return false;
  return canAssignTeamRole(actorRole, targetRole);
};

export const getProtectedRoleReason = ({ actorRole, targetRole, isSelf = false }) => {
  if (isSelf) return 'You cannot change your own access';
  if (!canManageTeamRoster(actorRole)) return 'Only administrators can change team access';

  const actorTier = getRoleTier(actorRole);
  const targetTier = getRoleTier(targetRole, TOP_TEAM_MANAGER_TIER);

  if (actorTier === targetTier) {
    return "Administrators cannot change each other's access";
  }

  if (actorTier > targetTier) {
    return `Your role cannot manage ${formatRoleLabel(targetRole).toLowerCase()} access`;
  }

  return 'You can only manage members below your privilege tier';
};

export const ROLE_COLORS = {
  founder: '#D4AF37',
  owner: '#D4AF37',
  executive_director: '#E67E22',
  board_chair: '#C0392B',
  admin: '#E74C3C',
  board_member: '#C0392B',
  director: '#3498DB',
  development_director: '#2980B9',
  program_director: '#16A085',
  finance: '#16A34A',
  operations: '#7C3AED',
  manager: '#9B59B6',
  staff: '#27AE60',
  volunteer: '#95A5A6',
  intern: '#1ABC9C',
};

export const AVAILABLE_CAPABILITIES = [
  {
    id: 'feature:core_dashboard',
    label: 'Core Dashboard',
    desc: 'Access the main overview dashboard and charts.',
  },
  {
    id: 'feature:impact_crm',
    label: 'Impact CRM',
    desc: 'Manage basic organizational data, volunteers, programs, and events.',
  },
  {
    id: 'feature:financial_command_center',
    label: 'Financial Management',
    desc: 'Access transactions, budgets, and sensitive pay data.',
  },
  {
    id: 'feature:grant_orchestrator',
    label: 'Grant Orchestrator',
    desc: 'Find, track, and apply for grant opportunities.',
  },
  {
    id: 'feature:discovery_map',
    label: 'Discovery Map',
    desc: 'View global intelligence on donors, funds, and analytics.',
  },
  {
    id: 'feature:campaign_manager',
    label: 'Campaign Manager',
    desc: 'Create and broadcast outreach campaigns and events.',
  },
  {
    id: 'feature:team_management',
    label: 'Team Management',
    desc: 'View and manage staff team members. For roles below admin, also grants sending team invitations (to roles below their own).',
  },
  {
    id: 'feature:volunteer_management',
    label: 'Volunteer Management',
    desc: 'View and manage volunteers.',
  },
  {
    id: 'feature:video_portal',
    label: 'Video Projects',
    desc: 'Access the video client portal (if applicable).',
  },
  {
    id: 'feature:impact_reporting',
    label: 'Impact Reporting',
    desc: 'View granular verified impact metric reports.',
  },
  { id: 'feature:phil_ai', label: 'Phil AI', desc: 'Access the organizational AI assistant.' },
  {
    id: 'feature:settings_admin',
    label: 'Settings',
    desc: 'Access organizational and overarching settings.',
  },
];

export const ROLES = [
  { value: 'admin', label: 'Admin', desc: 'Full operational access, no billing' },
  { value: 'manager', label: 'Manager', desc: 'Department & program oversight' },
  { value: 'staff', label: 'Staff', desc: 'Standard data entry and tasks' },
  { value: 'volunteer', label: 'Volunteer', desc: 'Limited portal access only' },
  { value: 'intern', label: 'Intern', desc: 'Very limited access for training roles' },
];

export const getAssignableRoles = (actorRole) =>
  ROLES.filter((role) => canAssignTeamRole(actorRole, role.value));
