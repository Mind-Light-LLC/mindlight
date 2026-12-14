import api from '@api/client';

/**
 * ═══════════════════════════════════════════════════════════════════════════
 * EMAIL DOMAIN API
 * ═══════════════════════════════════════════════════════════════════════════
 *
 * Thin, typed wrapper over the `send-email` edge function. Email HTML is NOT
 * built here. Each method names a React Email template and passes typed props.
 * The template is rendered server-side in the edge function (single source of
 * truth: supabase/functions/_shared/emails). The `from` address is server-locked,
 * so callers never set it.
 *
 * Prop shapes must match the corresponding template's props in
 * supabase/functions/_shared/emails/<Name>Email.tsx (cross-runtime contract;
 * email.test.ts guards the invocation shape).
 */

/** Raw passthrough for ad hoc mail. Prefer a named template method below. */
export interface RawEmailParams {
  to: string | string[];
  subject: string;
  html: string;
  /**
   * The organization this is sent on behalf of. NOT optional in effect for
   * commercial mail: `send-email` only builds its consent guard when a
   * nonprofitId is present, so omitting it bypasses the opt-out check AND
   * ships the message with an empty compliance footer, meaning no unsubscribe
   * link, no sender identification, and no List-Unsubscribe header. Anything
   * fanning out to an audience must pass it.
   */
  nonprofitId?: string;
}

export interface ContactInquiryParams {
  name: string;
  email: string;
  organization?: string;
  subject?: string;
  message: string;
}

export const emailApi = {
  /** Send a raw `{ to, subject, html }` email (no template). */
  send: (params: RawEmailParams) => api.invoke('send-email', params),

  /** Claim approved: claimant gains admin access to their organization. */
  sendClaimApproval: (claimantEmail: string, claimantName: string, organizationName: string) =>
    api.invoke('send-email', {
      to: claimantEmail,
      template: 'claim-approval',
      props: { claimantName, organizationName },
    }),

  /** Claim rejected, with a reason shown to the claimant. */
  sendClaimRejection: (
    claimantEmail: string,
    claimantName: string,
    organizationName: string,
    reason: string,
  ) =>
    api.invoke('send-email', {
      to: claimantEmail,
      template: 'claim-rejection',
      props: { claimantName, organizationName, reason },
    }),

  /** Welcome email on account creation. */
  sendWelcomeEmail: (email: string, name?: string) =>
    api.invoke('send-email', {
      to: email,
      template: 'welcome',
      props: { name },
    }),

  /**
   * Onboarding completion summary. `summary` (optional, back-compatible) lets the
   * concierge flow reflect what was actually set up (programs loaded, 990 revenue,
   * dashboard link) instead of a generic note.
   */
  sendOnboardingComplete: (
    email: string,
    name: string | undefined,
    organizationName: string,
    summary?: { programsCount?: number; revenueLabel?: string; dashboardUrl?: string },
  ) =>
    api.invoke('send-email', {
      to: email,
      template: 'onboarding-complete',
      props: { name, organizationName, ...summary },
    }),

  /** Team invitation with an accept link. */
  sendTeamInvite: (
    toEmail: string,
    nonprofitName: string,
    inviteUrl: string,
    role: string,
    inviterName: string,
  ) =>
    api.invoke('send-email', {
      to: toEmail,
      template: 'team-invite',
      props: { nonprofitName, inviteUrl, role, inviterName },
    }),

  /** Public contact form submission, routed to the internal inbox. */
  sendContactInquiry: (params: ContactInquiryParams) =>
    api.invoke('send-email', {
      to: 'contact@mindlight.studio',
      template: 'contact-form',
      props: params,
    }),
};
