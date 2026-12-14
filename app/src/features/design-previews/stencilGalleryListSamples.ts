/**
 * Sample models for the stencil gallery: actions, feed, roster and calendar. Every name,
 * date and amount is a sample, not an organization's data.
 */
import {
  CalendarDays,
  FileCheck,
  History,
  Inbox,
  MessageSquare,
  PenLine,
  Receipt,
  Users,
} from 'lucide-react';
import type { StencilSample } from './stencilGalleryFaceSamples';

export const ACTIONS_SAMPLE: StencilSample<'actions'> = {
  title: 'Waiting on you',
  page: 'grants',
  icon: Inbox,
  purpose: 'Things waiting on someone. Each row opens that item.',
  ready: {
    total: 5,
    unit: 'waiting on you',
    items: [
      {
        id: 'act-1',
        title: 'Approve the spring report',
        detail: 'Due Friday',
        status: { label: 'Due soon', tone: 'warn' },
        icon: FileCheck,
      },
      {
        id: 'act-2',
        title: 'Sign the award letter',
        detail: 'From the chair',
        status: { label: 'Overdue', tone: 'danger' },
        icon: PenLine,
      },
      {
        id: 'act-3',
        title: 'Review two receipts',
        detail: 'Program supplies',
        status: { label: 'New', tone: 'ok' },
        icon: Receipt,
      },
      {
        id: 'act-4',
        title: 'Answer the funder question',
        detail: 'Budget narrative',
        icon: MessageSquare,
      },
      { id: 'act-5', title: 'Confirm the site visit', detail: 'Tuesday at 10' },
    ],
    zeroLine: 'Nothing is waiting on you.',
    action: { label: 'Open all 5' },
  },
  zero: { total: 0, unit: 'waiting on you', items: [], zeroLine: 'Nothing is waiting on you.' },
};

/** [title, detail, ISO time, when] for each feed row, newest first. */
const FEED_ROWS = [
  ['A gift of $250 came in', 'Online giving', '2026-12-07T09:40:00Z', '9:40'],
  ['The spring report was drafted', 'By Phil, for you to check', '2026-12-07T08:15:00Z', '8:15'],
  ['Two volunteers signed up', 'Saturday pantry shift', '2026-12-06T17:05:00Z', 'Yesterday'],
  ['The rent was paid', 'From operating', '2026-12-05T12:00:00Z', 'Sat'],
  ['A new program was added', 'Winter coats', '2026-12-04T15:30:00Z', 'Fri'],
] as const;

export const FEED_SAMPLE: StencilSample<'feed'> = {
  title: 'Since you were here',
  page: 'home',
  icon: History,
  purpose: 'What changed, newest first, each with its time.',
  ready: {
    entries: FEED_ROWS.map(([title, detail, at, when], idx) => ({
      id: `feed-${idx + 1}`,
      title,
      detail,
      at,
      when,
    })),
    span: 'this week',
    zeroLine: 'Nothing changed this week.',
    action: { label: 'See everything' },
  },
  zero: { entries: [], span: 'this week', zeroLine: 'Nothing changed this week.' },
};

export const ROSTER_SAMPLE: StencilSample<'roster'> = {
  title: 'Volunteers',
  page: 'team',
  icon: Users,
  purpose: 'People and organizations, each with a status chip.',
  ready: {
    total: 24,
    unit: 'volunteers',
    members: [
      {
        id: 'ros-1',
        title: 'Maya Chen',
        detail: 'Food pantry',
        status: { label: 'Active', tone: 'ok' },
      },
      {
        id: 'ros-2',
        title: 'Jordan Ellis',
        detail: 'Tutoring',
        status: { label: 'Needs a check', tone: 'warn' },
      },
      {
        id: 'ros-3',
        title: 'Northside Church',
        detail: 'Partner site',
        status: { label: 'Active', tone: 'ok' },
        kind: 'organization',
      },
      {
        id: 'ros-4',
        title: 'Sam Okafor',
        detail: 'Drivers',
        status: { label: 'Paused', tone: 'quiet' },
      },
      {
        id: 'ros-5',
        title: 'Priya Natarajan',
        detail: 'Front desk',
        status: { label: 'Active', tone: 'ok' },
      },
    ],
    byStatus: [
      { label: 'Active', tone: 'ok', count: 19 },
      { label: 'Needs a check', tone: 'warn', count: 3 },
      { label: 'Paused', tone: 'quiet', count: 2 },
    ],
    zeroLine: 'No volunteers are on the roster yet.',
    action: { label: 'Open the roster' },
  },
  zero: {
    total: 0,
    unit: 'volunteers',
    members: [],
    byStatus: [],
    zeroLine: 'No volunteers are on the roster yet.',
  },
};

/** The sample week, Monday first, with how many dated rows fall on each day. */
const WEEK = [
  ['2026-12-07', 'Mon', 7, 2],
  ['2026-12-08', 'Tue', 8, 0],
  ['2026-12-09', 'Wed', 9, 1],
  ['2026-12-10', 'Thu', 10, 0],
  ['2026-12-11', 'Fri', 11, 2],
  ['2026-12-12', 'Sat', 12, 0],
  ['2026-12-13', 'Sun', 13, 0],
] as const;

/** [title, detail, date, when] for each dated row, soonest first. */
const CALENDAR_ROWS = [
  ['Board meeting', 'Library room', '2026-12-07', 'Today'],
  ['Volunteer orientation', 'Six people', '2026-12-07', 'Today'],
  ['Grant report due', 'Harbor Fund', '2026-12-09', 'Wed 9'],
  ['Winter appeal mailing', 'Printed and posted', '2026-12-11', 'Fri 11'],
  ['Pantry restock', 'Two drivers', '2026-12-11', 'Fri 11'],
] as const;

export const CALENDAR_SAMPLE: StencilSample<'calendar'> = {
  title: 'This week',
  page: 'events',
  icon: CalendarDays,
  purpose: 'The week as seven days, then the dated rows, soonest first.',
  ready: {
    week: WEEK.map(([date, weekday, day, count], idx) => ({
      date,
      weekday,
      day,
      count,
      today: idx === 0,
    })),
    entries: CALENDAR_ROWS.map(([title, detail, date, when], idx) => ({
      id: `cal-${idx + 1}`,
      title,
      detail,
      date,
      when,
    })),
    zeroLine: 'Nothing is on the calendar this week.',
    action: { label: 'Open the calendar' },
  },
  zero: {
    week: WEEK.map(([date, weekday, day], idx) => ({
      date,
      weekday,
      day,
      count: 0,
      today: idx === 0,
    })),
    entries: [],
    zeroLine: 'Nothing is on the calendar this week.',
  },
};
