/**
 * Client-side mirror of Phil's 12-box Always-On Agent capability suite and
 * 5-Tier Tool Necessity Hierarchy across the Mind Light Workspace and iMessage.
 */

export type AlwaysOnCapabilityId =
  | 'shell'
  | 'files'
  | 'browser'
  | 'desktop'
  | 'memory'
  | 'skills'
  | 'helper_agents'
  | 'cloud_agents'
  | 'app_connectors'
  | 'web_search'
  | 'image_generation'
  | 'screen_recording';

export type AlwaysOnNecessityTier =
  | '0_zero_tool'
  | '1_memory_world_model'
  | '2_web_connectors'
  | '3_compute_subagents'
  | '4_heavy_media_cloud';

export interface AlwaysOnCapabilitySpec {
  id: AlwaysOnCapabilityId;
  label: string;
  tier: AlwaysOnNecessityTier;
  surfaceLabel: string;
  workspaceCapability: string;
  imessageCapability: string;
  primaryTools: readonly string[];
}

export const ALWAYS_ON_AGENT_CAPABILITIES: readonly AlwaysOnCapabilitySpec[] = [
  {
    id: 'memory',
    label: 'Memory',
    tier: '1_memory_world_model',
    surfaceLabel: 'Memory',
    workspaceCapability:
      'Grounded org record, team roles, institutional memory, and prior decisions.',
    imessageCapability:
      'Persistent cross-channel memory between text threads and the web workspace.',
    primaryTools: ['search_knowledge', 'recall_memory', 'get_nonprofit_profile'],
  },
  {
    id: 'skills',
    label: 'Skills',
    tier: '1_memory_world_model',
    surfaceLabel: 'Skills',
    workspaceCapability:
      '6-item multi-phase creation discovery (Events, Programs, Grants, Board Reports, Grant Reports, 1099s) and domain playbooks.',
    imessageCapability: 'Conversational multi-turn discovery and drafting directly over iMessage.',
    primaryTools: ['run_skill', 'invoke_skill', 'read_grant_writing_skill', 'generate_loi'],
  },
  {
    id: 'web_search',
    label: 'Web search',
    tier: '2_web_connectors',
    surfaceLabel: 'Web Search',
    workspaceCapability:
      'Live IRS Form 990-PF, Grants.gov, foundation RFP, and geographic sector search.',
    imessageCapability:
      'Fast, citation-backed funder and regulatory lookups formatted for mobile reading.',
    primaryTools: ['web_search', 'search_grants'],
  },
  {
    id: 'browser',
    label: 'Browser',
    tier: '2_web_connectors',
    surfaceLabel: 'Browser',
    workspaceCapability: 'Headless NOFO, portal guideline, and funder website reader.',
    imessageCapability:
      'Reads URLs texted by the user and returns eligibility + deadline summaries.',
    primaryTools: ['web_fetch', 'browse_funder_page'],
  },
  {
    id: 'app_connectors',
    label: 'App connectors',
    tier: '2_web_connectors',
    surfaceLabel: 'Connectors',
    workspaceCapability:
      'Plaid, QuickBooks, Stripe, Gusto, Google Drive, Eventbrite, and Candid syncs.',
    imessageCapability: 'Live balance, payout, and sync-health checks from connected systems.',
    primaryTools: ['get_integration_status', 'list_recent_transactions', 'get_financial_summary'],
  },
  {
    id: 'desktop',
    label: 'Desktop',
    tier: '2_web_connectors',
    surfaceLabel: 'Workspace UI',
    workspaceCapability:
      'Direct workspace navigation, modal opening, form patching, and staged cards.',
    imessageCapability:
      'Deep-links into exact workspace views or stages approval cards for one-tap review.',
    primaryTools: ['apply_plan', 'stage_loi'],
  },
  {
    id: 'shell',
    label: 'Shell',
    tier: '3_compute_subagents',
    surfaceLabel: 'Computer Sandbox',
    workspaceCapability:
      'Isolated deterministic compute sandbox for 990 functional-expense math, burn-rate modeling, and CSV reconciliation.',
    imessageCapability:
      'Runs exact financial and grant-match calculations in the background and texts the verified numbers.',
    primaryTools: ['run_computer_sandbox'],
  },
  {
    id: 'files',
    label: 'Files',
    tier: '3_compute_subagents',
    surfaceLabel: 'Workspace Files',
    workspaceCapability:
      'Reads PDFs/CSVs/DOCX and generates downloadable board packets, grant narratives, and 1099 CSV exports.',
    imessageCapability:
      'Ingests photos/PDFs texted to Phil and returns clean downloadable files or links.',
    primaryTools: ['generate_workspace_file', 'generate_document', 'list_program_artifacts'],
  },
  {
    id: 'helper_agents',
    label: 'Helper agents',
    tier: '3_compute_subagents',
    surfaceLabel: 'Helper Agents',
    workspaceCapability:
      'Spawns parallel domain sub-agents (Finance Auditor, Grant Compliance Reviewer, Donor Steward) for multi-domain synthesis.',
    imessageCapability: 'Coordinates specialist sub-agents behind a single unified text reply.',
    primaryTools: ['start_orchestration'],
  },
  {
    id: 'cloud_agents',
    label: 'Cloud agents',
    tier: '4_heavy_media_cloud',
    surfaceLabel: 'Cloud Agent',
    workspaceCapability:
      'Always-on scheduled background watches for grant deadlines, cash-runway alerts, and compliance renewals.',
    imessageCapability:
      'Proactive iMessage nudges when a watched grant deadline, audit threshold, or donor lapse triggers.',
    primaryTools: ['schedule_cloud_agent'],
  },
  {
    id: 'image_generation',
    label: 'Image generation',
    tier: '4_heavy_media_cloud',
    surfaceLabel: 'Visual Studio',
    workspaceCapability:
      'Generates campaign hero visuals, impact report graphics, and event flyers.',
    imessageCapability:
      'Generates and sends campaign/event visuals directly as iMessage media attachments.',
    primaryTools: ['generate_visual_asset'],
  },
  {
    id: 'screen_recording',
    label: 'Screen recording',
    tier: '4_heavy_media_cloud',
    surfaceLabel: 'Screen Walkthrough',
    workspaceCapability:
      'Captures guided visual walkthroughs of workspace workflows and audit trails for board or staff training.',
    imessageCapability:
      'Sends short visual walkthrough clips showing how a workflow or reconciliation was completed.',
    primaryTools: ['record_workspace_walkthrough'],
  },
] as const;

