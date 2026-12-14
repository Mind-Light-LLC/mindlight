/**
 * Email template registry: the single entry point Edge senders use to turn a
 * stable template name + props into `{ html, subject }`.
 *
 * To add a template: create `<Name>Email.tsx` (default-export the component, add a
 * `<Name>Email.PreviewProps` static for the `email dev` gallery), then add one
 * entry below. `satisfies TemplateEntry<Props>` keeps each entry's `subject(props)`
 * in lockstep with its component's prop type.
 *
 * Authored with BARE specifiers; see ./README.md for the dual-runtime import rule.
 */
import * as React from 'react';
import { render } from '@react-email/components';

import { ClaimApprovalEmail, type ClaimApprovalEmailProps } from './ClaimApprovalEmail.tsx';
import { ClaimRejectionEmail, type ClaimRejectionEmailProps } from './ClaimRejectionEmail.tsx';
import { WelcomeEmail, type WelcomeEmailProps } from './WelcomeEmail.tsx';
import {
  OnboardingCompleteEmail,
  type OnboardingCompleteEmailProps,
} from './OnboardingCompleteEmail.tsx';
import { TeamInviteEmail, type TeamInviteEmailProps } from './TeamInviteEmail.tsx';
import { ContactFormEmail, type ContactFormEmailProps } from './ContactFormEmail.tsx';
import {
  TicketConfirmationEmail,
  type TicketConfirmationEmailProps,
} from './TicketConfirmationEmail.tsx';
import {
  DonationConfirmationEmail,
  type DonationConfirmationEmailProps,
} from './DonationConfirmationEmail.tsx';
import { AuthActionEmail, type AuthActionEmailProps } from './AuthActionEmail.tsx';
import { AuthCodeEmail, type AuthCodeEmailProps } from './AuthCodeEmail.tsx';
import { ProdTruthAlertEmail, type ProdTruthAlertEmailProps } from './ProdTruthAlertEmail.tsx';
import { FlagLiveEmail, flagLiveSubject, type FlagLiveEmailProps } from './FlagLiveEmail.tsx';

interface TemplateEntry<P> {
  component: React.FC<P>;
  /** Subject line derived from the same props the body renders from. */
  subject: (props: P) => string;
}

