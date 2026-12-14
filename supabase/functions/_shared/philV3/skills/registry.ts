/**
 * Phil Skill Registry (Edge / Deno runtime).
 *
 * The registry IS the consolidation mechanism (PHIL_CONSOLIDATION_PLAN.md): every
 * capability is a named skill registered here and routed by `match()`. The thin
 * loop routes through `route()` and never embeds business logic or a skill-name
 * branch.
 *
 * Routing is deterministic: `route()` returns the FIRST registered skill whose
 * `match()` resolves true, in registration (priority) order, with no LLM and no
 * heuristics in this slice. It returns null when nothing matches; the loop then
 * emits a `clarify` envelope. Registering a duplicate name throws
 * `DuplicateSkillError` at registration time (fail fast at boot, not at a turn).
 *
 * Pure in-memory: no I/O, no DB, no provider. No `any`. No cross-runtime import.
 */

import type { Skill, SkillMessage, SkillSession } from './types.ts';
import { skillClaimingSlash } from './slashRouting.ts';
import {
  buildRouteDecision,
  buildSlashRouteDecision,
  type PhilRouteDecisionSink,
} from './routeDecision.io.ts';

/** The leading `/token` of a message, or '' when there is none. Pure. */
function leadingSlashToken(text: string): string {
  const match = /^\s*\/([a-z0-9_-]{1,64})/i.exec(text ?? '');
  return match ? match[1] : '';
}

/** Thrown when two skills register under the same name. */
export class DuplicateSkillError extends Error {
  readonly skillName: string;
  constructor(skillName: string) {
    super(`A skill named '${skillName}' is already registered`);
    this.name = 'DuplicateSkillError';
    this.skillName = skillName;
  }
}

/**
 * The registry surface the loop and boot wiring depend on. Kept as an interface
 * so the typed-io variant the first domain skill introduces can implement the
 * same contract without a loop change.
 */
export interface SkillRegistry {
  /** Register a skill. Throws `DuplicateSkillError` on a name collision. */
  register(skill: Skill): void;
  /** Look up a skill by exact name. */
  get(name: string): Skill | undefined;
  /** All registered skills, in registration (priority) order. */
  list(): Skill[];
  /**
   * Pick the first skill that matches the message, in registration order.
   * Returns null when none match (the loop emits `clarify`).
   */
  route(message: SkillMessage, session: SkillSession): Promise<Skill | null>;
}

/**
 * In-memory implementation. A `Map` preserves insertion order, so iteration is
 * registration order, which defines routing priority (earlier wins a match tie).
 */
class InMemorySkillRegistry implements SkillRegistry {
  readonly #byName = new Map<string, Skill>();
  readonly #onDecision: PhilRouteDecisionSink | null;

  constructor(onDecision: PhilRouteDecisionSink | null = null) {
    this.#onDecision = onDecision;
  }

  /**
   * Report the decision, never at the cost of the turn. A telemetry sink that
   * throws would otherwise convert an observability feature into an outage on
   * the single code path every turn goes through.
   */
  #report(decision: Parameters<PhilRouteDecisionSink>[0]): void {
    if (!this.#onDecision) return;
    try {
      this.#onDecision(decision);
    } catch {
      // Intentionally swallowed. See the note above.
    }
  }

  register(skill: Skill): void {
    const name = skill.contract.name;
    if (this.#byName.has(name)) throw new DuplicateSkillError(name);
    this.#byName.set(name, skill);
  }

  get(name: string): Skill | undefined {
    return this.#byName.get(name);
  }

  list(): Skill[] {
    return [...this.#byName.values()];
  }

  async route(message: SkillMessage, session: SkillSession): Promise<Skill | null> {
    // A typed `/token` is an explicit instruction, so it outranks every keyword
    // predicate: whatever the composer menu advertised is what runs. Without
    // this, a token only worked for skills that happened to check for one
    // themselves (recipes and skill_builder did; the other 20 did not), which is
    // how the menu came to list tokens that silently fell through to `assist`.
    //
    // An UNKNOWN token falls through rather than erroring. The user may simply
    // have typed a slash, and the keyword route still deserves its turn.
    // Registration order breaks a tie, but a tie should be impossible: the
    // contract generator refuses two manifests sharing a token, and the recipe
    // validator refuses a slug that collides with a registered skill.
    const claimed = skillClaimingSlash(this.#byName.values(), message.text);
    if (claimed) {
      this.#report(buildSlashRouteDecision(claimed.contract.name, leadingSlashToken(message.text)));
      return claimed;
    }
    // The decliners, in the order they were asked. This is the half of the
    // decision nothing recorded before: the winner was always in
    // `phil_turns.skill`, but "which skills said no, and in what order" is what
    // makes a routing miss diagnosable rather than merely visible.
    const declined: string[] = [];
    for (const skill of this.#byName.values()) {
      const matched = await skill.match(message, session);
      if (matched) {
        this.#report(buildRouteDecision(skill.contract.name, declined));
        return skill;
      }
      declined.push(skill.contract.name);
    }
    this.#report(buildRouteDecision(null, declined));
    return null;
  }
}

/**
 * Create a skill registry, optionally pre-loaded with skills in priority order.
 * The first duplicate name throws `DuplicateSkillError`.
 */
export function createSkillRegistry(
  skills: readonly Skill[] = [],
  onDecision: PhilRouteDecisionSink | null = null,
): SkillRegistry {
  const registry = new InMemorySkillRegistry(onDecision);
  for (const skill of skills) registry.register(skill);
  return registry;
}
