/**
 * The one door an empty card is allowed to offer. A label without a click is
 * not a door, and a confirmed zero without a door is the faint sentence the
 * card frame no longer draws.
 */
import {
  dispatchDashboardSettingsNavigation,
  dispatchDashboardTabNavigation,
  type DashboardSettingsPanel,
} from '@lib/dashboardNavigation';

export interface CardEmptyAction {
  label: string;
  onClick: () => void;
}

export interface CardEmptyCopy {
  /** The fact, in a short heading. */
  title: string;
  /** One sentence naming what would appear. Omitted, the face sentence is used. */
  message?: string;
  action: CardEmptyAction;
}

/** The empty branch of `CardState`. `message` falls back to the face sentence. */
export function emptyCardState(
  copy: CardEmptyCopy,
  sentence?: string,
): { status: 'empty'; title: string; message: string; action: CardEmptyAction } {
  return {
    status: 'empty',
    title: copy.title,
    message: copy.message ?? sentence ?? '',
    action: copy.action,
  };
}

/** Switch the workspace to a tab. */
export function tabDoor(tab: string, label: string): CardEmptyAction {
  return { label, onClick: () => dispatchDashboardTabNavigation(tab, label) };
}

/** Open a Settings panel. */
export function settingsDoor(
  panel: DashboardSettingsPanel | (string & {}),
  label: string,
): CardEmptyAction {
  return { label, onClick: () => dispatchDashboardSettingsNavigation(panel, label) };
}

/**
 * Open Phil with a specific question. The prompt is staged and sent, so the
 * button does what it says.
 */
export function askPhilDoor(label: string, prompt: string, modeKey = 'home'): CardEmptyAction {
  return {
    label,
    onClick: () => {
      if (typeof window === 'undefined') return;
      window.dispatchEvent(
        new CustomEvent('open-phil', {
          detail: { prompt, modeKey, submitImmediately: true },
        }),
      );
    },
  };
}

export interface PhilCantShowInput {
  message: string;
  primary: CardEmptyAction;
  secondary?: CardEmptyAction;
  footnote?: string;
}

/** Dashed empty state for cards whose backing list or records do not exist yet. */
export function philCantShowState(input: PhilCantShowInput): {
  status: 'empty';
  title: string;
  message: string;
  action: CardEmptyAction;
  secondaryAction?: CardEmptyAction;
  footnote?: string;
} {
  return {
    status: 'empty',
    title: "Phil can't show this yet",
    message: input.message,
    action: input.primary,
    ...(input.secondary ? { secondaryAction: input.secondary } : {}),
    ...(input.footnote ? { footnote: input.footnote } : {}),
  };
}
