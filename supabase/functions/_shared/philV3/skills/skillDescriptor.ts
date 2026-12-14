/**
 * Declarative Skill Module Descriptor & Manifest Assembler (Edge / Deno runtime).
 *
 * Replaces ad-hoc multi-list wiring in `phil/lib/deps.ts` with a single
 * table-driven manifest contract (`PhilSkillModuleDescriptor`). Each skill (or
 * multi-skill wave) is declared once with its routing posture, aware-loop tool
 * exposure, and tool-first behavior. `assembleSkillManifest` derives:
 *
 *   1. `routableSkills`: ordered skill array for `createSkillRegistry`
 *   2. `readOnlySpecialistTools`: ordered `specialists` array for `createAssistSkill`
 *   3. `stagedSpecialistTools`: ordered `stagedSpecialists` array for `createAssistSkill`
 *   4. `toolFirstDroppedNames` & `toolFirstAnchorRoutedNames`
 *
 * Pure. No I/O, no DB, no network, no `any`, no em dashes.
 */

import { hasOpportunityAnchor, type TurnAnchors } from '../agent/anchorDirective.ts';
import { matchesOwnedRecordsIntent, namesExistingRecordNoun } from './ownedRecordsIntent.ts';
import {
  type AwareToolLane,
  CANONICAL_REGISTRATION_ORDER,
  READ_ONLY_SPECIALIST_TOOL_SKILLS,
  STAGED_SPECIALIST_TOOL_SKILLS,
  TOOL_FIRST_ANCHOR_ROUTED_SKILLS,
  TOOL_FIRST_DROPPED_SKILLS,
} from './routingMatrix.ts';
import type { Skill, SkillMessage, SkillSession } from './types.ts';

/** Declarative registration descriptor for one skill or skill wave. */
export interface PhilSkillModuleDescriptor {
  /** Stable identifier (canonical skill contract name or wave identifier). */
  readonly id: string;
  /** Whether this row registers a single skill or a dynamic/generated wave. */
  readonly kind: 'single' | 'wave';
  /** True when registered in the top-level keyword/slash router. */
  readonly routable: boolean;
  /** Whether the skill is also exposed to `assist`'s aware loop as an in-turn tool. */
  readonly awareToolLane: AwareToolLane;
  /** True when `PHIL_TOOL_FIRST_ROUTING=1` removes this skill from keyword routing. */
  readonly droppedUnderToolFirst: boolean;
  /** True when an opportunity anchor keeps this skill routable under tool-first. */
  readonly anchorRoutedUnderToolFirst: boolean;
  /** Skill instance(s) registered in the router (may wrap `match()` in a router guard). */
  readonly routedSkills: readonly Skill[];
  /**
   * Optional unguarded skill instance(s) passed to `assist`'s aware tool wrapper
   * when `routedSkills` wraps `match()` in a router-only guard. Defaults to `routedSkills`.
   */
  readonly toolSkills?: readonly Skill[];
}

/** Options for declaring a single-skill descriptor with concise defaults. */
export interface SingleSkillDescriptorOptions {
  readonly routable?: boolean;
  readonly awareToolLane?: AwareToolLane;
  readonly droppedUnderToolFirst?: boolean;
  readonly anchorRoutedUnderToolFirst?: boolean;
  readonly toolSkill?: Skill;
}

/** Build a `PhilSkillModuleDescriptor` for a single skill. */
export function defineSkillDescriptor(
  skill: Skill,
  options: SingleSkillDescriptorOptions = {},
): PhilSkillModuleDescriptor {
  return {
    id: skill.contract.name,
    kind: 'single',
    routable: options.routable ?? true,
    awareToolLane: options.awareToolLane ?? 'none',
    droppedUnderToolFirst: options.droppedUnderToolFirst ?? false,
    anchorRoutedUnderToolFirst: options.anchorRoutedUnderToolFirst ?? false,
    routedSkills: [skill],
    toolSkills: options.toolSkill ? [options.toolSkill] : [skill],
  };
}

/** Build a `PhilSkillModuleDescriptor` for a multi-skill wave (artifact templates or recipes). */
export function defineSkillWaveDescriptor(
  id: string,
  skills: readonly Skill[],
): PhilSkillModuleDescriptor {
  return {
    id,
    kind: 'wave',
    routable: true,
    awareToolLane: 'none',
    droppedUnderToolFirst: false,
    anchorRoutedUnderToolFirst: false,
    routedSkills: skills,
  };
}

/**
 * Read / status / locative intent about the org's own grant records.
 * Under aware-default routing these fall through `grant_live_scan` to `assist`.
 */
