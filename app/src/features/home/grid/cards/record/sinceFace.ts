/**
 * "Since you last looked" (`since`, 1x2 to 2x2). Pure. Cuts the workspace activity feed
 * at the viewer's previous recorded visit to Home (`lastVisit.at`), or shows the newest
 * activity with an honest line on a first visit or before visits are recorded.
 */
import type { OrgActivityRow } from '@api';
import type { FeedSplitSegment } from '@features/widgets';
import { isoDay } from '../../data/homeWeek';
import type {
  FaceFigure,
  FaceModel,
  FaceSize,
  HomePageData,
} from '../../data/HomePageDataProvider';
import {
  actorAndAgentForRow,
  buildSincePhilBrief,
  buildSinceSplit,
  disciplineForActivity,
  isInternalTelemetryActivity,
  teamImpactForRow,
} from './sinceBriefModel';

export interface SinceRow {
  id: string;
  title: string;
  when: string;
  at?: string;
  isAgent: boolean;
  actorName: string;
  avatarUrl: string | null;
  actorRole: string | null;
  agentName: string | null;
  teamImpact: string;
  disciplineKey: string;
  disciplineLabel: string;
  disciplineColor: string;
  status: string | null;
}

export interface SinceReady {
  figure: FaceFigure;
  line: string;
  brief: string;
  split: FeedSplitSegment[];
  sinceLabel: string | null;
  counts: { phil: number; team: number };
  rows: SinceRow[];
  allRows: SinceRow[];
  hiddenCount: number;
  suppressedCount: number;
  notes: string[];
}

export type SinceFace = FaceModel<SinceReady>;
export type SinceInput = Pick<HomePageData, 'activity' | 'lastVisit' | 'reads'>;

const ROWS: Record<FaceSize, number> = { '1x1': 0, wide: 2, tall: 3, large: 5 };
const SOURCE_NOTE = 'From the workspace governance and audit feed.';

export const SINCE_EMPTY_TITLE = 'No activity yet';
export const SINCE_EMPTY_SENTENCE =
  'Gifts, grant moves, team changes, and other recorded work show up here.';
const CAPPED_NOTE = 'More activity sits past the newest 50 items in the feed.';
const plural = (n: number, one: string, many: string): string => (n === 1 ? one : many);
const clock = (at: Date): string =>
  at.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
const shortDay = (at: Date): string =>
  at.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });

function notReady({ reads, lastVisit }: SinceInput): SinceFace | null {
  const [act, vis] = [reads.activity.state, lastVisit.state];
  if (act === 'failed' && vis === 'failed') {
    return { state: 'failed', sentence: 'Could not load recent activity or your last visit.' };
  }
  if (act === 'failed') return { state: 'failed', sentence: 'Could not load recent activity.' };
  if (vis === 'failed')
    return { state: 'failed', sentence: 'Could not load when you last looked.' };
  return act === 'loading' || vis === 'loading' ? { state: 'loading' } : null;
}

const ACTION_PHRASES: Record<string, string> = {
  'program.created': 'added a program',
  'program.updated': 'updated a program',
  'program.status_changed': 'updated a program status',
  'grant_application.created': 'started a grant application',
  'grant_application.submitted': 'submitted a grant application',
  'grant_application.decided': 'recorded a grant decision',
  'team.member_joined': 'added a team member',
  'team.role_changed': 'updated a team role',
  'team.status_changed': 'updated a team member status',
  'team.member_removed': 'removed a team member',
  'mission.revised': 'updated the mission statement',
  'campaign.created': 'created a campaign',
  'campaign.status_changed': 'updated a campaign status',
  'file.uploaded': 'uploaded a file',
  'file.deleted': 'removed a file',
  'donation.created': 'recorded a gift',
  'donation.refunded': 'recorded a gift refund',
  'donation.disputed': 'flagged a disputed gift',
  'donation.payment_failed': 'noted a failed gift payment',
  'phil_work_item.executed': 'completed a task',
  'nonprofit.claimed': 'claimed the organization profile',
  'phil.draft_grant': 'drafted a grant application',
  'phil.draft_grant_answer': 'drafted a grant answer',
  'phil.check_deadlines': 'checked upcoming deadlines',
  'phil.sort_charge': 'categorized an expense',
  'phil.send_receipt': 'prepared a donor receipt',
  'phil.logged_obligation_receipt': 'logged an obligation receipt',
  'gift.recorded': 'recorded a gift',
  donation_recorded: 'recorded a gift',
  donor_updated: 'updated a donor record',
  donor_tagged: 'tagged a donor',
  work_item_approve: 'approved a Phil draft',
  grant_application_set_status: 'updated a grant application',
  'program-create': 'added a program',
  'entity-merge': 'merged duplicate records',
  'entity-auto-merge-queued': 'queued a record merge',
  'entity-auto-merge-failed': 'flagged a record merge issue',
};

