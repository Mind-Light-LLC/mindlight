/**
 * Phil's work-tool registry, Tool Necessity Hierarchy, and `run_computer_sandbox`
 * read-tool builder.
 *
 * Maps the work tools Phil really has (Calculator, Documents, Browser, Desktop
 * navigation, Skills, Helper agents, App connectors, Web search) onto its one
 * runtime across the Mind Light Workspace and iMessage, and orders them so Phil
 * never reaches for a heavier tool when a lighter tier answers the turn.
 * No direct I/O, no `any`, no em dashes.
 */

import {
  executeRunComputerSandbox,
  RUN_COMPUTER_SANDBOX_TOOL_NAME,
  RUN_SANDBOX_DESCRIPTION,
  RUN_SANDBOX_PROPERTIES,
} from './runComputerSandboxTool.io.ts';
import type { PhilSandboxWorkerPort } from './sandboxWorker.io.ts';
import type { AgentReadTool } from './types.ts';

export { RUN_COMPUTER_SANDBOX_TOOL_NAME };

export type AlwaysOnBoxId =
  | 'shell'
  | 'files'
  | 'browser'
  | 'desktop'
  | 'skills'
  | 'helper_agents'
  | 'app_connectors'
  | 'web_search';

export type ToolNecessityTier =
  '0_zero_tool' | '1_memory_world_model' | '2_web_connectors' | '3_compute_subagents';

export interface AlwaysOnBoxSpec {
  readonly id: AlwaysOnBoxId;
  readonly label: string;
  readonly necessityTier: ToolNecessityTier;
  readonly toolNames: readonly string[];
  readonly whenToUse: string;
  readonly whenNotToUse: string;
  readonly workspaceSurface: string;
  readonly imessageSurface: string;
}

export const ALWAYS_ON_NEW_TOOL_NAMES: readonly string[] = [RUN_COMPUTER_SANDBOX_TOOL_NAME];

const box = (
  id: AlwaysOnBoxId,
  label: string,
  necessityTier: ToolNecessityTier,
  toolNames: readonly string[],
  whenToUse: string,
  whenNotToUse: string,
  workspaceSurface: string,
  imessageSurface: string,
): AlwaysOnBoxSpec => ({
  id,
  label,
  necessityTier,
  toolNames,
  whenToUse,
  whenNotToUse,
  workspaceSurface,
  imessageSurface,
});

