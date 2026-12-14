import { workspaceAccent } from '@styles/palette';
import type { PhilV3ClarifyOption, PhilV3ClarifyQuestion } from '@/types/philV3Envelope';
import type { PhilUiActionGate } from '../runtime/philEnvelope';

/** The composer's placeholder while Phil waits on an answer. */
export const ASK_FIRST_PLACEHOLDER = 'Or type a different answer';

export type PhilAskFirstQuestion = PhilV3ClarifyQuestion & {
  multiSelect?: boolean;
  allowCustom?: boolean;
  room?: string;
};

/** An answer is a plain chat send, exactly like a typed reply; nothing to gate. */
export const OPEN_GATE: PhilUiActionGate = {
  activityKey: 'phil.clarify_reply',
  availability: 'available',
  reasonCode: 'ok',
  reasonText: '',
  upgradePath: null,
  requestAccessHint: null,
};

const ROOM_ACCENT_MAP: Record<string, string> = {
  // Nonprofit workspaces
  programs: workspaceAccent.programs,
  grants: workspaceAccent.grants,
  financials: workspaceAccent.financials,
  finance: workspaceAccent.financials,
  donors: workspaceAccent.donors,
  campaigns: workspaceAccent.campaigns,
  events: workspaceAccent.events,
  volunteers: workspaceAccent.volunteers,
  verification: workspaceAccent.verification,
  team: workspaceAccent.team,
  'team-chat': workspaceAccent.team,
  map: workspaceAccent.map,
  home: workspaceAccent.home,
  phil: workspaceAccent.phil,
  settings: workspaceAccent.settings,
  // Board, Foundation, Corporate CSR, Donor, and Beneficiary stakeholder rooms
  packets: workspaceAccent.events,
  committees: workspaceAccent.events,
  'site-visits': workspaceAccent.events,
  appointments: workspaceAccent.events,
  fiduciary: workspaceAccent.financials,
  drawdowns: workspaceAccent.financials,
  giving: workspaceAccent.financials,
  'tax-receipts': workspaceAccent.financials,
  'audit-review': workspaceAccent.grants,
  'fiduciary-log': workspaceAccent.grants,
  rfps: workspaceAccent.grants,
  'citation-trail': workspaceAccent.grants,
  'impact-proof': workspaceAccent.grants,
  reports: workspaceAccent.grants,
  grantees: workspaceAccent.campaigns,
  'wallet-pass': workspaceAccent.campaigns,
  pantry: workspaceAccent.programs,
  resolutions: workspaceAccent.verification,
  'compliance-standing': workspaceAccent.verification,
  vetting: workspaceAccent.verification,
  documents: workspaceAccent.verification,
  'impact-updates': workspaceAccent.verification,
  receipts: workspaceAccent.donors,
  volunteering: workspaceAccent.team,
  channels: workspaceAccent.map,
};

const NEUTRAL_CHROME_ROOMS = new Set(['', 'home', 'phil', 'settings', 'overview', 'dashboard']);

const ACTIVITY_ROOM_PATTERNS: ReadonlyArray<{ room: string; re: RegExp }> = [
  {
    room: 'events',
    re: /\b(?:events?|gala|benefit\s+dinner|workshop|rsvps?|ticketed|community\s+day|site\s+visits?|board\s+packets?|committees?|appointments?)\b/i,
  },
  {
    room: 'grants',
    re: /\b(?:grants?|funders?|foundations?|nofo|rfps?|loi|letter\s+of\s+inquiry|audit\s+review|fiduciary\s+log|citation\s+trail|impact\s+proof)\b/i,
  },
  {
    room: 'financials',
    re: /\b(?:finances?|financials?|budgets?|expenses?|invoices?|burn\s+rate|cash\s+flow|ledger|drawdowns?|fiduciary|tax\s+receipts?|matching\s+pool|payroll|disbursements?)\b/i,
  },
  {
    room: 'donors',
    re: /\b(?:donors?|donations?|gifts?|pledges?|stewardship|thank[-\s]you|appeal\s+letter|receipts?)\b/i,
  },
  {
    room: 'campaigns',
    re: /\b(?:campaigns?|fundraisers?|giving\s+tuesday|peer[-\s]to[-\s]peer|grantees?|wallet\s+pass)\b/i,
  },
  {
    room: 'volunteers',
    re: /\b(?:volunteers?|volunteering|shifts?|vto\s+hours?|waivers?)\b/i,
  },
  {
    room: 'programs',
    re: /\b(?:programs?|pantry|beneficiar(?:y|ies)|enrollments?|cohorts?|case\s+intake|households?)\b/i,
  },
  {
    room: 'verification',
    re: /\b(?:verification|compliance|form\s+990|ab\s*488|rrf[-\s]?1|resolutions?|vetting|good\s+standing|attestations?|impact\s+updates?)\b/i,
  },
  {
    room: 'team',
    re: /\b(?:teammates?|team\s+members?|staff\s+roster|board\s+members?|invite\s+(?:a\s+)?(?:member|colleague|teammate))\b/i,
  },
];

