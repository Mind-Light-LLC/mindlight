/**
 * Phil program_intake golden eval fixtures (Edge / Deno runtime).
 *
 * Three pure data fixtures the Deno suite consumes:
 *   - `fullCreateSentence`: name + category + frequency + target in one command
 *     -> a staged program-create with the still-open fields listed.
 *   - `bareCreateCommand`: "create a new program" with nothing groundable
 *     -> the ask (one question, one example), no stage.
 *   - `descriptorCreate`: "set up a food pantry program" -> name derived from
 *     the descriptor, category grounded, the rest open.
 *
 * Pure data; no I/O, no provider, no DB, no `any`. No em dashes.
 */

import type { SkillMessage, SkillSession } from './types.ts';

/** One pure program_intake golden fixture. */
export interface ProgramIntakeGoldenCase {
  name: string;
  message: SkillMessage;
  session: SkillSession;
  /** Whether a staged draftAction is expected (false -> the ask turn). */
  expectsStage: boolean;
  /** Expected extracted program name (null when the ask is expected). */
  expectedName: string | null;
  /** Expected category value, when one should ground. */
  expectedCategory: string | null;
}

const SESSION: SkillSession = { id: 'intake-session-1', nonprofitId: 'np-golden', channel: 'web' };

function message(text: string): SkillMessage {
  return {
    userId: 'user-golden',
    nonprofitId: 'np-golden',
    channel: 'web',
    sessionToken: 'tok-golden',
    text,
    receivedAt: new Date().toISOString(),
  };
}

export const fullCreateSentence: ProgramIntakeGoldenCase = {
  name: 'fullCreateSentence',
  message: message(
    'Create a program called Community Food Pantry, weekly, aiming for 150 households a week',
  ),
  session: SESSION,
  expectsStage: true,
  expectedName: 'Community Food Pantry',
  expectedCategory: 'food',
};

export const bareCreateCommand: ProgramIntakeGoldenCase = {
  name: 'bareCreateCommand',
  message: message('create a new program'),
  session: SESSION,
  expectsStage: false,
  expectedName: null,
  expectedCategory: null,
};

export const descriptorCreate: ProgramIntakeGoldenCase = {
  name: 'descriptorCreate',
  message: message('set up a youth mentoring program'),
  session: SESSION,
  expectsStage: true,
  expectedName: 'Youth Mentoring Program',
  expectedCategory: 'youth',
};

export const PROGRAM_INTAKE_GOLDEN_CASES: ProgramIntakeGoldenCase[] = [
  fullCreateSentence,
  bareCreateCommand,
  descriptorCreate,
];
