/**
 * Deterministic `/token` routing for the whole registry (Edge / Deno runtime).
 *
 * Before 2026-08-16 a leading slash token routed only for the skills that
 * happened to check for one themselves: the recipe wave and `skill_builder`.
 * Every other registered skill matched on keywords alone, so the composer menu
 * could advertise a token that fell straight through to `assist`, and it did,
 * for 141 of the 148 entries it listed. Those entries were not even routable in
 * principle: they were snake_case job and tool ids, and `leadingSlashToken`
 * stops at an underscore.
 *
 * The fix is one rule applied at the registry rather than 27 copies applied at
 * each skill: a skill declares its token in its manifest (`SkillContract.slash`)
 * and the registry honours it. That is also what keeps the menu honest going
 * forward. The menu is generated from the same field, so a skill is listed if
 * and only if it is routable, and a skill added tomorrow gets both at once or
 * neither.
 *
 * Pure. No I/O, no provider, no `any`. No em dashes.
 */

import type { Skill, SkillMessage } from './types.ts';
import { leadingSlashToken } from './workspace.ts';

/**
 * The skill whose contract claims this text's leading token, or null when there
 * is no token or nothing claims it.
 *
 * An unclaimed token is NOT an error. The user may have simply started a
 * sentence with a slash, so the caller falls back to keyword routing rather
 * than refusing the turn.
 */
export function skillClaimingSlash(skills: Iterable<Skill>, text: string): Skill | null {
  const token = leadingSlashToken(text);
  if (token === null) return null;
  for (const skill of skills) {
    if (skill.contract.slash === token) return skill;
  }
  return null;
}

/** The request with a leading `/token` removed. Idempotent. Pure. */
export function stripSlashToken(text: string): string {
  return text.replace(/^\s*\/[a-z0-9-]+(\s|$)/i, '').trim();
}

/**
 * The message as the routed skill should see it: its own token removed, every
 * other field untouched.
 *
 * Scoped to the token the skill actually claims. A message beginning with some
 * other slash reaches its skill verbatim, because stripping a token that did
 * not select this skill would be deleting part of the user's sentence.
 */
export function routedSkillMessage(message: SkillMessage, skill: Skill): SkillMessage {
  const slash = skill.contract.slash;
  if (slash === null) return message;
  if (leadingSlashToken(message.text) !== slash) return message;
  return { ...message, text: stripSlashToken(message.text) };
}
