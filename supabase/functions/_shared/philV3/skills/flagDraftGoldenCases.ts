/**
 * Phil flag_draft golden eval fixtures (Edge / Deno runtime), in the style
 * of programIntakeGoldenCases.ts: stuck, small, idea, an email scrubbed from
 * the line, and a data question that does not fire. Pure data; no `any`.
 */

import type { FlagSeverity } from './flagDraft.io.ts';
import type { SkillMessage, SkillSession } from './types.ts';

/** One pure flag_draft golden fixture. */
export interface FlagDraftGoldenCase {
  name: string;
  message: SkillMessage;
  session: SkillSession;
  /** Whether the predicate fires and a staged draftAction is expected. */
  expectsStage: boolean;
  /** The severity the guess must land on (null when the skill does not fire). */
  expectedSeverity: FlagSeverity | null;
  /** A substring of the person's words the line must keep (null when not fired). */
  lineIncludes: string | null;
  /** A substring the line must NOT carry (null when nothing is scrubbed). */
  lineExcludes: string | null;
}

const SESSION: SkillSession = { id: 'flag-session-1', nonprofitId: 'np-golden', channel: 'web' };

function message(text: string): SkillMessage {
  return {
    userId: 'user-golden',
    nonprofitId: 'np-golden',
    channel: 'web',
    sessionToken: 'tok-golden',
    text,
    receivedAt: new Date(0).toISOString(),
  };
}

export const stuckDonorsTable: FlagDraftGoldenCase = {
  name: 'stuckDonorsTable',
  message: message('the donors table will not load, I am stuck'),
  session: SESSION,
  expectsStage: true,
  expectedSeverity: 'stuck',
  lineIncludes: 'the donors table will not load, I am stuck',
  lineExcludes: null,
};

export const smallSubmitTypo: FlagDraftGoldenCase = {
  name: 'smallSubmitTypo',
  message: message('small thing, the button says Sumbit'),
  session: SESSION,
  expectsStage: true,
  expectedSeverity: 'small',
  lineIncludes: 'the button says Sumbit',
  lineExcludes: null,
};

export const exportIdea: FlagDraftGoldenCase = {
  name: 'exportIdea',
  message: message('idea: let me export this'),
  session: SESSION,
  expectsStage: true,
  expectedSeverity: 'idea',
  lineIncludes: 'let me export this',
  lineExcludes: null,
};

export const emailScrubbed: FlagDraftGoldenCase = {
  name: 'emailScrubbed',
  message: message('the invite to maria.lopez@example.org is broken, it never arrives'),
  session: SESSION,
  expectsStage: true,
  expectedSeverity: 'workaround',
  lineIncludes: 'it never arrives',
  lineExcludes: 'maria.lopez@example.org',
};

export const notAFlag: FlagDraftGoldenCase = {
  name: 'notAFlag',
  message: message('show me the grants'),
  session: SESSION,
  expectsStage: false,
  expectedSeverity: null,
  lineIncludes: null,
  lineExcludes: null,
};

export const FLAG_DRAFT_GOLDEN_CASES: FlagDraftGoldenCase[] = [
  stuckDonorsTable,
  smallSubmitTypo,
  exportIdea,
  emailScrubbed,
  notAFlag,
];
