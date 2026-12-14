/**
 * Connected Google Workspace email state and governed outbound send handlers
 * for the Side Portal live draft stage. No em dashes.
 */
import { useEffect, useState } from 'react';
import { assistantActions, financialsApi } from '@api';
import googleWorkspace from '@api/domains/googleWorkspace';
import { useWorkspace } from '@contexts/WorkspaceContext';
import type { SidePortalLiveDraftPayload } from './sidePortalTypes';

const EMAIL_CHECK_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function cleanReceiptCopy(raw: string | undefined, fallback: string): string {
  if (!raw || !raw.trim()) return fallback;
  return raw.replace(/\*\*/g, '').trim();
}

export interface UseSidePortalDeliveryActionsParams {
  nonprofitId: string;
  draft: SidePortalLiveDraftPayload;
  effectiveKind: 'stewardship_note' | 'segment_mailer';
  to: string;
  subject: string;
  body: string;
  user?: { id?: string; email?: string | null; name?: string | null } | null;
}

export function useSidePortalDeliveryActions({
  nonprofitId,
  draft,
  effectiveKind,
  to,
  subject,
  body,
  user,
}: UseSidePortalDeliveryActionsParams) {
  const workspace = useWorkspace();
  const isAdminOrFounder = Boolean((workspace as { isAdminOrFounder?: unknown }).isAdminOrFounder);

  const [googleEmail, setGoogleEmail] = useState<string | null>(null);
  const [googleConnected, setGoogleConnected] = useState(false);
  const [checkingGoogle, setCheckingGoogle] = useState(false);
  const [busySend, setBusySend] = useState(false);
  const [busyThanked, setBusyThanked] = useState(false);
  const [giftThanked, setGiftThanked] = useState(false);
  const [receiptMsg, setReceiptMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    setReceiptMsg(null);
    setErrorMsg(null);
    setGiftThanked(false);
  }, [draft.id, effectiveKind]);

  useEffect(() => {
    let cancelled = false;
    if (!nonprofitId.trim()) {
      setGoogleConnected(false);
      setGoogleEmail(null);
      return undefined;
    }
    setCheckingGoogle(true);
    void googleWorkspace
      .checkGoogleConnection(nonprofitId)
      .then((conn: { connected?: boolean; google_email?: string | null }) => {
        if (cancelled) return;
        const email = typeof conn?.google_email === 'string' ? conn.google_email.trim() : '';
        setGoogleConnected(Boolean(conn?.connected && email));
        setGoogleEmail(conn?.connected && email ? email : null);
      })
      .catch(() => {
        if (!cancelled) {
          setGoogleConnected(false);
          setGoogleEmail(null);
        }
      })
      .finally(() => {
        if (!cancelled) setCheckingGoogle(false);
      });
    return () => {
      cancelled = true;
    };
  }, [nonprofitId]);

  const approverLabel = user?.name?.trim() || user?.email?.trim() || 'Authorized Team Member';
  const resolvedRecipientEmail =
    effectiveKind === 'segment_mailer' ? (draft.recipients?.[0]?.email ?? to).trim() : to.trim();
  const mailtoHref = `mailto:${encodeURIComponent(resolvedRecipientEmail)}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;

  const handleOpenGmail = () => {
    if (!googleEmail) return;
    setErrorMsg(null);
    const gmailUrl = `https://mail.google.com/mail/?view=cm&fs=1&tf=1&authuser=${encodeURIComponent(googleEmail)}&to=${encodeURIComponent(resolvedRecipientEmail)}&su=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
    window.open(gmailUrl, '_blank', 'noopener,noreferrer');
    setReceiptMsg(
      `Opened Gmail compose for ${googleEmail}${resolvedRecipientEmail ? ` to ${resolvedRecipientEmail}` : ''}.`,
    );
  };

  const handleConnectGoogle = async () => {
    setErrorMsg(null);
    try {
      const authUrl = await googleWorkspace.getGoogleAuthUrl(nonprofitId);
      if (typeof authUrl === 'string' && authUrl.trim()) {
        window.open(authUrl, 'google-auth', 'popup=yes,width=520,height=640');
        setReceiptMsg('Opened Google Workspace sign-in window.');
      } else {
        setErrorMsg('Google connection URL is unavailable right now.');
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Could not start Google connection.');
    }
  };

  const handleMarkGiftThanked = async () => {
    if (!draft.donationId) return;
    setBusyThanked(true);
    setErrorMsg(null);
    try {
      const res = await financialsApi.markDonationThanked(draft.donationId, approverLabel);
      if (res && typeof res === 'object' && (res as { error?: unknown }).error) {
        const errObj = (res as { error?: { message?: string } }).error;
        setErrorMsg(errObj?.message || 'Could not update gift thank-you status.');
        return;
      }
      setGiftThanked(true);
      setReceiptMsg('Gift marked thanked on the verified donor record.');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Could not mark gift thanked.');
    } finally {
      setBusyThanked(false);
    }
  };

  const handleGovernedSend = async () => {
    setErrorMsg(null);
    setReceiptMsg(null);
    const trimmedSubject = subject.trim();
    if (!trimmedSubject) {
      setErrorMsg('Add a subject line before sending.');
      return;
    }
    if (!body.trim()) {
      setErrorMsg('Add message body text before sending.');
      return;
    }

    if (effectiveKind === 'segment_mailer') {
      const validRecipients = (draft.recipients ?? []).filter((r) =>
        EMAIL_CHECK_RE.test(r.email.trim()),
      );
      setBusySend(true);
      try {
        const res =
          validRecipients.length > 0
            ? await assistantActions.execute(
                'mailer-send',
                {
                  title: draft.title || trimmedSubject,
                  audienceLabel: draft.audienceLabel || `${validRecipients.length} recipients`,
                  subject: trimmedSubject,
                  messages: validRecipients.map((r) => ({
                    to: r.email.trim(),
                    name: r.name,
                    subject: trimmedSubject,
                    body,
                  })),
                },
                nonprofitId,
                { userId: user?.id, userName: approverLabel, assistantKey: 'mailer' },
              )
            : await assistantActions.execute(
                'communication-draft',
                {
                  source: 'side_portal',
                  title: draft.title || trimmedSubject,
                  audienceLabel: draft.audienceLabel || 'Selected Donor Segment',
                  subject: trimmedSubject,
                  body,
                },
                nonprofitId,
                { userId: user?.id, userName: approverLabel },
              );
        if (!res.success) {
          setErrorMsg(res.message || 'Could not queue segment mailer.');
          return;
        }
        setReceiptMsg(
          cleanReceiptCopy(
            res.message,
            validRecipients.length > 0
              ? `Queued segment mailer (${validRecipients.length} recipients) for approval.`
              : 'Communication draft queued for segment review.',
          ),
        );
      } catch (err) {
        setErrorMsg(err instanceof Error ? err.message : 'Unable to queue segment mailer.');
      } finally {
        setBusySend(false);
      }
      return;
    }

    const trimmedTo = to.trim();
    if (!EMAIL_CHECK_RE.test(trimmedTo)) {
      setErrorMsg('Enter a valid recipient email address before sending.');
      return;
    }

    setBusySend(true);
    try {
      const res = await assistantActions.execute(
        'stewardship-send',
        {
          to: trimmedTo,
          subject: trimmedSubject,
          body,
          ...(draft.donationId ? { donationId: draft.donationId } : {}),
        },
        nonprofitId,
        { userId: user?.id, userName: approverLabel, assistantKey: 'stewardship' },
      );
      if (!res.success) {
        setErrorMsg(res.message || 'Could not stage stewardship email.');
        return;
      }
      if (isAdminOrFounder) {
        const workItemId = (res.data as { id?: string } | null)?.id;
        if (typeof workItemId === 'string' && workItemId.trim().length > 0) {
          const execRes = await assistantActions.executeWorkItem(workItemId, {
            userId: user?.id,
            userName: approverLabel,
          });
          if (!execRes.success) {
            setErrorMsg(execRes.message || 'Could not complete approved email send.');
            return;
          }
          setReceiptMsg(
            cleanReceiptCopy(
              execRes.message,
              `Approved by ${approverLabel} and sent to ${trimmedTo}.`,
            ),
          );
          return;
        }
        setReceiptMsg(
          cleanReceiptCopy(res.message, `Approved by ${approverLabel} and sent to ${trimmedTo}.`),
        );
        return;
      }
      setReceiptMsg('Queued for leadership approval');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Could not send email right now.');
    } finally {
      setBusySend(false);
    }
  };

  return {
    isAdminOrFounder,
    approverLabel,
    googleConnected,
    googleEmail,
    checkingGoogle,
    busySend,
    busyThanked,
    giftThanked,
    receiptMsg,
    errorMsg,
    mailtoHref,
    handleOpenGmail,
    handleConnectGoogle,
    handleMarkGiftThanked,
    handleGovernedSend,
  };
}