export const ALWAYS_ON_TOOLBOX_REGISTRY: readonly AlwaysOnBoxSpec[] = [
  box(
    'shell',
    'Calculator',
    '3_compute_subagents',
    [RUN_COMPUTER_SANDBOX_TOOL_NAME],
    'Exact totals and averages, cent-exact Form 990 functional expense splits, grant burn projections, and donor CSV cleaning over figures or CSV rows in hand.',
    'Never invoke for single-number lookups already in the org rollup.',
    'The computed figures, Form 990 percentages, grant burn variance, or cleaned CSV summary with provenance.',
    'The computed figures and variance or CSV summary in plain text.',
  ),
  box(
    'files',
    'Documents',
    '1_memory_world_model',
    ['search_org_knowledge', 'open_passage', 'recall_memory'],
    'Reading uploaded organization documents (PDFs, CSVs, award letters), opening the passage around an excerpt, and recalling durable organization memory.',
    'Do not search documents when the answer is already in workspace records.',
    'Knowledge Hub citation with the passage it came from or recalled durable memory.',
    'Short quote with the document name or recalled memory summary.',
  ),
  box(
    'browser',
    'Browser',
    '2_web_connectors',
    ['browse_public_page'],
    'Inspecting specific funder portals, NOFO pages, foundation 990-PF filings, or charity registry pages.',
    'Do not browse when the fact is already in workspace records or sector corpus.',
    'Fenced external page summary with source domain attribution.',
    'Concise takeaways with direct clickable URL.',
  ),
  box(
    'desktop',
    'Desktop',
    '1_memory_world_model',
    ['navigate_user', 'open_record'],
    'Opening a workspace tab, focusing a specific grant/donor/transaction record, or guiding the user across screens.',
    'Never move the user screen unprompted during a pure Q&A turn.',
    'Live dashboard tab switch or record drawer open.',
    'Canonical https://mindlight.studio/dashboard?tab=... deep link.',
  ),
  box(
    'skills',
    'Skills',
    '1_memory_world_model',
    [
      'skill_builder',
      'emit_workspace_card',
      'list_active_monitors',
      'stage_monitor_commit',
      'retire_monitor_commit',
    ],
    'Executing or saving repeatable nonprofit playbooks, rendering provenance-cited editable review cards, and inspecting, staging, or retiring governed standing watches across Grants, Finance, and Donors.',
    'Do not build a new skill for a one-off question or emit ungrounded cards.',
    'Editable review card, standing watch proposal card, or composer slash-skill recipe card with approval gate.',
    'Triggerable by natural text command with approval confirmation.',
  ),
  box(
    'helper_agents',
    'Helper agents',
    '3_compute_subagents',
    ['delegate_to_auditor', 'delegate_to_grants', 'delegate_to_compliance'],
    'Decomposing complex multi-domain turns (simultaneous 990 compliance audit + grant narrative review + financial reconciliation).',
    'Never spawn a sub-agent for a single-table read or simple draft.',
    'Live sub-agent step strip + unified cited synthesis.',
    'Single cohesive reply synthesized from the specialist findings.',
  ),
  box(
    'app_connectors',
    'App connectors',
    '2_web_connectors',
    ['get_integration_status', 'connect_integration'],
    'Checking, connecting, mirroring, or porting single tools or multi-tool stacks across all 88+ catalog connectors (QuickBooks, Plaid, Stripe, Salesforce, Bloomerang, Little Green Light, Neon CRM, DonorPerfect, Kindful, Submittable, Instrumentl, Foundant, Fluxx, Monday.com, Asana, Notion, Trello, Smartsheet, Airtable, Excel/Google Sheets, Clarity HMIS, Apricot, CaseWorthy, Xero, NetSuite, Sage Intacct, Classy, EveryAction/Bonterra, Virtuous, Keela, Givebutter, Zeffy, Donorbox).',
    'Never claim a connector is synced without checking get_integration_status or connect_integration.',
    'Single-tool Vault login card or multi-tool stack connect card + live connector read/write.',
    'One-tap ?connectStack= or ?vaultConnect= workspace deep link + live synced record answers.',
  ),
  box(
    'web_search',
    'Web search',
    '2_web_connectors',
    ['search_public_web'],
    'Discovering live grant opportunities, foundation giving priorities, peer nonprofit benchmarks, and current statutory rules.',
    'Never use web search to guess the organization own private ledger balances.',
    'Cited web findings card with clickable source links.',
    'Clean numbered findings with direct URLs.',
  ),
];

export interface ToolNecessityDecision {
  readonly tier: ToolNecessityTier;
  readonly reason: string;
  readonly recommendedBoxes: readonly AlwaysOnBoxId[];
}

const TIER_0_GREETING_RE =
  /^\s*(?:(?:hi|hello|hey|thanks|thank you|got it|ok|okay|sounds good|good morning|good afternoon|good evening|phil)[\s!.,?]*)+$/i;
const TIER_3_COMPUTE_RE =
  /\b(?:calculate|functional\s+expense\s+(?:ratio|split)|grant\s+burn\s+projection|burn\s+rate\s+projection|clean\s+donor\s+csv|audit\s+and\s+reconcile|parallel\s+review)\b/i;
const TIER_2_WEB_CONNECTOR_RE =
  /\b(?:search\s+the\s+web|on\s+the\s+web|online|website|https?:\/\/|connect\s+(?:me\s+|us\s+|our\s+|my\s+)?(?:to|with|tools|software|stack|apps|bank|accounting|finances|grants|donors|email|files|google|gmail)\b|(?:tools|software|apps|systems|platforms)\s+we\s+(?:use|run)\b|port\s+(?:our\s+|the\s+rest\b)|mirror\s+(?:our\s+|quickbooks\b)|import\s+from\b|sync\s+(?:our|with)\b|bank\s+and\s+accounting|accounting\s+and\s+bank|(?<!\b(?:every|next|last|this)\s)monday(?:\.com)?|submittable|quickbooks|qbo|stripe|plaid|paypal|square|bloomerang|little\s+green\s+light|littlegreenlight|lgl|neon\s+crm|neoncrm|donorperfect|kindful|salesforce|npsp|givebutter|zeffy|donorbox|instrumentl|foundant|fluxx|blackbaud|raisers\s+edge|financial\s+edge|mailchimp|hubspot|eventbrite|airtable|asana|notion|trelllo|trello|smartsheet|apricot|caseworthy|clarity(?:\s+hmis)?|hmis|link\s*2\s*feed|linktofeed|meal\s*connect|oasis(?:\s+insight)?|bionic|pantrysoft|primarius|ceres|stopwaste|xero|netsuite|sage(?:\s+intacct)?|intacct|classy|everyaction|bonterra|virtuous|keela|ramp|brex|expensify|bill\.com|gusto|adp|paylocity|rippling|docusign|dropbox|sharepoint|jotform|typeform|surveymonkey|google\s+(?:sheets|drive|workspace|docs|forms)|gmail|excel|find\s+new\s+grants|funder\s+prospects)\b/i;