function normalizeRoomKey(room?: string | null): string {
  return (room ?? '').trim().toLowerCase().split(':')[0] ?? '';
}

export function isNeutralChromeRoom(room?: string | null): boolean {
  return NEUTRAL_CHROME_ROOMS.has(normalizeRoomKey(room));
}

/** Infer the canonical workspace room from clarifying question headers and text. */
export function inferAskFirstRoomFromQuestions(
  questions: ReadonlyArray<PhilAskFirstQuestion>,
  activeIndex = 0,
): string | null {
  const ordered =
    activeIndex > 0 && activeIndex < questions.length
      ? [questions[activeIndex], ...questions.filter((_q, idx) => idx !== activeIndex)]
      : questions;
  for (const q of ordered) {
    if (!q) continue;
    const text = `${q.header ?? ''} ${q.question ?? ''}`.trim();
    if (!text) continue;
    const match = ACTIVITY_ROOM_PATTERNS.find((entry) => entry.re.test(text));
    if (match) return match.room;
  }
  return null;
}

export type AskFirstDateTimeMode = 'datetime' | 'date' | 'time';

const ASK_DATE_RE =
  /\b(?:date|when\s+(?:is|should|will|do|are|would)|which\s+day|what\s+day|deadline|due\s+date|schedule|timing)\b/i;
const ASK_TIME_RE =
  /\b(?:time|start\s+time|end\s+time|time\s+window|when\s+(?:is|should|will|do|are|would)|schedule|timing)\b/i;

/** Detect when a clarifying question calls for a date and/or time picker. */
export function detectAskFirstDateTimeMode(
  question: PhilAskFirstQuestion | undefined,
): AskFirstDateTimeMode | null {
  if (!question) return null;
  if (question.fieldKey === 'date_and_timing') return 'datetime';
  const text = `${question.header ?? ''} ${question.question ?? ''}`.trim();
  if (!text) return null;
  const hasDate = ASK_DATE_RE.test(text);
  const hasTime = ASK_TIME_RE.test(text);
  if (hasDate && hasTime) return 'datetime';
  if (hasDate) return 'date';
  if (hasTime) return 'time';
  return null;
}

/** Format native `<input type="date">` and `<input type="time">` values into a clean answer. */
export function formatAskFirstDateTimeValue(dateStr: string, timeStr: string): string {
  const cleanDate = dateStr.trim();
  const cleanTime = timeStr.trim();
  if (!cleanDate && !cleanTime) return '';
  let formattedTime = cleanTime;
  const timeMatch = cleanTime.match(/^(\d{1,2}):(\d{2})$/);
  if (timeMatch) {
    const h24 = Number(timeMatch[1]);
    const mins = timeMatch[2];
    const period = h24 >= 12 ? 'PM' : 'AM';
    const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
    formattedTime = `${h12}:${mins} ${period}`;
  }
  if (cleanDate && formattedTime) return `${cleanDate} at ${formattedTime}`;
  return cleanDate || formattedTime;
}

export function resolveAskFirstAccent(room?: string | null): string {
  if (!room) return workspaceAccent.phil;
  const normalized = normalizeRoomKey(room);
  return ROOM_ACCENT_MAP[normalized] ?? workspaceAccent.phil;
}

export function getQuestionAnswerValues(
  qIdx: number,
  selectedByIdx: Record<number, string[]>,
  customByIdx: Record<number, string>,
): string[] {
  const picked = selectedByIdx[qIdx] ?? [];
  const custom = (customByIdx[qIdx] ?? '').trim();
  return custom ? [...picked, custom] : picked;
}

export function buildCombinedAskFirstPrompt(
  questions: ReadonlyArray<PhilAskFirstQuestion>,
  selectedByIdx: Record<number, string[]>,
  customByIdx: Record<number, string>,
): string {
  const lines = questions
    .map((q, idx) => {
      const values = getQuestionAnswerValues(idx, selectedByIdx, customByIdx);
      return values.length > 0 ? `${q.header}: ${values.join(', ')}` : null;
    })
    .filter((line): line is string => line !== null);
  return lines.join('\n');
}

