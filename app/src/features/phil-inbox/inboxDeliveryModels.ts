import type { PhilNotifyPrefs } from '@api';
import type {
  ChecklistModel,
  CreatorStudioModel,
  ExpandedAction,
  ExpandedChip,
} from '@features/widgets';
import {
  DAILY_CAP_MAX,
  minutesToClock,
  quietWindowSummary,
  timezoneOptions,
} from './notifyPrefsModel';

export interface QuietPreset {
  readonly id: string;
  readonly label: string;
  readonly start: number;
  readonly end: number;
}

export const QUIET_PRESETS: readonly QuietPreset[] = [
  { id: '20:00-08:00', label: '8:00 PM - 8:00 AM', start: 1200, end: 480 },
  { id: '22:00-08:00', label: '10:00 PM - 8:00 AM', start: 1320, end: 480 },
  { id: '21:00-07:30', label: '9:00 PM - 7:30 AM', start: 1260, end: 450 },
  { id: 'off', label: 'Off', start: 0, end: 0 },
];

export const CAP_PRESETS: readonly number[] = [3, 5, 10, 0];

/** Cap timezone quick-pick chips in the creator studio so the chip row stays single-line. */
const MAX_TIMEZONE_CHIPS = 5;

export type ChannelModeId = 'in-app' | 'email' | 'sms' | 'all';

const CHANNEL_OPTIONS: readonly { readonly id: ChannelModeId; readonly label: string }[] = [
  { id: 'in-app', label: 'In-app only' },
  { id: 'email', label: 'In-app + Email' },
  { id: 'sms', label: 'In-app + SMS' },
  { id: 'all', label: 'In-app + Email + SMS' },
];

export function channelModeForPrefs(prefs: PhilNotifyPrefs): ChannelModeId {
  if (prefs.smsEnabled && prefs.emailEnabled) return 'all';
  if (prefs.emailEnabled) return 'email';
  if (prefs.smsEnabled) return 'sms';
  return 'in-app';
}

export function channelSummary(prefs: PhilNotifyPrefs): string {
  const parts: string[] = [];
  if (prefs.inboxEnabled) parts.push('In-app');
  if (prefs.emailEnabled) parts.push('Email');
  if (prefs.smsEnabled) parts.push('SMS');
  return parts.length > 0 ? parts.join(' + ') : 'Paused';
}

export function quietPresetIdForPrefs(prefs: PhilNotifyPrefs): string {
  if (prefs.quietStartMinute === prefs.quietEndMinute) return 'off';
  const match = QUIET_PRESETS.find(
    (preset) => preset.start === prefs.quietStartMinute && preset.end === prefs.quietEndMinute,
  );
  return match ? match.id : 'custom';
}

export function buildDeliveryClosedModel(
  prefs: PhilNotifyPrefs | null,
  visibility: 'full' | 'summary',
): ChecklistModel {
  if (!prefs) {
    return {
      done: 0,
      total: 3,
      items: [],
      zeroLine: 'Delivery preferences load when signed in.',
    };
  }
  const hasQuiet = prefs.quietStartMinute !== prefs.quietEndMinute;
  const hasCap = prefs.dailyCap > 0;
  const done = (prefs.inboxEnabled ? 1 : 0) + (hasQuiet ? 1 : 0) + (hasCap ? 1 : 0);
  return {
    done,
    total: 3,
    items:
      visibility === 'summary'
        ? []
        : [
            {
              id: 'quiet',
              title: quietWindowSummary(prefs),
              detail: prefs.timezone,
              state: hasQuiet ? 'done' : 'todo',
            },
            {
              id: 'channels',
              title: channelSummary(prefs),
              detail: 'Delivery channels',
              state: prefs.inboxEnabled ? 'done' : 'todo',
            },
            {
              id: 'cap',
              title: `Daily cap: ${prefs.dailyCap} of ${DAILY_CAP_MAX}`,
              detail: 'SMS and email ceiling',
              state: hasCap ? 'done' : 'todo',
            },
          ],
    zeroLine: 'Delivery preferences are private to the signed-in operator.',
    action: { label: 'Edit quiet hours' },
  };
}