export const GRANT_READ_STATUS_INTENT_RE =
  /\b(where (do|can|should) i|where in|read (my|our)|summar(y|ise|ize)|what(?:'s| is) happening|overdue|which of (our|my)|status of|pipeline|list (my|our)|review (my|our)|due (next|soon|this))\b/i;

/**
 * Wrap a discovery skill so read/status/locative or owned-record prompts fall
 * through to `assist` instead of triggering external discovery.
 */
export function guardGrantDiscovery(skill: Skill): Skill {
  return {
    ...skill,
    match(message: SkillMessage, session: SkillSession): boolean | Promise<boolean> {
      if (GRANT_READ_STATUS_INTENT_RE.test(message.text)) return false;
      if (matchesOwnedRecordsIntent(message.text)) return false;
      if (namesExistingRecordNoun(message.text)) return false;
      return skill.match(message, session);
    },
  };
}

/** Assembled routing and tool lists derived from a `PhilSkillModuleDescriptor[]` manifest. */
export interface AssembledSkillManifest {
  readonly descriptors: readonly PhilSkillModuleDescriptor[];
  readonly routableSkills: Skill[];
  readonly readOnlySpecialistTools: Skill[];
  readonly stagedSpecialistTools: Skill[];
  readonly toolFirstDroppedNames: readonly string[];
  readonly toolFirstAnchorRoutedNames: readonly string[];
}

function orderByCanonicalNames(
  skillsByName: ReadonlyMap<string, Skill>,
  canonicalOrder: readonly string[],
  label: string,
): Skill[] {
  const ordered: Skill[] = [];
  for (const name of canonicalOrder) {
    const found = skillsByName.get(name);
    if (!found) {
      throw new Error(`skill manifest parity failure: missing ${label} skill "${name}"`);
    }
    ordered.push(found);
  }
  if (skillsByName.size !== canonicalOrder.length) {
    const extras = [...skillsByName.keys()].filter((k) => !canonicalOrder.includes(k));
    throw new Error(
      `skill manifest parity failure: unexpected ${label} skill(s): ${extras.join(', ')}`,
    );
  }
  return ordered;
}

/** Tools derived from the manifest and passed into the `assist` fallback factory. */
export interface DerivedAssistSpecialistTools {
  readonly readOnlySpecialistTools: Skill[];
  readonly stagedSpecialistTools: Skill[];
}

/**
 * Assemble the router skill sequence and `assist` tool lists from the declarative
 * descriptor table, enforcing parity with `routingMatrix.ts`.
 */
export function assembleSkillManifest(
  descriptors: readonly PhilSkillModuleDescriptor[],
  createFallbackSkill?: (tools: DerivedAssistSpecialistTools) => Skill,
): AssembledSkillManifest {
  const routableSkills: Skill[] = [];
  const readOnlyMap = new Map<string, Skill>();
  const stagedMap = new Map<string, Skill>();
  const droppedNames: string[] = [];
  const anchorRoutedNames: string[] = [];

  for (const desc of descriptors) {
    if (desc.routable) {
      routableSkills.push(...desc.routedSkills);
    }
    const tools = desc.toolSkills ?? desc.routedSkills;
    if (desc.awareToolLane === 'read_only_tool') {
      for (const s of tools) readOnlyMap.set(s.contract.name, s);
    } else if (desc.awareToolLane === 'staged_tool') {
      for (const s of tools) stagedMap.set(s.contract.name, s);
    }
    if (desc.routable && desc.droppedUnderToolFirst) {
      for (const s of desc.routedSkills) droppedNames.push(s.contract.name);
    }
    if (desc.routable && desc.anchorRoutedUnderToolFirst) {
      for (const s of desc.routedSkills) anchorRoutedNames.push(s.contract.name);
    }
  }

  const readOnlySpecialistTools = orderByCanonicalNames(
    readOnlyMap,
    READ_ONLY_SPECIALIST_TOOL_SKILLS,
    'read_only_tool',
  );
  const stagedSpecialistTools = orderByCanonicalNames(
    stagedMap,
    STAGED_SPECIALIST_TOOL_SKILLS,
    'staged_tool',
  );

  const allDescriptors = [...descriptors];
  if (createFallbackSkill) {
    const fallbackSkill = createFallbackSkill({
      readOnlySpecialistTools,
      stagedSpecialistTools,
    });
    allDescriptors.push(defineSkillDescriptor(fallbackSkill));
    routableSkills.push(fallbackSkill);
  }

  // Verify built-in routable order matches CANONICAL_REGISTRATION_ORDER (ignoring dynamic org_* recipes).
  const builtInRoutableNames = routableSkills
    .map((s) => s.contract.name)
    .filter((name) => !name.startsWith('org_'));
  if (
    builtInRoutableNames.length !== CANONICAL_REGISTRATION_ORDER.length ||
    builtInRoutableNames.some((name, idx) => name !== CANONICAL_REGISTRATION_ORDER[idx])
  ) {
    throw new Error(
      `skill manifest parity failure: routable order [${builtInRoutableNames.join(', ')}] ` +
        `does not match CANONICAL_REGISTRATION_ORDER [${CANONICAL_REGISTRATION_ORDER.join(', ')}]`,
    );
  }

  return {
    descriptors: allDescriptors,
    routableSkills,
    readOnlySpecialistTools,
    stagedSpecialistTools,
    toolFirstDroppedNames: droppedNames,
    toolFirstAnchorRoutedNames: anchorRoutedNames,
  };
}

/**
 * Filter routable skills when `PHIL_TOOL_FIRST_ROUTING=1` is enabled.
 * Preserves `assist` and any anchor-routed skill when the turn has an opportunity anchor.
 */
export function filterRoutableSkillsForToolFirst(
  skills: readonly Skill[],
  toolFirstEnabled: boolean,
  anchors?: TurnAnchors,
  droppedNames: readonly string[] = TOOL_FIRST_DROPPED_SKILLS,
  anchorRoutedNames: readonly string[] = TOOL_FIRST_ANCHOR_ROUTED_SKILLS,
): Skill[] {
  if (!toolFirstEnabled) return [...skills];
  const present = new Set(skills.map((s) => s.contract.name));
  const missing = droppedNames.filter((n) => !present.has(n));
  if (missing.length > 0) {
    throw new Error(
      `tool-first routing: droppedNames names ${missing.join(', ')}, ` +
        'which are not registered. Reconcile with the skill manifest.',
    );
  }
  const anchored = hasOpportunityAnchor(anchors);
  return skills.filter(
    (s) =>
      s.contract.name === 'assist' ||
      !droppedNames.includes(s.contract.name) ||
      (anchored && anchorRoutedNames.includes(s.contract.name)),
  );
}
