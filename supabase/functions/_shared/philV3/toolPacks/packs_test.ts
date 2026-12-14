/**
 * Pack membership is built from tools that exist, and every live tool lands
 * in exactly one pack. No `any`.
 */

import { assert, assertEquals } from 'https://deno.land/std@0.208.0/assert/mod.ts';
import { TOOL_SURFACE_MAP } from '../toolSurfaceMap.ts';
import { P0_READ_CAPABILITY_NAMES } from '../agent/readTools.ts';
import { PHIL_ACTION_CAPABILITY_NAMES } from '../agent/actionTools.ts';
import { SPECIALIST_TOOL_SPECS } from '../agent/specialistTools.ts';
import { STAGED_SPECIALIST_TOOL_SPECS } from '../agent/stagedSpecialistTools.ts';
import {
  FINANCE_SPECIALIST_TOOL_SPECS,
  FINANCE_STAGED_SPECIALIST_TOOL_SPECS,
} from '../agent/financeSpecialistSpecs.ts';
import { NAVIGATE_USER_TOOL_NAME } from '../agent/navigateTool.ts';
import { SUBMIT_PLAN_TOOL_NAME } from '../agent/turnPlanTool.ts';
import { BROWSE_READ_TOOL_NAME } from '../agent/browseTool.ts';
import { WEB_RESEARCH_READ_TOOL_NAME } from '../agent/webResearchTool.ts';
import { OPEN_RECORD_TOOL_NAME } from '../agent/openRecordTool.ts';
import { SECTOR_READ_TOOL_NAME } from '../agent/sectorReadTool.ts';
import { ORG_KNOWLEDGE_READ_TOOL_NAME } from '../agent/orgKnowledgeReadTool.ts';
import { OPEN_PASSAGE_READ_TOOL_NAME } from '../agent/openPassageReadTool.ts';
import { CONNECT_INTEGRATION_TOOL_NAME } from '../agent/connectorSetupTool.ts';
import { EMIT_WORKSPACE_CARD_TOOL_NAME } from '../agent/emitWorkspaceCardTool.ts';
import { PROPOSE_BACKGROUND_TASK_TOOL_NAME } from '../agent/backgroundTaskTool.ts';
import { RUN_COMPUTER_SANDBOX_TOOL_NAME } from '../agent/alwaysOnTools.io.ts';
import { NONPROFIT_ATLAS_READ_TOOL_NAME } from '../agent/nonprofitAtlasReadTool.ts';
import { ONBOARDING_AGENT_TOOL_NAMES } from '../agent/onboardingAgentTools.ts';
import { RECALL_MEMORY_READ_TOOL_NAME } from '../agent/recallMemoryTool.ts';
import { SETUP_TAILORED_WORKSPACES_TOOL_NAME } from '../agent/setupWorkspacesTool.ts';
import { SUB_AGENTS } from '../agents/registry.ts';
import { CONNECTOR_READ_CAPABILITY_NAMES } from '../../world-model/registry/connectorReadCapabilities.ts';
import { CONNECTOR_WRITE_CAPABILITY_NAMES } from '../../world-model/registry/connectorWriteCapabilities.ts';
import { PHIL_TOOL_DECLS } from '../../lam/tools/mod.ts';
import {
  LOAD_TOOLS_TOOL_NAME,
  PACK_NAMES,
  packForSurface,
  packForTool,
  packsForPrompt,
  TOOL_PACKS,
} from './packs.ts';

const specNames = (specs: Readonly<Record<string, { toolName: string }>>) =>
  Object.values(specs).map((s) => s.toolName);

/** Every tool the live engine can offer today, from the modules that define them. */
const LIVE_TOOLS: readonly string[] = [
  ...Object.keys(TOOL_SURFACE_MAP),
  ...P0_READ_CAPABILITY_NAMES,
  ...PHIL_ACTION_CAPABILITY_NAMES,
  ...specNames(SPECIALIST_TOOL_SPECS),
  ...specNames(STAGED_SPECIALIST_TOOL_SPECS),
  ...specNames(FINANCE_SPECIALIST_TOOL_SPECS),
  ...specNames(FINANCE_STAGED_SPECIALIST_TOOL_SPECS),
  NAVIGATE_USER_TOOL_NAME,
  SUBMIT_PLAN_TOOL_NAME,
  BROWSE_READ_TOOL_NAME,
  WEB_RESEARCH_READ_TOOL_NAME,
  OPEN_RECORD_TOOL_NAME,
  SECTOR_READ_TOOL_NAME,
  ORG_KNOWLEDGE_READ_TOOL_NAME,
  OPEN_PASSAGE_READ_TOOL_NAME,
  CONNECT_INTEGRATION_TOOL_NAME,
  EMIT_WORKSPACE_CARD_TOOL_NAME,
  PROPOSE_BACKGROUND_TASK_TOOL_NAME,
  RUN_COMPUTER_SANDBOX_TOOL_NAME,
  NONPROFIT_ATLAS_READ_TOOL_NAME,
  RECALL_MEMORY_READ_TOOL_NAME,
  ...ONBOARDING_AGENT_TOOL_NAMES,
  ...SUB_AGENTS.map((s) => s.toolName),
  // loiActionTools.ts keeps its two capability names module-private.
  'create-application-folder',
  'generate-loi-docx',
  SETUP_TAILORED_WORKSPACES_TOOL_NAME,
  // workspaceAgencyTools.ts action capability names.
  'stage_workspace_create',
  'stage_widget_create',
  'stage_ui_surface_create',
  'stage_data_port_create',
];