const TARGET_LABELS: Record<string, string> = {
  grant: 'a grant application',
  grant_application: 'a grant application',
  phil_work_items: 'a Phil draft',
  phil_work_item: 'a Phil draft',
  work_item: 'a Phil draft',
  donor: 'a donor record',
  donation: 'a gift',
  program: 'a program',
  campaign: 'a campaign',
  team_member: 'a team member',
  file: 'a file',
  invoice: 'a bill',
  bill: 'a bill',
  obligation: 'an obligation',
  pledge: 'a pledge',
  event: 'an event',
};

const VERB_PAST: Record<string, string> = {
  draft: 'drafted',
  check: 'checked',
  sort: 'sorted',
  send: 'sent',
  create: 'created',
  update: 'updated',
  delete: 'deleted',
  remove: 'removed',
  approve: 'approved',
  submit: 'submitted',
  record: 'recorded',
  tag: 'tagged',
  review: 'reviewed',
  upload: 'uploaded',
};

const COLON_ID_SEGMENT = /^(?:\d+|[a-z]+-\d+|[0-9a-f]{8}-[0-9a-f-]{12,}|[0-9a-f]{16,})$/i;

function stripColonIdSuffix(action: string): string {
  if (!action || action.startsWith(':')) return '';
  const parts = action.split(':');
  while (parts.length > 0) {
    const tail = parts[parts.length - 1].trim();
    if (!tail || COLON_ID_SEGMENT.test(tail)) {
      parts.pop();
    } else {
      break;
    }
  }
  return parts
    .map((part) => part.trim())
    .filter(Boolean)
    .join(':');
}

function humanizeAction(row: OrgActivityRow): string {
  const action = (row.actionName ?? '').trim();
  const baseAction = stripColonIdSuffix(action);
  const targetKey = (row.targetType ?? '').trim().toLowerCase();
  const targetLabel = TARGET_LABELS[targetKey];
  if (!baseAction) return targetLabel ? `updated ${targetLabel}` : 'recorded an update';

  const baseLower = baseAction.toLowerCase();
  const mapped =
    ACTION_PHRASES[action.toLowerCase()] ??
    ACTION_PHRASES[baseLower] ??
    ACTION_PHRASES[baseLower.replace(/:/g, '.')];
  if (mapped) return mapped;

  const words = baseAction
    .replace(/^(phil|system)(?:[:/._\u2014-]+|$)/i, '')
    .split(/[:/._\u2014-]+/)
    .map((part) => part.trim().toLowerCase())
    .filter(Boolean);
  if (words.length === 0) return targetLabel ? `updated ${targetLabel}` : 'recorded an update';

  if (words.length === 2 && TARGET_LABELS[words[0]] && words[1].endsWith('ed')) {
    return `${words[1]} ${TARGET_LABELS[words[0]]}`;
  }
  const past = VERB_PAST[words[0]];
  if (past) {
    const rest = words.slice(1).join('_');
    const restLabel = TARGET_LABELS[rest] ?? (words.slice(1).join(' ') || targetLabel || '');
    return restLabel ? `${past} ${restLabel}` : past;
  }
  return words.join(' ');
}

/** Plain-language workspace label for a `since` feed entry detail line. */
export function workspaceLabelForActivity(
  raw: OrgActivityRow | undefined,
  fallbackTitle = '',
): string {
  return disciplineForActivity(raw, fallbackTitle).label;
}

function dayRelation(at: Date, now: Date): 'today' | 'yesterday' | 'older' {
  const target = isoDay(at);
  if (target === isoDay(now)) return 'today';
  const prev = isoDay(new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1));
  return target === prev ? 'yesterday' : 'older';
}

function formatRowWhen(iso: string, now: Date): string {
  const at = new Date(iso);
  if (Number.isNaN(at.getTime())) return '';
  const rel = dayRelation(at, now);
  return rel === 'today' ? clock(at) : rel === 'yesterday' ? 'Yesterday' : shortDay(at);
}

