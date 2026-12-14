/**
 * @module features/skills/types
 *
 * Shared types for the slash-skill command palette. The palette derives its
 * skill list from the generated world-model capability catalog
 * (`PHIL_CAPABILITY_CATALOG`, loaded on demand through `usePhilCapabilityCatalog`
 * from the `@/features/phil` barrel); these types
 * shape that data for rendering, grouping, and invocation.
 */
import type { PhilManifestCapability, PhilManifestInput } from '@features/phil';

/**
 * Risk class shown on a skill row. Mirrors the LAM risk concept
 * (read_only / draft / commits_on_approve) without duplicating the LAM catalog.
 */
export type SkillRisk = 'read_only' | 'draft' | 'commits_on_approve';

/** A declared data point (input parameter) a skill takes in. */
export type SkillInput = PhilManifestInput;

/** A single skill the palette can render and invoke. */
export type SkillEntry = {
  /** Registry capability name (stable id), e.g. "list_open_grants". */
  name: string;
  /** Human label, e.g. "List Open Grants". */
  label: string;
  /** Short, house-style description (no em dashes). */
  description: string;
  /** Full, house-style explanation (the complete capability description). */
  details: string;
  /** Capability domain, e.g. "grants" | "finance" | "donors". */
  domain: string;
  /** Whether the skill reads or writes. */
  access: PhilManifestCapability['access'];
  /** Risk indicator for the row. */
  risk: SkillRisk;
  /** The data points (input parameters) this skill takes in. Empty when none. */
  inputs: SkillInput[];
  /**
   * The `assistantActions` action name a write skill drafts through, or null
   * when the write should be routed to Phil for confirmation instead.
   */
  actionName: string | null;
  /** Lowercased text used for client-side substring search. */
  searchText: string;
};

/** A domain grouping of skills for the palette list. */
export type SkillGroup = {
  /** Domain key, e.g. "grants". */
  domain: string;
  /** Display label for the group header, e.g. "Grants". */
  label: string;
  /** Skills in this group, in display order. */
  skills: SkillEntry[];
};

/** Plan + role inputs used to filter the catalog down to what the user can run. */
export type SkillAudience = {
  /** Current plan tier from the workspace context. */
  planTier: string;
  /** Returns true when the plan meets a required tier (from useWorkspace). */
  meetsTierRequirement: (required: string) => boolean;
};

/** Result of invoking a skill, so callers can surface the right feedback. */
export type SkillInvocationResult =
  | { kind: 'route'; modeKey: string }
  | { kind: 'phil'; prompt: string }
  | { kind: 'work_item_draft'; success: boolean; message: string }
  | { kind: 'unavailable'; message: string };

/** Context the invocation runtime needs to dispatch a skill. */
export type SkillInvocationContext = {
  /** Current nonprofit id; null disables write drafts. */
  nonprofitId: string | null;
  /** Authenticated user id for audit, or null. */
  userId: string | null;
};