/** The two tools this program adds; everything else must already exist. */
const NEW_TOOLS: readonly string[] = ['send_to_user', LOAD_TOOLS_TOOL_NAME];

/** Four-room flag-gated specialists offered outside general TOOL_PACKS. */
const FLAG_GATED_ROOM_TOOLS: ReadonlySet<string> = new Set(['list_cases_needing_attention']);

Deno.test('packs | every live tool belongs to exactly one pack', () => {
  const missing = [...new Set(LIVE_TOOLS)].filter(
    (name) => !FLAG_GATED_ROOM_TOOLS.has(name) && packForTool(name) === null,
  );
  assertEquals(missing, [], `tools in no pack: ${missing.join(', ')}`);
});

Deno.test('packs | connector reads and writes land in connectors by their naming rule', () => {
  for (const name of [...CONNECTOR_READ_CAPABILITY_NAMES, ...CONNECTOR_WRITE_CAPABILITY_NAMES]) {
    assertEquals(packForTool(name), 'connectors', name);
  }
});

Deno.test('packs | no pack lists a tool that does not exist, and no tool is listed twice', () => {
  const known = new Set([...LIVE_TOOLS, ...NEW_TOOLS, ...PHIL_TOOL_DECLS.map((d) => d.name)]);
  const listed: string[] = [];
  for (const pack of PACK_NAMES) {
    for (const name of TOOL_PACKS[pack].tools) {
      assert(known.has(name), `${pack} lists ${name}, which no module defines`);
      listed.push(name);
    }
  }
  assertEquals(listed.length, new Set(listed).size, 'a tool is listed in two packs');
});

Deno.test('packs | exact names win over connector patterns and core stays dieted', () => {
  // `get_integration_status` is hand-listed; a pattern must never re-home a listed tool.
  assertEquals(packForTool('get_integration_status'), 'connectors');
  assertEquals(packForTool('connect_integration'), 'core');
  assertEquals(packForTool('propose_background_task'), 'connectors');
  assertEquals(packForTool('run_computer_sandbox'), 'connectors');
  assertEquals(packForTool('browse_public_page'), 'connectors');
  assertEquals(packForTool('list_active_monitors'), 'connectors');
  assertEquals(packForTool('delegate_to_grants'), 'grants');
  assertEquals(packForTool('delegate_to_auditor'), 'finances');
  assertEquals(packForTool('discover_org_programs'), 'programs');
  assertEquals(packForTool('discover_org_financials'), 'finances');
  assertEquals(packForTool('match_initial_grants'), 'grants');
  assertEquals(packForTool('list_cases_needing_attention'), null);
  assertEquals(packForTool('list_top_donors'), 'finances');
  assertEquals(packForTool('not_a_tool'), null);
  assert(
    TOOL_PACKS.core.tools.length <= 18,
    `expected core pack <= 18 tools, got ${TOOL_PACKS.core.tools.length}`,
  );
});

Deno.test('packs | surfaces preload their pack, unknown surfaces preload nothing', () => {
  assertEquals(packForSurface('grants'), 'grants');
  assertEquals(packForSurface('grants:abc-123'), 'grants');
  assertEquals(packForSurface('FINANCIALS'), 'finances');
  assertEquals(packForSurface('donors'), 'finances');
  assertEquals(packForSurface('programs'), 'programs');
  assertEquals(packForSurface('settings'), 'connectors');
  assertEquals(packForSurface('home'), null);
  assertEquals(packForSurface('constructor'), null);
  assertEquals(packForSurface(undefined), null);
});

Deno.test('packs | event words and date questions preload programs from any page (T18)', () => {
  assertEquals(packsForPrompt('Plan our spring donor brunch'), ['finances', 'programs']);
  for (const prompt of [
    'Set up a luncheon for our volunteers',
    'Help me plan the silent auction',
    'We want a walk-a-thon in May',
    'Host an open house for families',
    'Is Saturday Feb 20 open?',
    "What's on the team calendar next week?",
  ]) {
    assert(packsForPrompt(prompt).includes('programs'), prompt);
  }
  assertEquals(packForTool('check_org_calendar'), 'programs');
  assertEquals(packForTool('event-create'), 'programs');
  // A plain focus question still loads nothing, and "run" alone is not an event.
  assertEquals(packsForPrompt('What should I focus on today?'), []);
  assertEquals(packsForPrompt('Run the numbers on our grant pipeline'), ['grants']);
});