const REGISTRY = {
  'claim-approval': {
    component: ClaimApprovalEmail,
    subject: (p: ClaimApprovalEmailProps) => `Claim Approved: ${p.organizationName}`,
  } satisfies TemplateEntry<ClaimApprovalEmailProps>,
  'claim-rejection': {
    component: ClaimRejectionEmail,
    subject: (p: ClaimRejectionEmailProps) =>
      `Update regarding your claim for ${p.organizationName}`,
  } satisfies TemplateEntry<ClaimRejectionEmailProps>,
  welcome: {
    component: WelcomeEmail,
    subject: () => 'Welcome to Mind Light!',
  } satisfies TemplateEntry<WelcomeEmailProps>,
  'onboarding-complete': {
    component: OnboardingCompleteEmail,
    subject: () => 'You are all set! Welcome to your dashboard',
  } satisfies TemplateEntry<OnboardingCompleteEmailProps>,
  'team-invite': {
    component: TeamInviteEmail,
    subject: (p: TeamInviteEmailProps) => `Join ${p.nonprofitName} on Mind Light`,
  } satisfies TemplateEntry<TeamInviteEmailProps>,
  'contact-form': {
    component: ContactFormEmail,
    subject: (p: ContactFormEmailProps) =>
      `New Contact Form Submission: ${p.subject || 'General Inquiry'}`,
  } satisfies TemplateEntry<ContactFormEmailProps>,
  // Platform ops alert (prod truth signal). Sent by prod-truth-probe and by
  // public.prod_truth_watchdog(). Subject leads with the verdict so it is
  // triageable from a lock screen without opening the mail.
  'prod-truth-alert': {
    component: ProdTruthAlertEmail,
    subject: (p: ProdTruthAlertEmailProps) =>
      p.kind === 'recovered'
        ? `[Mind Light] Recovered: ${p.probe} is answering again`
        : p.kind === 'probe_silent'
          ? `[Mind Light] Prod is unobserved: ${p.probe} probe has gone silent`
          : `[Mind Light] Phil is failing in production: ${p.probe}`,
  } satisfies TemplateEntry<ProdTruthAlertEmailProps>,
  // Flag it (T424): the reporter hears their flag is live. Sent by the outbox
  // dispatcher's flag_live_email reaction; the subject is their own line.
  'flag-live': {
    component: FlagLiveEmail,
    subject: flagLiveSubject,
  } satisfies TemplateEntry<FlagLiveEmailProps>,
  'ticket-confirmation': {
    component: TicketConfirmationEmail,
    subject: (p: TicketConfirmationEmailProps) => `Your tickets: ${p.eventTitle}`,
  } satisfies TemplateEntry<TicketConfirmationEmailProps>,
  'donation-confirmation': {
    component: DonationConfirmationEmail,
    subject: (p: DonationConfirmationEmailProps) =>
      `Thank you for supporting ${p.organizationName}`,
  } satisfies TemplateEntry<DonationConfirmationEmailProps>,
  // Supabase Auth emails (rendered by the send-auth-email hook).
  'auth-signup': {
    component: AuthActionEmail,
    subject: (p: AuthActionEmailProps) =>
      p.formattedToken
        ? `Your Mind Light verification code is ${p.formattedToken}`
        : 'Confirm your email for Mind Light',
  } satisfies TemplateEntry<AuthActionEmailProps>,
  'auth-magiclink': {
    component: AuthActionEmail,
    subject: (p: AuthActionEmailProps) =>
      p.formattedToken
        ? `Your Mind Light verification code is ${p.formattedToken}`
        : 'Your Mind Light sign-in link',
  } satisfies TemplateEntry<AuthActionEmailProps>,
  'auth-recovery': {
    component: AuthActionEmail,
    subject: () => 'Reset your Mind Light password',
  } satisfies TemplateEntry<AuthActionEmailProps>,
  'auth-invite': {
    component: AuthActionEmail,
    subject: () => 'You have been invited to join a team on Mind Light',
  } satisfies TemplateEntry<AuthActionEmailProps>,
  'auth-email-change': {
    component: AuthActionEmail,
    subject: (p: AuthActionEmailProps) =>
      p.formattedToken
        ? `Your Mind Light verification code is ${p.formattedToken}`
        : 'Confirm your new email address',
  } satisfies TemplateEntry<AuthActionEmailProps>,
  'auth-otp': {
    component: AuthCodeEmail,
    subject: (p: AuthCodeEmailProps) =>
      p.formattedToken
        ? `Your Mind Light verification code is ${p.formattedToken}`
        : 'Your Mind Light verification code',
  } satisfies TemplateEntry<AuthCodeEmailProps>,
} as const;

export type EmailTemplateName = keyof typeof REGISTRY;

export function isEmailTemplateName(value: unknown): value is EmailTemplateName {
  return typeof value === 'string' && value in REGISTRY;
}

/**
 * Render a template by name to inline HTML, plain-text companion, and subject.
 *
 * Always rendering `text` (`multipart/alternative`) prevents HTML-only spam
 * scoring in Exchange Online Protection (Outlook / M365), Proofpoint, Mimecast,
 * and SpamAssassin, and keeps transactional messages in Primary / Focused tabs.
 */
export async function renderByName(
  name: string,
  props: Record<string, unknown>,
): Promise<{ html: string; text: string; subject: string }> {
  if (!isEmailTemplateName(name)) {
    throw new Error(`Unknown email template: ${name}`);
  }
  const entry = REGISTRY[name];
  const component = entry.component as React.FC<Record<string, unknown>>;
  const subject = entry.subject as (props: Record<string, unknown>) => string;
  const element = React.createElement(component, props);
  const [html, text] = await Promise.all([render(element), render(element, { plainText: true })]);
  return { html, text, subject: subject(props) };
}