export function buildDeliveryExpandedModel(params: {
  draft: PhilNotifyPrefs | null;
  dirty: boolean;
  saved: boolean;
  saving: boolean;
  loading: boolean;
  loadError: boolean;
  saveError: string | null;
  visibility: 'full' | 'summary';
}): Omit<CreatorStudioModel, 'handlers'> {
  const { draft, dirty, saved, saving, loading, loadError, saveError, visibility } = params;
  const error = loadError
    ? 'Your preferences could not be loaded right now. Try again in a moment.'
    : (saveError ?? undefined);
  if (visibility === 'summary' || !draft) {
    return {
      headline: draft ? quietWindowSummary(draft) : undefined,
      headerActions:
        visibility === 'full' && loadError
          ? [{ id: 'retry-prefs', label: 'Retry', tone: 'primary' }]
          : [],
      fields: [],
      preview: {
        tag: 'DELIVERY SCHEDULE',
        title: draft ? quietWindowSummary(draft) : 'Delivery preferences',
        subtitle: 'Signed-in operator delivery schedule.',
        facts: [],
      },
      actions: [],
      loading,
      error,
      zeroLine:
        visibility === 'summary'
          ? 'Delivery preferences are private to the signed-in operator.'
          : 'Sign in to manage delivery preferences and quiet hours.',
    };
  }

  const quietActiveId = quietPresetIdForPrefs(draft);
  const quietOptions: ExpandedChip[] = QUIET_PRESETS.map((p) => ({ id: p.id, label: p.label }));
  if (quietActiveId === 'custom') {
    quietOptions.unshift({
      id: 'custom',
      label: `${minutesToClock(draft.quietStartMinute)} - ${minutesToClock(draft.quietEndMinute)}`,
    });
  }

  const capOptions: ExpandedChip[] = CAP_PRESETS.map((cap) => ({
    id: String(cap),
    label: cap === 0 ? 'Paused (0 / day)' : `Max ${cap} / day`,
  }));
  if (!CAP_PRESETS.includes(draft.dailyCap)) {
    capOptions.unshift({ id: String(draft.dailyCap), label: `Max ${draft.dailyCap} / day` });
  }

  const tzOptions: ExpandedChip[] = timezoneOptions(draft.timezone)
    .slice(0, MAX_TIMEZONE_CHIPS)
    .map((zone) => ({ id: zone, label: zone }));

  const saveAction: ExpandedAction = {
    id: 'save',
    label: saving ? 'Saving...' : saved && !dirty ? 'Saved' : 'Save preferences',
    tone: saved && !dirty ? 'done' : 'primary',
    disabled: saving || !dirty,
  };
  const resetAction: ExpandedAction = {
    id: 'reset',
    label: 'Reset',
    tone: 'quiet',
    disabled: saving || !dirty,
  };

  const openUnreadAction: ExpandedAction = {
    id: 'open-unread',
    label: 'View inbox',
    tone: 'outline',
  };

  return {
    headline: quietWindowSummary(draft),
    headlineDelta: `Max ${draft.dailyCap}/day in ${draft.timezone}`,
    headerActions: [openUnreadAction, saveAction],
    fields: [
      { id: 'quiet', label: 'Quiet hours', options: quietOptions, activeId: quietActiveId },
      {
        id: 'cap',
        label: 'Daily outbound cap',
        options: capOptions,
        activeId: String(draft.dailyCap),
      },
      {
        id: 'channels',
        label: 'Channel routing',
        options: CHANNEL_OPTIONS,
        activeId: channelModeForPrefs(draft),
      },
      { id: 'timezone', label: 'Timezone', options: tzOptions, activeId: draft.timezone },
    ],
    preview: {
      tag: 'DELIVERY SCHEDULE',
      title: quietWindowSummary(draft),
      subtitle: `${channelSummary(draft)} (${draft.timezone})`,
      facts: [
        { label: 'Quiet window', value: quietWindowSummary(draft) },
        { label: 'Daily cap', value: `${draft.dailyCap} per day (max ${DAILY_CAP_MAX})` },
        { label: 'Channels', value: channelSummary(draft) },
        { label: 'Timezone', value: draft.timezone },
      ],
    },
    actions: [saveAction, resetAction],
    loading,
    error,
    zeroLine: 'Sign in to manage delivery preferences and quiet hours.',
  };
}
