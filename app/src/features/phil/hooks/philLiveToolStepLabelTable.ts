/**
 * The Phil 3.5 step-row copy table: tool name to its plain-language label.
 *
 * Source: the "Tool labels and icons" board on the Phil 3.5 design canvas. Each
 * label is the running phrase in sentence case, led by an -ing verb and without
 * the ellipsis ("Ranking your top donors"). The row adds the ellipsis while the
 * step runs and drops it when it finishes; a failed step reads "Couldn't" plus
 * the base verb, which `PHIL_STEP_VERB_BASE` supplies. Every label's first word
 * must be in that map; `philLiveToolStepLabels.test.ts` pins it, so a new label
 * with a new verb fails the build instead of rendering "Couldn't Tallying".
 *
 * The board's "[program name]" style specifics need the tool input, which the
 * stream does not carry today, so those rows use the generic phrase. Never the
 * raw tool name.
 */

export const PHIL_STEP_TOOL_LABELS: Readonly<Record<string, string>> = {
  // Donors
  list_top_donors: 'Ranking your top donors',
  list_lapsed_donors: "Finding donors who've lapsed",
  list_unthanked_gifts: "Checking which gifts haven't been thanked",
  list_recent_donations: 'Reading recent donations',
  get_giving_summary: 'Reading your giving summary',
  list_donor_call_list: 'Building your call list',
  list_donations: 'Reading your donations',
  list_donors: 'Reading your donors',
  // Finance
  list_recent_transactions: 'Reading recent transactions',
  get_burn_summary: 'Checking your monthly spending',
  get_financial_summary: 'Reading your finances',
  get_board_money_pack: 'Pulling your board finances pack',
  get_reporting_readiness: "Checking what's ready to report",
  get_program_cost_snapshot: 'Reading program costs',
  get_integration_status: 'Checking your connections',
  list_funds: 'Reading your funds',
  list_budgets: 'Reading your budgets',
  // Programs
  list_active_programs: 'Reviewing your programs',
  list_programs: 'Reviewing your programs',
  get_program_detail: 'Reading your program',
  get_program: 'Reading your program',
  list_program_artifacts: 'Reading program files',
  get_program_surface_activity: 'Checking recent program activity',
  list_program_campaigns: 'Reading program campaigns',
  // Grants
  list_open_grants: 'Checking your open grants',
  list_awarded_grants: 'Reading awarded grants',
  list_grant_allocations: 'Reading how grants are allocated',
  list_grant_applications: 'Reading your applications',
  review_grant_application: 'Reviewing your application',
  // Campaigns, Team, Events
  list_active_campaigns: 'Reviewing active campaigns',
  list_campaigns: 'Reviewing your campaigns',
  list_team_members: 'Checking your team',
  get_team_context: 'Checking your team',
  list_volunteers: 'Reading your volunteers',
  list_coordination_loops: 'Checking volunteer enquiries',
  list_recent_events: 'Reviewing your events',
  list_events: 'Reviewing your events',
  check_org_calendar: 'Checking the team calendar',
  // Giving Map, Verification, Home
  get_map_presence: 'Checking your Giving Map listing',
  list_nearby_orgs: 'Finding organizations nearby',
  get_verification_status: 'Checking your verification',
  list_verification_attestations: 'Reading verification records',
  get_compliance_posture: 'Checking compliance',
  list_open_work_items: 'Checking what needs you',
  // Flag-gated thread reads (T24)
  get_activity_digest: 'Reading what changed across workspaces',
  get_teammate_activity: 'Reading the history',
  who_can_do: 'Checking who can do this',
  // Reads outside the closed surface map
  search_knowledge: 'Searching your Memory',
  recall_memory: 'Recalling what we discussed',
  get_nonprofit_profile: 'Reading your organization profile',
  read_grant_writing_skill: 'Reading the grant writing guide',
  // Loading a domain's tools mid-turn (the pack deferral round)
  load_tools: 'Finding the right tools',
  // Actions and skills
  stage_widget_create: 'Preparing a new card for your approval',
  apply_plan: 'Preparing your plan for approval',
  start_orchestration: 'Starting a longer job',
  propose_background_task: 'Planning a background task',
  run_skill: 'Running a skill',
  invoke_skill: 'Running a skill',
  generate_loi: 'Drafting a letter of intent',
  draft_loi: 'Drafting a letter of intent',
  generate_document: 'Drafting a document',
  grant_writing_playbook: 'Following your grant playbook',
  // Always-On Agent 12-box tools
  run_computer_sandbox: 'Running a sandbox calculation',
  generate_workspace_file: 'Building your workspace file',
  schedule_cloud_agent: 'Starting a background watch',
  generate_visual_asset: 'Drafting your visual asset',
  record_workspace_walkthrough: 'Building a screen walkthrough',
  // Autonomous onboarding & specialist sub-agents
  discover_org_programs: 'Finding your programs',
  discover_org_financials: 'Pulling your Form 990 financial records',
  match_initial_grants: 'Finding matching grant opportunities',
  setup_tailored_workspaces: 'Building your tailored workspaces',
  delegate_to_programs: 'Finding your programs',
  delegate_to_auditor: 'Reviewing your financial records',
  delegate_to_grants: 'Finding matching grants',
  delegate_to_compliance: 'Checking your compliance deadlines',
  delegate_to_development: 'Reviewing your donor outreach',
  delegate_to_board: 'Preparing your board packet',
};

/** The label for any write-verb tool the table does not name (`stage_*`, `create_*`, ...). */
export const PHIL_STEP_ACTION_LABEL = 'Preparing an action for your approval';

/** -ing verb (as it leads a label) to its base form, for the "Couldn't ..." line. */
export const PHIL_STEP_VERB_BASE: Readonly<Record<string, string>> = {
  Building: 'build',
  Checking: 'check',
  Drafting: 'draft',
  Finding: 'find',
  Following: 'follow',
  Planning: 'plan',
  Preparing: 'prepare',
  Pulling: 'pull',
  Ranking: 'rank',
  Reading: 'read',
  Recalling: 'recall',
  Reviewing: 'review',
  Running: 'run',
  Searching: 'search',
  Starting: 'start',
};
