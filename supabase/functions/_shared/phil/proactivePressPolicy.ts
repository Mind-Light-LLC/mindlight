/**
 * Proactive press policy, consequence scorer, rhythm/fatigue guardrails, and
 * help-in-hand prompt formatter for Phil (Edge / Deno runtime).
 *
 * Pure module. Zero I/O. Zero `any`. Zero em dashes.
 */

export type ProactiveCandidateKind =
  | 'grant_deadline'
  | 'compliance_deadline'
  | 'stalled_approval'
  | 'unthanked_gift'
  | 'low_priority_noise';

export type ProactiveCandidateTier = 'must_press' | 'gentle_nudge' | 'hold_back';

export type ProactiveTurnUrgency =
  'urgent' | 'off_topic' | 'destructive' | 'check_in' | 'post_task_opening' | 'scheduled_heartbeat';

export type ProactivePressHoldReason =
  | 'turn_urgency_blocked'
  | 'quiet_hours'
  | 'snoozed_or_dismissed'
  | 'topic_cooldown_active'
  | 'no_pressable_candidates';

export type ProactivePressReason =
  'eligible_press' | 'emergency_quiet_hours_override' | ProactivePressHoldReason;

export interface ProactivePressCandidate {
  readonly id: string;
  readonly entityKey: string;
  readonly kind: ProactiveCandidateKind;
  readonly title: string;
  readonly consequence?: string;
  readonly deadlineIso?: string | null;
  readonly hoursUntilDeadline?: number | null;
  readonly hasIncompleteWork?: boolean;
  readonly stalledHours?: number | null;
  readonly giftAmountUsd?: number | null;
  readonly unthankedHours?: number | null;
  readonly readyHelpOffer?: string;
  readonly notes?: string;
}

export interface ScoredProactiveCandidate {
  readonly candidate: ProactivePressCandidate;
  readonly tier: ProactiveCandidateTier;
  readonly score: number;
  readonly emergencyQuietHoursOverride: boolean;
  readonly hoursUntilDeadline: number | null;
  readonly reason: string;
}

export interface TopicPressHistory {
  readonly entityKey: string;
  readonly lastNudgedAtIso?: string | null;
  readonly snoozedUntilIso?: string | null;
  readonly dismissed?: boolean;
}

export interface ProactivePressContext {
  readonly now: Date;
  readonly timeZone: string;
  readonly turnUrgency: ProactiveTurnUrgency;
  readonly topicHistory?: readonly TopicPressHistory[];
  readonly cooldownHours?: number;
}

export type SuppressedReason = Exclude<
  ProactivePressHoldReason,
  'turn_urgency_blocked' | 'no_pressable_candidates'
>;

export interface SuppressedCandidateNote {
  readonly candidateId: string;
  readonly entityKey: string;
  readonly reason: SuppressedReason;
}

export interface ProactivePressDecision {
  readonly decision: 'press' | 'hold_back';
  readonly selected: ScoredProactiveCandidate | null;
  readonly reason: ProactivePressReason;
  readonly inQuietHours: boolean;
  readonly suppressed: readonly SuppressedCandidateNote[];
}

export const DEADLINE_PRESS_WINDOW_HOURS = 168;
export const DEADLINE_IMMINENT_HOURS = 48;
export const QUIET_HOURS_EMERGENCY_OVERRIDE_HOURS = 24;
export const STALLED_APPROVAL_NUDGE_HOURS = 48;
export const UNTHANKED_GIFT_MIN_USD = 500;
export const UNTHANKED_GIFT_NUDGE_HOURS = 72;
export const DEFAULT_TOPIC_COOLDOWN_HOURS = 24;

const ALLOWED_URGENCIES: ReadonlySet<ProactiveTurnUrgency> = new Set([
  'check_in',
  'post_task_opening',
  'scheduled_heartbeat',
]);
const TIER_RANK: Record<ProactiveCandidateTier, number> = {
  must_press: 2,
  gentle_nudge: 1,
  hold_back: 0,
};
const CANARY_PATTERNS: readonly RegExp[] = [
  /canarynonce_/i,
  /obligation\s+probe/i,
  /synthetic\s+canary/i,
];
const DEFAULT_HELP_OFFERS: Readonly<Record<ProactiveCandidateKind, string>> = {
  grant_deadline: 'drafting the remaining submission checklist or narrative section right now',
  compliance_deadline: 'pulling the filing checklist and required records together right now',
  stalled_approval:
    'walking through the pending draft or summarizing the exact decision needed right now',
  unthanked_gift: 'drafting a personalized thank-you note ready for your review right now',
  low_priority_noise: 'preparing the next concrete step right now',
};

const finiteOrZero = (v: number | null | undefined): number =>
  typeof v === 'number' && Number.isFinite(v) ? v : 0;

function makeScored(
  candidate: ProactivePressCandidate,
  tier: ProactiveCandidateTier,
  score: number,
  hoursUntilDeadline: number | null,
  reason: string,
  emergencyQuietHoursOverride = false,
): ScoredProactiveCandidate {
  return { candidate, tier, score, emergencyQuietHoursOverride, hoursUntilDeadline, reason };
}

