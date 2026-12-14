export type OrgMapMember = {
  id: string;
  profile_id?: string | null;
  role?: string | null;
  job_title?: string | null;
  department?: string | null;
  proposed_position?: string | null;
  status?: string | null;
  dashboard_allowed_tabs?: string[] | null;
  /** nonprofit_team.id of their manager within this org, if set */
  reports_to_team_member_id?: string | null;
  profiles?: {
    full_name?: string | null;
    first_name?: string | null;
    avatar_url?: string | null;
    email?: string | null;
  } | null;
  email?: string | null;
};