export const ALWAYS_ON_TOOL_SURFACE_LABELS: Readonly<Record<string, string>> = {
  run_computer_sandbox: 'Computer Sandbox',
  generate_workspace_file: 'Workspace Files',
  schedule_cloud_agent: 'Cloud Agent',
  generate_visual_asset: 'Visual Studio',
  record_workspace_walkthrough: 'Screen Walkthrough',
};

export function resolveAlwaysOnCapabilityForTool(toolName: string): AlwaysOnCapabilitySpec | null {
  const normalized = toolName.trim().toLowerCase();
  if (!normalized) return null;
  for (const spec of ALWAYS_ON_AGENT_CAPABILITIES) {
    if (spec.primaryTools.includes(normalized)) return spec;
  }
  return null;
}

export function resolveAlwaysOnSurfaceLabel(toolName: string): string | null {
  const normalized = toolName.trim().toLowerCase();
  return ALWAYS_ON_TOOL_SURFACE_LABELS[normalized] ?? null;
}

export function classifyClientToolNecessityTier(prompt: string): AlwaysOnNecessityTier {
  const q = prompt.trim();
  if (!q) return '0_zero_tool';
  if (
    /\b(generate\s+(?:an?\s+)?(?:image|graphic|flyer|poster|banner|visual)|create\s+(?:an?\s+)?(?:event\s+flyer|campaign\s+graphic)|screen\s*record|record\s+(?:a\s+)?walkthrough|watch\s+every\s+(?:day|week|Monday|morning)|background\s+(?:agent|monitor|watch)|alert\s+me\s+when)\b/i.test(
      q,
    )
  ) {
    return '4_heavy_media_cloud';
  }
  if (
    /\b(calculate|reconcile|functional\s+expense\s+allocation|runway\s+projection|variance\s+table|export\s+(?:a\s+)?(?:csv|docx|pdf|packet)|generate\s+(?:a\s+)?(?:file|spreadsheet|packet)|helper\s+agent|parallel\s+audit)\b/i.test(
      q,
    )
  ) {
    return '3_compute_subagents';
  }
  if (
    /\b(https?:\/\/|search\s+the\s+web|find\s+(?:new\s+)?(?:grants|funders|foundations)|990-?pf|grants\.gov|plaid|quickbooks|stripe|gusto|eventbrite|open\s+the\s+.*tab)\b/i.test(
      q,
    )
  ) {
    return '2_web_connectors';
  }
  if (
    /^(?:hi|hello|hey|thanks|thank\s+you|good\s+(?:morning|afternoon|evening)|what\s+is\s+a\s+501\(c\)\(3\)|what\s+does\s+restricted\s+fund\s+mean)\b/i.test(
      q,
    ) &&
    !/\b(our|my|we|current|active|balance|donor|grant|program|board|1099)\b/i.test(q)
  ) {
    return '0_zero_tool';
  }
  return '1_memory_world_model';
}