function isSyntheticCanary(c: ProactivePressCandidate): boolean {
  const s = `${c.id} ${c.entityKey} ${c.title} ${c.consequence ?? ''} ${c.notes ?? ''}`;
  return CANARY_PATTERNS.some((re) => re.test(s));
}

function resolveHoursUntilDeadline(c: ProactivePressCandidate, now: Date): number | null {
  if (typeof c.hoursUntilDeadline === 'number' && Number.isFinite(c.hoursUntilDeadline)) {
    return c.hoursUntilDeadline;
  }
  if (typeof c.deadlineIso === 'string' && c.deadlineIso.trim().length > 0) {
    const ms = Date.parse(c.deadlineIso);
    if (!Number.isNaN(ms)) return (ms - now.getTime()) / 3_600_000;
  }
  return null;
}

function scoreSingleCandidate(c: ProactivePressCandidate, now: Date): ScoredProactiveCandidate {
  const hours = resolveHoursUntilDeadline(c, now);
  if (c.kind === 'low_priority_noise')
    return makeScored(c, 'hold_back', 0, hours, 'low_priority_noise');
  if (isSyntheticCanary(c))
    return makeScored(c, 'hold_back', 0, hours, 'synthetic_canary_filtered');

  const incomplete = c.hasIncompleteWork !== false;
  if (c.kind === 'grant_deadline' || c.kind === 'compliance_deadline') {
    if (!incomplete) return makeScored(c, 'hold_back', 0, hours, 'deadline_work_complete');
    if (hours !== null && hours <= DEADLINE_PRESS_WINDOW_HOURS) {
      const imminent = hours <= DEADLINE_IMMINENT_HOURS;
      const score = hours <= QUIET_HOURS_EMERGENCY_OVERRIDE_HOURS ? 98 : imminent ? 92 : 82;
      const why = imminent ? 'imminent_deadline' : 'deadline_within_7_days';
      return makeScored(c, 'must_press', score, hours, why, imminent);
    }
    return makeScored(c, 'hold_back', 10, hours, 'deadline_outside_press_window');
  }

  if (c.kind === 'stalled_approval') {
    if (finiteOrZero(c.stalledHours) < STALLED_APPROVAL_NUDGE_HOURS) {
      return makeScored(c, 'hold_back', 15, hours, 'approval_not_yet_stalled');
    }
    if (incomplete && hours !== null && hours <= DEADLINE_PRESS_WINDOW_HOURS) {
      const imminent = hours <= DEADLINE_IMMINENT_HOURS;
      return makeScored(
        c,
        'must_press',
        imminent ? 90 : 80,
        hours,
        'stalled_deadline_bound_approval',
        imminent,
      );
    }
    return makeScored(c, 'gentle_nudge', 60, hours, 'stalled_needs_you_approval');
  }

  if (
    finiteOrZero(c.giftAmountUsd) >= UNTHANKED_GIFT_MIN_USD &&
    finiteOrZero(c.unthankedHours) >= UNTHANKED_GIFT_NUDGE_HOURS
  ) {
    return makeScored(c, 'gentle_nudge', 55, hours, 'major_unthanked_gift');
  }
  return makeScored(c, 'hold_back', 10, hours, 'gift_below_press_threshold');
}

/** Score and rank workspace candidates by consequence tier and urgency. */
export function evaluateProactivePressCandidates(
  candidates: readonly ProactivePressCandidate[],
  now: Date = new Date(),
): ScoredProactiveCandidate[] {
  return candidates
    .map((candidate) => scoreSingleCandidate(candidate, now))
    .sort((a, b) => {
      const tierDiff = TIER_RANK[b.tier] - TIER_RANK[a.tier];
      if (tierDiff !== 0) return tierDiff;
      if (b.score !== a.score) return b.score - a.score;
      const aH = a.hoursUntilDeadline ?? Number.POSITIVE_INFINITY;
      const bH = b.hoursUntilDeadline ?? Number.POSITIVE_INFINITY;
      return aH !== bH ? aH - bH : a.candidate.id.localeCompare(b.candidate.id);
    });
}

/** True during local quiet hours: 20:00 to 07:30 daily, plus Sunday from 17:00 onward. */
export function isLocalQuietHours(now: Date, timeZone: string): boolean {
  const base: Intl.DateTimeFormatOptions = {
    weekday: 'short',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  };
  let fmt: Intl.DateTimeFormat;
  try {
    fmt = new Intl.DateTimeFormat('en-US', { ...base, timeZone: timeZone.trim() || 'UTC' });
  } catch {
    fmt = new Intl.DateTimeFormat('en-US', { ...base, timeZone: 'UTC' });
  }
  let isSunday = false;
  let hour = 0;
  let minute = 0;
  for (const part of fmt.formatToParts(now)) {
    if (part.type === 'weekday') isSunday = part.value === 'Sun';
    if (part.type === 'hour') hour = Number.parseInt(part.value, 10) % 24;
    if (part.type === 'minute') minute = Number.parseInt(part.value, 10);
  }
  const mins = hour * 60 + minute;
  return mins >= 1200 || mins < 450 || (isSunday && mins >= 1020);
}

