/**
 * @module features/settings/skills/skillBadges
 *
 * Pure (UI-free) presentation helpers for the Skills settings panel: maps a
 * catalog skill's access + risk class to a short badge label and a warm-paper
 * token color. No React, no I/O, so it is unit-tested directly.
 *
 * The risk vocabulary mirrors the skills catalog model
 * (`@features/skills` -> `SkillRisk`); we do not redefine it, only describe it.
 */
import { SETTINGS_THEME as T } from '../shell/settingsTheme';
import type { SkillEntry, SkillRisk } from '@features/skills';

/** A render-ready badge: short label + a foreground/background token pair. */
export type SkillBadge = {
  label: string;
  /** Short helper sentence for the title attribute (accessibility / hover). */
  title: string;
  fg: string;
  bg: string;
};

/** Badge describing whether a skill reads or writes org data. */
export function accessBadge(access: SkillEntry['access']): SkillBadge {
  if (access === 'read') {
    return {
      label: 'Reads data',
      title: 'Read-only: Phil looks at your data and answers, it does not change anything.',
      fg: T.muted,
      bg: T.surface,
    };
  }
  return {
    label: 'Can draft changes',
    title: 'Write: Phil prepares a change for an admin to approve before anything is saved.',
    fg: T.gold,
    bg: T.goldSoft,
  };
}

/** Human label for a risk class, used as the second badge on a skill row. */
export function riskLabel(risk: SkillRisk): string {
  switch (risk) {
    case 'read_only':
      return 'No approval needed';
    case 'commits_on_approve':
      return 'Saves on approval';
    case 'draft':
      return 'Confirmed in chat';
    default:
      return 'Reviewed';
  }
}