function formatSinceLabel(iso: string, now: Date): string | null {
  const at = new Date(iso);
  if (Number.isNaN(at.getTime())) return null;
  const rel = dayRelation(at, now);
  const word = rel === 'today' ? 'today' : rel === 'yesterday' ? 'yesterday' : shortDay(at);
  return `Since ${word} at ${clock(at)}`;
}

function toSinceRow(row: OrgActivityRow, now: Date): SinceRow {
  const who = actorAndAgentForRow(row);
  const actionPhrase = humanizeAction(row);
  const discipline = disciplineForActivity(row, actionPhrase);
  const prefix = who.agentName ? `${who.actorName} with ${who.agentName}` : who.actorName;
  return {
    id: row.id,
    title: `${prefix} ${actionPhrase}`,
    when: formatRowWhen(row.occurredAt, now),
    at: row.occurredAt,
    isAgent: who.isAgent,
    actorName: who.actorName,
    avatarUrl: who.avatarUrl,
    actorRole: who.actorRole,
    agentName: who.agentName,
    teamImpact: teamImpactForRow(row, discipline),
    disciplineKey: discipline.key,
    disciplineLabel: discipline.label,
    disciplineColor: discipline.color,
    status: row.status,
  };
}

function actorSplitLine(phil: number, team: number): string {
  const parts = [
    phil > 0 ? `${phil} by Phil` : '',
    team > 0 ? `${team} by ${plural(team, 'a teammate', 'teammates')}` : '',
  ].filter(Boolean);
  return parts.length > 0 ? parts.join(' · ') : 'Nothing has changed since you last looked.';
}

/** The `since` face at a size. `now` anchors relative day labels ("today", "yesterday"). */
export function sinceFace(input: SinceInput, size: FaceSize, now = new Date()): SinceFace {
  const blocked = notReady(input);
  if (blocked) return blocked;
  const { rows: rawFeedRows, hasOlder } = input.activity;
  if (rawFeedRows.length === 0) return { state: 'empty', sentence: SINCE_EMPTY_SENTENCE };

  const feedRows = rawFeedRows.filter((row) => !isInternalTelemetryActivity(row));
  const suppressedCount = rawFeedRows.length - feedRows.length;
  if (feedRows.length === 0 && input.lastVisit.state !== 'ready') {
    return { state: 'empty', sentence: SINCE_EMPTY_SENTENCE };
  }

  const visit = input.lastVisit;
  const cutAt = visit.state === 'ready' && visit.at ? Date.parse(visit.at) : null;
  const hasCut = cutAt !== null && Number.isFinite(cutAt);
  const matched = hasCut ? feedRows.filter((row) => Date.parse(row.occurredAt) > cutAt) : feedRows;
  if (matched.length === 0 && !hasCut) {
    return { state: 'empty', sentence: SINCE_EMPTY_SENTENCE };
  }

  const allRows = matched.map((row) => toSinceRow(row, now));
  const phil = allRows.filter((row) => row.isAgent).length;
  const team = allRows.length - phil;
  const capped = matched.length === feedRows.length && hasOlder;
  const shown = allRows.slice(0, ROWS[size]);
  const split = buildSinceSplit(allRows);
  const brief = buildSincePhilBrief(allRows, split);
  const unit = hasCut
    ? capped
      ? 'or more changes'
      : plural(matched.length, 'change', 'changes')
    : capped
      ? 'or more recent updates'
      : plural(matched.length, 'recent update', 'recent updates');
  const line = hasCut
    ? actorSplitLine(phil, team)
    : visit.state === 'ready'
      ? 'Your first visit here. Future visits count from now.'
      : 'Your last visit is not recorded yet, so this shows recent activity.';

  return {
    state: 'ready',
    figure: { value: matched.length, unit },
    line,
    brief,
    split,
    sinceLabel:
      hasCut && visit.state === 'ready' && visit.at ? formatSinceLabel(visit.at, now) : null,
    counts: { phil, team },
    rows: shown,
    allRows,
    hiddenCount: allRows.length - shown.length,
    suppressedCount,
    notes:
      size === 'large'
        ? [SOURCE_NOTE, ...(capped ? [CAPPED_NOTE] : [])]
        : capped
          ? [CAPPED_NOTE]
          : [],
  };
}