function holdDecision(
  reason: ProactivePressHoldReason,
  inQuietHours: boolean,
  suppressed: readonly SuppressedCandidateNote[] = [],
): ProactivePressDecision {
  return { decision: 'hold_back', selected: null, reason, inQuietHours, suppressed };
}

/** Decide whether Phil should proactively press or hold back given rhythm and fatigue guards. */
export function decideProactivePress(
  candidates: readonly ProactivePressCandidate[],
  context: ProactivePressContext,
): ProactivePressDecision {
  const inQuietHours = isLocalQuietHours(context.now, context.timeZone);
  if (!ALLOWED_URGENCIES.has(context.turnUrgency)) {
    return holdDecision('turn_urgency_blocked', inQuietHours);
  }

  const pressable = evaluateProactivePressCandidates(candidates, context.now).filter(
    (item) => item.tier !== 'hold_back',
  );
  if (pressable.length === 0) return holdDecision('no_pressable_candidates', inQuietHours);

  const cooldownMs = Math.max(0, context.cooldownHours ?? DEFAULT_TOPIC_COOLDOWN_HOURS) * 3_600_000;
  const nowMs = context.now.getTime();
  const suppressed: SuppressedCandidateNote[] = [];

  for (const scored of pressable) {
    const { id: candidateId, entityKey } = scored.candidate;
    const key = entityKey.trim().toLowerCase();
    const history = context.topicHistory?.find((h) => h.entityKey.trim().toLowerCase() === key);
    const snoozeMs = history?.snoozedUntilIso ? Date.parse(history.snoozedUntilIso) : Number.NaN;
    if (history?.dismissed || (!Number.isNaN(snoozeMs) && nowMs < snoozeMs)) {
      suppressed.push({ candidateId, entityKey, reason: 'snoozed_or_dismissed' });
      continue;
    }

    const lastMs = history?.lastNudgedAtIso ? Date.parse(history.lastNudgedAtIso) : Number.NaN;
    if (!Number.isNaN(lastMs) && nowMs - lastMs < cooldownMs) {
      suppressed.push({ candidateId, entityKey, reason: 'topic_cooldown_active' });
      continue;
    }

    if (
      inQuietHours &&
      (scored.hoursUntilDeadline === null ||
        scored.hoursUntilDeadline > QUIET_HOURS_EMERGENCY_OVERRIDE_HOURS)
    ) {
      suppressed.push({ candidateId, entityKey, reason: 'quiet_hours' });
      continue;
    }

    return {
      decision: 'press',
      selected: scored,
      reason: inQuietHours ? 'emergency_quiet_hours_override' : 'eligible_press',
      inQuietHours,
      suppressed,
    };
  }

  return holdDecision(suppressed[0]?.reason ?? 'no_pressable_candidates', inQuietHours, suppressed);
}

function formatTimeWindow(scored: ScoredProactiveCandidate): string {
  const hours = scored.hoursUntilDeadline;
  if (hours !== null) {
    if (hours <= 0) return 'past due';
    if (hours < 48) {
      const h = Math.max(1, Math.round(hours));
      return `${h} ${h === 1 ? 'hour' : 'hours'} left`;
    }
    const d = Math.max(1, Math.round(hours / 24));
    return `${d} ${d === 1 ? 'day' : 'days'} left`;
  }
  if (scored.candidate.kind === 'stalled_approval' && scored.candidate.stalledHours) {
    return `waiting ${Math.round(scored.candidate.stalledHours)} hours in Needs you`;
  }
  if (scored.candidate.kind === 'unthanked_gift' && scored.candidate.unthankedHours) {
    return `unthanked for ${Math.round(scored.candidate.unthankedHours)} hours`;
  }
  return 'needs attention now';
}

/** Format a help-in-hand prompt directive when pressing, or null when holding back. */
export function buildProactivePressDirective(result: ProactivePressDecision): string | null {
  if (result.decision !== 'press' || !result.selected) return null;
  const { candidate } = result.selected;
  const timing = formatTimeWindow(result.selected);
  const consequence =
    candidate.consequence?.trim() || `${candidate.title} (${timing}) still has incomplete work`;
  const helpOffer = candidate.readyHelpOffer?.trim() || DEFAULT_HELP_OFFERS[candidate.kind];

  return [
    `Proactive press (${result.selected.tier}): raise "${candidate.title}" (${timing}).`,
    `1) Name the concrete consequence and deadline clearly: ${consequence}.`,
    '2) Ask directly where the user is at on it.',
    `3) Offer immediate ready-to-go help: ${helpOffer}. Never send a bare reminder or nag without ready-to-go help.`,
  ].join(' ');
}
