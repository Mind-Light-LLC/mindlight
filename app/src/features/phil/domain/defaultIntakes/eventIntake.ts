import type { PhilIntakeFormV1 } from '../../types';
import { parsePhilUserHints, type PhilParsedUserHints } from '../../utils/parsePhilUserHints';
import {
  buildPrefilledEventDescription,
  buildPrefilledEventTitle,
  buildTimingNotesSeed,
  pickPhilNonprofitDigest,
  type PhilNonprofitDigest,
} from './buildEventIntakeDraftContent';

export type PhilEventIntakeBuildInput = {
  /** Latest user line that triggered intake (golden phrase or natural language). */
  userMessage: string;
  /** Dashboard nonprofit row or subset — used for title + description drafting. */
  nonprofit?: unknown;
};

function digestForBuild(nonprofit: unknown): ReturnType<typeof pickPhilNonprofitDigest> {
  return pickPhilNonprofitDigest(nonprofit);
}

/**
 * Event approval-queue intake — prefills an org-aware draft when `input` includes
 * `userMessage` and optionally `nonprofit` from the dashboard.
 */
export function buildEventPhilDefaultIntake(input?: PhilEventIntakeBuildInput): PhilIntakeFormV1 {
  const userMessage = (input?.userMessage ?? '').trim();
  const digest = digestForBuild(input?.nonprofit);
  const hints = parsePhilUserHints(userMessage);

  const nameValue =
    hints.suggestedTitle && !inferGenericFlavorOnly(userMessage, hints)
      ? titleCaseHint(hints.suggestedTitle, digest, userMessage)
      : buildPrefilledEventTitle(digest, userMessage, hints);

  const descriptionValue =
    userMessage || digest.name
      ? buildPrefilledEventDescription(digest, userMessage, hints)
      : _genericDescriptionPlaceholder();

  const timingValue =
    userMessage || digest.name ? buildTimingNotesSeed(userMessage, hints, digest) : '';

  return {
    version: 1,
    domainKey: 'event',
    modeKey: 'events',
    assistantAction: 'event-create',
    assistantAuditKey: 'events',
    title: 'Draft an event',
    intro:
      'We queued a **starter draft** from your message and org profile. Edit anything — nothing publishes until approval.\n\n' +
      '**Before you submit, a few things I need to get right:**\n' +
      '1. Who is this **for** (donors, volunteers, families, general public)?\n' +
      '2. **Venue style** — indoors / outdoors / hybrid / TBD?\n' +
      '3. **Date reality** — hard deadline, or a flexible window?\n\n' +
      'Reply in chat if something should change; the form is the contract we send to approval.',
    fields: [
      {
        id: 'name',
        label: 'Event title',
        kind: 'text',
        value: nameValue,
        placeholder: 'Your org’s community night',
      },
      {
        id: 'description',
        label: 'Description (draft)',
        kind: 'textarea',
        rows: 5,
        value: descriptionValue,
        placeholder: 'What happens, who should come, why it matters…',
      },
      {
        id: 'timingNotes',
        label: 'Timing & constraints (context for your date)',
        kind: 'textarea',
        rows: 4,
        value: timingValue,
        placeholder: 'Flexible on dates, avoid holiday weekends, prefer weekday evenings…',
      },
      {
        id: 'type',
        label: 'Event type',
        kind: 'select',
        value: 'free',
        // These three are the whole vocabulary `nonprofit_events_event_type_check`
        // accepts. A fourth option ("Community / other") used to sit here and could
        // not be saved: picking it violated the check constraint and the event was
        // never created.
        options: [
          { value: 'free', label: 'Free / RSVP' },
          { value: 'paid', label: 'Paid tickets' },
          { value: 'donation_suggested', label: 'Suggested donation' },
        ],
      },
      {
        id: 'startsAt',
        label: 'Start date & time',
        kind: 'datetime-local',
        placeholder: '',
      },
      { id: 'location', label: 'Location', kind: 'text', placeholder: 'City or venue' },
      {
        id: 'ticketed',
        label: 'Ticketed',
        kind: 'select',
        value: 'no',
        options: [
          { value: 'no', label: 'No' },
          { value: 'yes', label: 'Yes' },
        ],
      },
      {
        id: 'approvalAssigneeProfileId',
        label: 'Assign for approval (optional)',
        kind: 'select',
        options: [{ value: '', label: 'Default — org approval routing' }],
        optionsSource: 'nonprofit_team_roster',
      },
    ],
  };
}

/** When the only hint is a generic keyword, still blend with org-titled draft */
function inferGenericFlavorOnly(userMessage: string, hints: PhilParsedUserHints): boolean {
  if (!hints.suggestedTitle) return true;
  const fl = userMessage.toLowerCase();
  if (/gala|fundraiser|auction|workshop/.test(fl)) return false;
  return hints.suggestedTitle === 'Fundraiser' && fl.length < 40;
}

function titleCaseHint(hint: string, digest: PhilNonprofitDigest, _userMessage: string): string {
  const org = digest.name?.trim();
  if (!org) return hint;
  const flavor = hint.charAt(0).toUpperCase() + hint.slice(1);
  return `${possessiveShort(org)} ${flavor}`;
}

function possessiveShort(name: string): string {
  const n = name.trim();
  if (!n) return 'Your organization';
  return /s$/i.test(n) ? `${n}'` : `${n}'s`;
}

function _genericDescriptionPlaceholder(): string {
  return (
    '**Community event** for your organization.\n\n' +
    'Add a short narrative: purpose, audience, and what success looks like. This stays a draft until your team approves.'
  );
}
