/**
 * Shared Side Portal live artifact builders, launcher, and scene-native styles
 * for the Grants awards group (`awards`, `declines`, `reports`).
 * No em dashes.
 */
import type { CSSProperties } from 'react';
import { openSidePortal, type SidePortalLiveDraftPayload } from '@features/phil';
import {
  GRANTS_ACCENT,
  GRANT_WORKSPACE_TOKENS as T,
  ON_ACCENT,
  SUCCESS_BORDER,
  SUCCESS_SOFT,
} from '../../../workspace-v2/grantWorkspaceTokens';

export type GrantsLiveDraftPayload = SidePortalLiveDraftPayload & {
  domainLabel?: string;
  accentHex?: string;
  eyebrowLabel?: string;
  bodyLabel?: string;
  artifactKind?: 'grant-section' | 'funder-report';
};

export const GRANTS_PORTAL_ACCENT = '#9b59b6';

export function launchGrantsSidePortalDraft(
  payload: GrantsLiveDraftPayload,
  closePopup?: () => void,
): void {
  openSidePortal({ action: 'open', tab: 'live_draft', liveDraft: payload });
  if (
    typeof document !== 'undefined' &&
    !document.getElementById('ml-side-portal-card-workbench-slot')
  ) {
    closePopup?.();
  }
}

export function formatUsdCompact(amount: number | null | undefined): string {
  if (typeof amount !== 'number' || !Number.isFinite(amount) || amount <= 0) {
    return 'Amount unrecorded';
  }
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
    maximumFractionDigits: 0,
  }).format(amount);
}

export interface AwardAcceptanceDraftInput {
  id: string;
  title: string;
  funder: string;
  amountLabel: string;
  /** Null when the org never recorded one; left out of the email rather than guessed. */
  restriction: string | null;
  reportDueDate: string | null;
}

export function buildAwardAcceptanceDraft(
  input: AwardAcceptanceDraftInput,
): GrantsLiveDraftPayload {
  const dueLine = input.reportDueDate
    ? `Compliance report target date: ${input.reportDueDate}.`
    : 'Compliance report schedule: per grant agreement notice.';
  const restriction = input.restriction?.trim() || null;
  const citations = [
    `Award record: ${input.title} (${input.funder})`,
    `Awarded amount: ${input.amountLabel} · ${restriction ?? 'restriction not recorded'}`,
    dueLine,
  ];
  return {
    id: `grant-award-acceptance-${input.id}`,
    kind: 'stewardship_note',
    stewardshipKind: 'thank_you',
    domainLabel: 'Grants',
    accentHex: GRANTS_PORTAL_ACCENT,
    eyebrowLabel: 'Award Acceptance & Thank-You · Live Phil Stage',
    bodyLabel: 'Award Acceptance & Thank-You Email',
    artifactKind: 'grant-section',
    donorName: input.funder,
    title: `Award Acceptance: ${input.title}`,
    subject: `Thank you and award acceptance for ${input.title}`,
    fallbackBody: [
      `Dear ${input.funder} Grants Team,`,
      '',
      `Thank you for selecting ${input.title} for grant support (${input.amountLabel}${restriction ? `, ${restriction.toLowerCase()}` : ''}). Our leadership has recorded the award terms and logged our reporting milestones.`,
      '',
      dueLine,
      '',
      'Please let us know if any additional countersigned schedule is needed prior to disbursement.',
      '',
      'With gratitude,',
      'Grants & Stewardship Team',
    ].join('\n'),
    prompt: `Draft a concise, grounded award acceptance and thank-you email to ${input.funder} for "${input.title}" (${input.amountLabel}${restriction ? `, restriction: ${restriction}` : ', restriction not recorded, so do not state one'}). ${dueLine} Cite only verified facts from the grant record and do not invent unrecorded program metrics.`,
    citations,
    autoStream: true,
  };
}

export interface DeclineFeedbackDraftInput {
  id: string;
  title: string;
  funder: string;
  decisionDate: string | null;
  feedbackNote: string | null;
  nextCycleDate: string | null;
}

export function buildDeclineFeedbackDraft(
  input: DeclineFeedbackDraftInput,
): GrantsLiveDraftPayload {
  const citations = [
    `Declined application: ${input.title} (${input.funder})`,
    input.decisionDate
      ? `Recorded decision date: ${input.decisionDate}`
      : 'Decision date not on record',
    ...(input.feedbackNote ? [`Logged learning note: ${input.feedbackNote}`] : []),
    ...(input.nextCycleDate ? [`Next-cycle target date: ${input.nextCycleDate}`] : []),
  ];
  return {
    id: `grant-decline-feedback-${input.id}`,
    kind: 'stewardship_note',
    stewardshipKind: 'check_in',
    domainLabel: 'Grants',
    accentHex: GRANTS_PORTAL_ACCENT,
    eyebrowLabel: 'Gracious Feedback Request · Live Phil Stage',
    bodyLabel: 'Feedback Request Email',
    artifactKind: 'grant-section',
    donorName: input.funder,
    title: `Feedback Request: ${input.title}`,
    subject: `Thank you for reviewing ${input.title} and brief feedback request`,
    fallbackBody: [
      `Dear ${input.funder} Program Team,`,
      '',
      `Thank you for considering our proposal for ${input.title}. While we understand this cycle was competitive, we appreciate the time your reviewers dedicated to our submission.`,
      '',
      input.nextCycleDate
        ? `As we prepare for our next-cycle target (${input.nextCycleDate}), we would welcome two or three brief pointers on how we might strengthen alignment.`
        : 'If your schedule permits, we would welcome two or three brief pointers on how we might strengthen a future submission.',
      '',
      'Warm regards,',
      'Grants & Partnerships Team',
    ].join('\n'),
    prompt: `Draft a gracious, brief funder feedback request email to ${input.funder} regarding our declined application "${input.title}". ${input.feedbackNote ? `Internal learning note: ${input.feedbackNote}.` : ''} ${input.nextCycleDate ? `Planned re-application date: ${input.nextCycleDate}.` : ''} Stay polite, concise, and grounded strictly in the recorded facts.`,
    citations,
    autoStream: true,
  };
}