export function classifyToolNecessityTier(prompt: string): ToolNecessityDecision {
  const clean = (prompt ?? '').trim();
  if (clean.length === 0 || TIER_0_GREETING_RE.test(clean)) {
    return {
      tier: '0_zero_tool',
      reason: 'conversational_or_conceptual_turn',
      recommendedBoxes: [],
    };
  }
  if (TIER_3_COMPUTE_RE.test(clean)) {
    return {
      tier: '3_compute_subagents',
      reason: 'exact_arithmetic_or_multi_agent_audit',
      recommendedBoxes: ['shell', 'helper_agents'],
    };
  }
  if (TIER_2_WEB_CONNECTOR_RE.test(clean)) {
    return {
      tier: '2_web_connectors',
      reason: 'external_web_discovery_page_browse_or_app_connector',
      recommendedBoxes: ['web_search', 'browser', 'app_connectors'],
    };
  }
  return {
    tier: '1_memory_world_model',
    reason: 'workspace_records_documents_skills_or_navigation',
    recommendedBoxes: ['files', 'desktop', 'skills'],
  };
}

export function buildAlwaysOnAgentDirective(prompt?: string): string {
  const d = prompt ? classifyToolNecessityTier(prompt) : null;
  const prioritize =
    d && d.recommendedBoxes.length > 0 ? d.recommendedBoxes.join(', ') : 'no tools';
  const active = d
    ? `- Active turn necessity tier: ${d.tier} (${d.reason}; prioritize ${prioritize}).`
    : '';
  return [
    'Work Tools & Tool Necessity Hierarchy (Workspace & iMessage):',
    '- Besides the workspace record reads, your work tools are: Calculator (run_computer_sandbox), Documents (search_org_knowledge, open_passage, recall_memory), Browser (browse_public_page), Desktop (navigate_user, open_record), Skills (skill_builder, emit_workspace_card, list_active_monitors, stage_monitor_commit, retire_monitor_commit), Helper agents (delegate_to_*), App connectors (get_integration_status, connect_integration + connected apps), and Web search (search_public_web).',
    '- Enforce the 4-Tier Tool Necessity Boundary: Tier 0 (zero tools for greetings/acks) -> Tier 1 (P0 World-Model reads, Documents, Desktop navigation, and Skills for internal org data) -> Tier 2 (Web search, Browser, and App connectors for live external/synced data) -> Tier 3 (Calculator for exact arithmetic and Helper sub-agents for multi-domain audits). Never call a higher-tier tool when a lower tier answers the turn.',
    '- When a user asks to connect one or more external tools (including job-based asks like bank and accounting -> plaid + quickbooks), OR asks about a data category (financials, donors, grants, files/email) where the workspace has no live records yet, call connect_integration once with provider or providers (setting custody to mirrored or adopted per tool) so the inline Connect card renders right then and there. In Web chat, refer directly to the inline Connect card and NEVER print raw mindlight.studio URLs (?vaultConnect=, ?connectStack=, ?tab=settings:integrations&connect=, ?tab=team:team) in prose. In SMS/iMessage only, include the workspace https://mindlight.studio/dashboard?connectStack=... or https://mindlight.studio/dashboard?vaultConnect=... deep link.',
    '- In SMS/iMessage only, answer in concise prose with canonical https://mindlight.studio/dashboard?tab=... deep links. In Web chat, never print raw https://mindlight.studio/dashboard?... URLs.',
    active,
  ]
    .filter((line) => line.length > 0)
    .join('\n');
}

export function createAlwaysOnAgentReadTools(
  options: { readonly sandboxPort?: PhilSandboxWorkerPort | null } = {},
): AgentReadTool[] {
  return [
    {
      capabilityName: RUN_COMPUTER_SANDBOX_TOOL_NAME,
      tool: {
        name: RUN_COMPUTER_SANDBOX_TOOL_NAME,
        description: RUN_SANDBOX_DESCRIPTION,
        inputSchema: {
          type: 'object',
          properties: RUN_SANDBOX_PROPERTIES,
          required: ['operation'],
        },
      },
      run(args: Record<string, unknown>) {
        return executeRunComputerSandbox(args, options.sandboxPort);
      },
    },
  ];
}
