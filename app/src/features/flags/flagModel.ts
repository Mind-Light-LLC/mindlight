import type { CSSProperties } from 'react';
import { glass } from '@styles/tokens.glass';
import { defineWorkspaceTheme } from '@styles/workspaceTheme';
import { radius, typography } from '@styles/tokens';
import { FLAG_LINE_MAX, type FlagSeverity, type flagsApi } from '@api';

/**
 * The reporter's words, the trail labels, and the sheet's tokens. Flag it is
 * chrome over every tab, not a workspace, so it wears the house gold from the
 * theme contract rather than a tab accent; the token set still comes from
 * `defineWorkspaceTheme` so every name matches the workspaces it sits over.
 */
const theme = defineWorkspaceTheme({
  id: 'flags',
  accentHex: '#8b6c2f',
  accentVar: '--ml-color-accent-gold',
  accentFallback: '#8b6c2f',
  accentSoftVar: '--ml-color-accent-gold-soft',
  accentSoftFallback: 'rgba(212, 175, 55, 0.12)',
});

export const FLAG_TOKENS = theme.TOKENS;
const T = FLAG_TOKENS;

/** The four words, exactly as the reporter reads them (FLAG_IT_PROGRAM.md, section 5). */
export const SEVERITY_OPTIONS: ReadonlyArray<{ value: FlagSeverity; label: string }> = [
  { value: 'stuck', label: "I'm stuck" },
  { value: 'workaround', label: 'I can work around it' },
  { value: 'small', label: 'Small thing' },
  { value: 'idea', label: 'An idea' },
];

/** The sheet's cap and its live count read the domain's number, so the two never drift. */
export const LINE_MAX = FLAG_LINE_MAX;

export const severityLabel = (severity: FlagSeverity): string =>
  SEVERITY_OPTIONS.find((o) => o.value === severity)?.label ?? severity;

/**
 * The row shapes, read off the domain through the barrel: `@api` exports the
 * api object and not its row types, and the barrel is not this cell's to edit.
 */
type ListMyFlags = Awaited<ReturnType<typeof flagsApi.listMyFlags>>;
export type FlagWithTrail = NonNullable<ListMyFlags['data']>[number];
export type FlagStatus = FlagWithTrail['flag']['status'];
export type IncidentCounts = NonNullable<
  Awaited<ReturnType<typeof flagsApi.incidentCounts>>['data']
>;

/** The eight statuses in the reporter's labels (FLAG_IT_PROGRAM.md, section 5). */
export const STATUS_LABELS: Readonly<Record<FlagStatus, string>> = {
  received: 'Received',
  seen: 'We can see it',
  fixing: 'Being fixed',
  on_the_way: 'On the way',
  live: 'Live',
  confirmed: 'Confirmed',
  reopened: 'Reopened',
  quiet_closed: 'Closed quietly',
};

/**
 * "Also seen by N other organizations": org_count counts the reporter's own
 * organization, so the others are one fewer, and the line is null (hidden)
 * when nobody else is on the incident. Counts only, never a name.
 */
export const othersLine = (counts: IncidentCounts | null): string | null => {
  const others = counts ? counts.org_count - 1 : 0;
  if (others <= 0) return null;
  return `Also seen by ${others} other ${others === 1 ? 'organization' : 'organizations'}`;
};

/** "Sep 17, 3:42 PM"; an unreadable timestamp prints nothing rather than "Invalid Date". */
export const formatWhen = (iso: string): string => {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleString('en-US', {
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  });
};

/** The first block of a uuid, enough to say "Flag 8c2f41d0" out loud. */
export const shortId = (id: string): string => id.split('-')[0] ?? id;

export const labelStyle: CSSProperties = {
  display: 'block',
  fontSize: typography.xs,
  fontWeight: typography.bold,
  textTransform: 'uppercase',
  letterSpacing: typography.wide,
  color: T.muted,
  marginBottom: '0.3rem',
};

export const helperStyle: CSSProperties = {
  margin: 0,
  fontSize: '0.76rem',
  fontWeight: 600,
  color: T.muted,
  lineHeight: 1.45,
};

export const fieldStyle: CSSProperties = {
  width: '100%',
  boxSizing: 'border-box',
  padding: '0.6rem 0.7rem',
  border: `1px solid ${T.borderSubtle}`,
  borderRadius: radius.md,
  background: T.bgSurface,
  color: T.ink,
  fontFamily: 'inherit',
  fontSize: '0.88rem',
  lineHeight: 1.5,
  resize: 'vertical',
};

/** The inset well the evidence block sits in. */
export const wellStyle: CSSProperties = {
  padding: '0.85rem 0.95rem',
  borderRadius: radius.lg,
  border: `1px solid ${T.borderSubtle}`,
  background: T.inkWash,
  display: 'flex',
  flexDirection: 'column',
  gap: '0.5rem',
};

/** A gold pill of small bold text: the selected severity word, or a flag's severity on its card. */
export const pillStyle: CSSProperties = {
  padding: '0.4rem 0.8rem',
  fontSize: '0.78rem',
  fontWeight: typography.bold,
  color: T.accent,
  background: T.accentSoft,
  border: `1px solid ${T.accent}`,
  borderRadius: radius.pill,
  fontFamily: 'inherit',
  cursor: 'pointer',
};

export const rowStyle: CSSProperties = { display: 'flex', gap: '0.5rem', alignItems: 'center' };
export const stackStyle: CSSProperties = { display: 'flex', flexDirection: 'column', gap: '1rem' };

/**
 * The flag sheets. The overlay glass is 92% white, so a sheet left open
 * underneath (the send receipt) prints through the list. The solid plate
 * stops that. `workspaceDialog` is the rung: the Phil chat popup paints one
 * step above `modal`, and a flag opened on `modal` cannot be clicked.
 */
export const flagSheetStyle: CSSProperties = {
  width: 'min(420px, 92vw)',
  background: glass.overlay.bgSolid,
};