export interface FunderReportDraftInput {
  id: string;
  title: string;
  funder: string;
  amountLabel: string;
  dueLabel: string;
  statusLabel: string;
}

export function buildFunderComplianceReportDraft(
  input: FunderReportDraftInput,
): GrantsLiveDraftPayload {
  const citations = [
    `Award: ${input.title} (${input.funder})`,
    `Awarded amount: ${input.amountLabel}`,
    `Reporting rule / due date: ${input.dueLabel}`,
    `Compliance status: ${input.statusLabel}`,
  ];
  return {
    id: `grant-funder-report-${input.id}`,
    kind: 'stewardship_note',
    domainLabel: 'Grants',
    accentHex: GRANTS_PORTAL_ACCENT,
    eyebrowLabel: 'Funder Compliance & Outcome Report · Live Phil Stage',
    bodyLabel: 'Funder Compliance Report',
    artifactKind: 'funder-report',
    donorName: input.funder,
    title: `Funder Compliance Report: ${input.title}`,
    subject: `Funder Compliance & Outcome Report: ${input.title}`,
    fallbackBody: [
      `Funder Compliance & Outcome Report: ${input.title}`,
      `Funder: ${input.funder}`,
      `Awarded Support: ${input.amountLabel}`,
      `Reporting Schedule: ${input.dueLabel} (${input.statusLabel})`,
      '',
      '1. Grant Compliance Summary',
      'Award milestones and restriction rules are tracked on the organization grant record. Attach reconciled finance ledger lines and verified program outcomes before final human sign-off.',
      '',
      '2. Milestone & Deliverable Attestation',
      `Current reporting workflow status: ${input.statusLabel}. Named leadership review is required prior to external submission.`,
    ].join('\n'),
    prompt: `Stream a structured Funder Compliance & Outcome Report for "${input.title}" funded by ${input.funder} (${input.amountLabel}; reporting schedule: ${input.dueLabel}; current status: ${input.statusLabel}). Cite only verified grant, finance, and program records, and explicitly mark any unrecorded expenditure or outcome figure for human attachment.`,
    citations,
    autoStream: true,
  };
}

export const AWARDS_DESK_STYLES = {
  shell: {
    display: 'flex',
    flexDirection: 'column',
    gap: '0.7rem',
    padding: '0.85rem 0.95rem',
    borderRadius: '12px',
    border: `1px solid ${T.borderStrong}`,
    background: T.bgSurface,
    color: T.ink,
  } satisfies CSSProperties,
  eyebrow: {
    fontSize: '0.68rem',
    fontWeight: 700,
    letterSpacing: '0.08em',
    textTransform: 'uppercase',
    color: T.muted,
    margin: 0,
  } satisfies CSSProperties,
  heading: {
    fontSize: '0.96rem',
    fontWeight: 600,
    color: T.ink,
    margin: 0,
  } satisfies CSSProperties,
  rowCard: {
    display: 'flex',
    flexDirection: 'column',
    gap: '0.5rem',
    padding: '0.65rem 0.75rem',
    borderRadius: '10px',
    border: `1px solid ${T.borderSubtle}`,
    background: T.card,
  } satisfies CSSProperties,
  input: {
    padding: '0.42rem 0.6rem',
    borderRadius: '8px',
    border: `1px solid ${T.borderStrong}`,
    background: T.card,
    color: T.ink,
    fontSize: '0.82rem',
    minHeight: '34px',
  } satisfies CSSProperties,
  primaryBtn: {
    display: 'inline-flex',
    alignItems: 'center',
    gap: '0.35rem',
    padding: '0.42rem 0.8rem',
    borderRadius: '999px',
    border: `1px solid ${GRANTS_ACCENT}`,
    background: GRANTS_ACCENT,
    color: ON_ACCENT,
    fontSize: '0.76rem',
    fontWeight: 700,
    cursor: 'pointer',
    minHeight: '34px',
  } satisfies CSSProperties,
  portalBtn: {
    display: 'inline-flex',
    alignItems: 'center',
    gap: '0.35rem',
    padding: '0.38rem 0.72rem',
    borderRadius: '999px',
    border: `1px solid ${GRANTS_ACCENT}`,
    background: T.goldSoft,
    color: T.ink,
    fontSize: '0.75rem',
    fontWeight: 700,
    cursor: 'pointer',
    minHeight: '34px',
  } satisfies CSSProperties,
  pillBtn: (active: boolean): CSSProperties => ({
    display: 'inline-flex',
    alignItems: 'center',
    gap: '0.3rem',
    padding: '0.3rem 0.65rem',
    borderRadius: '999px',
    border: `1px solid ${active ? GRANTS_ACCENT : T.borderStrong}`,
    background: active ? T.goldSoft : T.card,
    color: T.ink,
    fontSize: '0.74rem',
    fontWeight: active ? 700 : 500,
    cursor: 'pointer',
    minHeight: '32px',
  }),
  receiptBanner: {
    padding: '0.45rem 0.65rem',
    borderRadius: '8px',
    border: `1px solid ${SUCCESS_BORDER}`,
    background: SUCCESS_SOFT,
    color: T.ink,
    fontSize: '0.78rem',
    fontWeight: 600,
  } satisfies CSSProperties,
} as const;