export function findNextUnansweredIndex(
  currentIndex: number,
  total: number,
  isAnswered: (idx: number) => boolean,
): number | null {
  for (let offset = 1; offset < total; offset += 1) {
    const candidate = (currentIndex + offset) % total;
    if (!isAnswered(candidate)) return candidate;
  }
  return null;
}

export interface OptionSelectionOutcome {
  nextSelected: Record<number, string[]>;
  nextActiveIndex: number | null;
  shouldSubmit: boolean;
}

export function computeOptionSelectionOutcome(params: {
  qIdx: number;
  label: string;
  isMulti: boolean;
  isCarousel: boolean;
  resolvedQuestions: ReadonlyArray<PhilAskFirstQuestion>;
  selectedByIdx: Record<number, string[]>;
  customByIdx: Record<number, string>;
}): OptionSelectionOutcome {
  const { qIdx, label, isMulti, isCarousel, resolvedQuestions, selectedByIdx, customByIdx } =
    params;
  const current = selectedByIdx[qIdx] ?? [];
  const wasAlreadyAllAnswered = resolvedQuestions.every(
    (_q, idx) => getQuestionAnswerValues(idx, selectedByIdx, customByIdx).length > 0,
  );
  const nextForQuestion = isMulti
    ? current.includes(label)
      ? current.filter((item) => item !== label)
      : [...current, label]
    : current.includes(label)
      ? []
      : [label];

  const nextSelected: Record<number, string[]> = { ...selectedByIdx, [qIdx]: nextForQuestion };
  if (!isCarousel || isMulti || nextForQuestion.length === 0) {
    return { nextSelected, nextActiveIndex: null, shouldSubmit: false };
  }

  const nextUnanswered = findNextUnansweredIndex(
    qIdx,
    resolvedQuestions.length,
    (idx) => getQuestionAnswerValues(idx, nextSelected, customByIdx).length > 0,
  );
  if (nextUnanswered !== null) {
    return { nextSelected, nextActiveIndex: nextUnanswered, shouldSubmit: false };
  }
  return { nextSelected, nextActiveIndex: null, shouldSubmit: !wasAlreadyAllAnswered };
}

export function matchNumberKeyOption(
  event: KeyboardEvent,
  options: ReadonlyArray<PhilV3ClarifyOption>,
  root: HTMLElement | null,
  composer: HTMLTextAreaElement | null | undefined,
): string | null {
  if (event.defaultPrevented || event.isComposing) return null;
  if (event.metaKey || event.ctrlKey || event.altKey || !/^[1-9]$/.test(event.key)) return null;
  const option = options[Number(event.key) - 1];
  if (!option || !numberKeyPicks(event.target, root, composer)) return null;
  event.preventDefault();
  return option.label;
}

export function resolveCustomEnterAction(params: {
  isBatchMode: boolean;
  isCarousel: boolean;
  safeIndex: number;
  total: number;
  header: string;
  customValue: string;
  answeredCount: number;
  isStepAnswered: (idx: number) => boolean;
}):
  { kind: 'prompt'; prompt: string } | { kind: 'step'; index: number } | { kind: 'batch' } | null {
  const {
    isBatchMode,
    isCarousel,
    safeIndex,
    total,
    header,
    customValue,
    answeredCount,
    isStepAnswered,
  } = params;
  if (!isBatchMode) {
    return customValue.trim()
      ? { kind: 'prompt', prompt: `${header}: ${customValue.trim()}` }
      : null;
  }
  if (isCarousel && isStepAnswered(safeIndex)) {
    const nextIdx = findNextUnansweredIndex(safeIndex, total, isStepAnswered);
    if (nextIdx !== null) return { kind: 'step', index: nextIdx };
  }
  return answeredCount > 0 ? { kind: 'batch' } : null;
}

export function singleQuestionHint(count: number): string {
  if (count === 0) return 'Type your answer above or below. Phil continues as soon as you send it.';
  const keys = count === 1 ? 'press 1' : count === 2 ? 'press 1 or 2' : `press 1 to ${count}`;
  return `Tap one, ${keys}, or type your own answer. Phil continues as soon as you pick.`;
}

/**
 * A number key picks an answer only when nobody is typing: from the answers
 * themselves, from the page with nothing focused, or from the empty composer.
 * A number typed into any other field, or into a composer that already holds
 * text, stays a number.
 */
export function numberKeyPicks(
  target: EventTarget | null,
  root: HTMLElement | null,
  composer: HTMLTextAreaElement | null | undefined,
): boolean {
  if (!(target instanceof Node)) return false;
  if (composer && target === composer) return composer.value.length === 0;
  if (target instanceof HTMLInputElement || target instanceof HTMLTextAreaElement) return false;
  if (root && root.contains(target)) return true;
  return target === document.body || target === document.documentElement;
}
