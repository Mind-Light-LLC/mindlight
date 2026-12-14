/**
 * Phil tool packs: the registry of existing tools grouped by domain, and the
 * per-turn builder with its `load_tools` reducer. Pure contracts any runtime
 * can import (the Edge turn loop, a future durable worker). Not wired into the
 * live turn loop; that comes later behind a flag. No `any`, no em dashes.
 */

export {
  isLoadablePack,
  LOAD_TOOLS_TOOL_NAME,
  LOADABLE_PACKS,
  type LoadablePack,
  PACK_NAMES,
  type PackName,
  packForSurface,
  packForTool,
  packsForPrompt,
  SURFACE_PACKS,
  TOOL_PACKS,
  type ToolPack,
} from './packs.ts';
export {
  applyLoadTools,
  buildTurnTools,
  initialToolState,
  loadToolsTool,
  type LoadToolsResult,
  type PackSummary,
  type TurnTools,
  type TurnToolState,
} from './turnTools.ts';
export {
  ACTION_TOOL_MAX_ROLE_TIER,
  BOARD_GOVERNANCE_FINANCE_TOOLS,
  defaultCapabilitiesForRole,
  filterToolsForRelationship,
  getRelationshipRoleTier,
  isToolAllowedForRelationship,
  PUBLIC_STAKEHOLDER_TOOLS,
  RELATIONSHIP_ROLE_TIER,
  type RelationshipCallerScope,
  relationshipRefusalSentence,
  type RelationshipToolContext,
  VOLUNTEER_ALLOWED_TOOLS,
} from './relationshipToolGate.ts';
