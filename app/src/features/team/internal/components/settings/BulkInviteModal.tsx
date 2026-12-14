import React, { useEffect, useId, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { motion, AnimatePresence } from 'framer-motion';
import { Mail, Send, Loader2 } from 'lucide-react';
import { useToast } from '@components/ui/Toast';
import CustomSelect from '@components/ui/CustomSelect';
import {
  ModalDepthContext,
  useEscapeToClose,
  useFocusTrap,
  useModalDepth,
  useModalZIndex,
  useOverlayStack,
  useScrollLock,
} from '@components/ui/modal/useModalContract';
import { trackEvent } from '@lib/monitoring';
import { describeInviteFailure } from '@lib/inviteFailure';
import { teamApi } from '@api';
import { getAssignableRoles } from './constants';

/**
 * Invite several teammates at once from a pasted list of addresses.
 *
 * On the Modal contract since 2026-09-02 (D1.1c): portalled to `document.body`
 * (it rendered inside the settings column at z-index 99999), layered on the
 * `modal` rung, a labelled `aria-modal` dialog, focus on the address field and
 * restored to the opener on close, Tab kept inside, body scroll locked, Escape
 * closing the topmost overlay only. The card is untouched.
 */
export const BulkInviteModal = ({ isOpen, onClose, nonprofitId, onRefresh, currentUserRole }) => {
  const toast = useToast();
  const [emailsRaw, setEmailsRaw] = useState('');
  const availableRoles = getAssignableRoles(currentUserRole);
  const [selectedRole, setSelectedRole] = useState(availableRoles[0]?.value || 'staff');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const cardRef = useRef<HTMLDivElement>(null);
  const emailsRef = useRef<HTMLTextAreaElement>(null);
  const titleId = useId();
  const depth = useModalDepth();
  const resolvedZIndex = useModalZIndex('modal');
  const overlayId = useOverlayStack(isOpen, depth);
  useScrollLock(isOpen);
  useEscapeToClose(isOpen, overlayId, onClose, true);
  useFocusTrap(isOpen, cardRef, emailsRef);

  useEffect(() => {
    if (!availableRoles.some((role) => role.value === selectedRole)) {
      setSelectedRole(availableRoles[0]?.value || '');
    }
  }, [availableRoles, selectedRole]);

  if (!isOpen || typeof document === 'undefined') return null;

  const handleInvite = async () => {
    // Extract emails using regex
    const emails = emailsRaw
      .split(/[\n,;]+/)
      .map((e) => e.trim().toLowerCase())
      .filter((e) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e)); // basic validation

    if (emails.length === 0) {
      toast.error('Please enter at least one valid email address.');
      return;
    }

    if (!selectedRole) {
      toast.error('You do not have permission to invite that access level.');
      return;
    }

    setIsSubmitting(true);
    let successCount = 0;
    const failures: string[] = [];

    try {
      // Note: Ideally bulk api endpoint. Using iterative loop for now based on current api
      for (const email of emails) {
        // `teamApi.sendInvitation` RESOLVES with `{ error }` when the edge
        // function fails; it does not throw. This loop used to discard the
        // return value and increment successCount unconditionally, so the
        // catch block below was dead for every server-side refusal and the
        // modal reported "Successfully invited N member(s)" for invitations
        // that were never mailed. Read the error.
        const { error } = await teamApi.sendInvitation({
          nonprofit_id: nonprofitId,
          email,
          role: selectedRole,
        });
        if (error) {
          console.error('Invite failed', email, error);
          failures.push(describeInviteFailure(email, error));
          continue;
        }
        successCount++;
      }

      trackEvent('team_invites_sent', {
        count: successCount,
        failed: failures.length,
        role: selectedRole,
        nonprofit_id: nonprofitId,
      });

      onRefresh();

      if (failures.length > 0) {
        // Stay open on partial or total failure: closing the modal on a red
        // result is what made the failure invisible.
        toast.error(
          successCount > 0
            ? `Sent ${successCount} of ${emails.length}. ${failures.join(' ')}`
            : `No invitations were sent. ${failures.join(' ')}`,
        );
        return;
      }

      toast.success(`Successfully invited ${successCount} member(s)!`);
      setEmailsRaw('');
      onClose();
    } catch (err) {
      console.error('Bulk invite failed', err);
      toast.error(
        `Sent ${successCount} of ${emails.length}. The rest were not sent: ${
          (err as { message?: string })?.message || 'unexpected error'
        }`,
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  return createPortal(
    <ModalDepthContext.Provider value={depth + 1}>
      <AnimatePresence>
        <div
          style={{
            position: 'fixed',
            inset: 0,
            background: 'var(--ml-media-overlay-scrim)',
            backdropFilter: 'blur(4px)',
            zIndex: resolvedZIndex,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: '1rem',
          }}
        >
          <motion.div
            ref={cardRef}
            role="dialog"
            aria-modal="true"
            aria-labelledby={titleId}
            tabIndex={-1}
            initial={{ opacity: 0, scale: 0.95, y: 20 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.95, y: 20 }}
            style={{
              background: 'var(--ml-color-surface-card, #fff)',
              borderRadius: '24px',
              width: '100%',
              maxWidth: '550px',
              overflow: 'hidden',
              boxShadow: '0 24px 48px rgba(0,0,0,0.2)',
              outline: 'none',
            }}
          >
            <div
              style={{
                padding: '1.5rem 2rem',
                borderBottom: '1px solid var(--ml-color-border-subtle, rgba(0,0,0,0.06))',
              }}
            >
              <h3
                id={titleId}
                style={{
                  margin: 0,
                  fontSize: '1.25rem',
                  fontWeight: '800',
                  color: 'var(--ml-color-text-primary, var(--ml-media-overlay-dark))',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '0.5rem',
                }}
              >
                <Mail color="var(--ml-color-info)" size={20} /> Bulk Invite Team Members
              </h3>
              <p
                style={{
                  margin: '0.3rem 0 0',
                  color: 'var(--ml-color-text-muted, #666)',
                  fontSize: '0.85rem',
                }}
              >
                Paste multiple email addresses separated by commas or line breaks.
              </p>
            </div>

            <div style={{ padding: '2rem' }}>
              <div style={{ marginBottom: '1.5rem' }}>
                <label
                  style={{
                    display: 'block',
                    fontSize: '0.8rem',
                    fontWeight: '700',
                    color: 'var(--ml-color-text-primary)',
                    marginBottom: '0.5rem',
                  }}
                >
                  Email Addresses
                </label>
                <textarea
                  ref={emailsRef}
                  value={emailsRaw}
                  onChange={(e) => setEmailsRaw(e.target.value)}
                  placeholder="e.g. brandy@allpeoples.org, hosffman@allpeoples.org"
                  aria-label="Email Addresses"
                  style={{
                    width: '100%',
                    height: '120px',
                    padding: '1rem',
                    borderRadius: '12px',
                    border: '1px solid var(--ml-color-border-subtle, rgba(0,0,0,0.1))',
                    background: 'var(--ml-color-bg-surface, #fafafa)',
                    fontSize: '0.9rem',
                    fontFamily: 'inherit',
                    resize: 'none',
                    outline: 'none',
                  }}
                  onFocus={(e) => (e.target.style.border = '1px solid var(--ml-color-info)')}
                  onBlur={(e) =>
                    (e.target.style.border =
                      '1px solid var(--ml-color-border-subtle, rgba(0,0,0,0.1))')
                  }
                />
              </div>

              <div style={{ marginBottom: '1rem' }}>
                <label
                  style={{
                    display: 'block',
                    fontSize: '0.8rem',
                    fontWeight: '700',
                    color: 'var(--ml-color-text-primary)',
                    marginBottom: '0.5rem',
                  }}
                >
                  Base Role Setup
                </label>
                <CustomSelect
                  value={selectedRole}
                  onChange={(e) => setSelectedRole(e.target.value)}
                  style={{
                    width: '100%',
                  }}
                >
                  {availableRoles.map((r) => (
                    <option key={r.value} value={r.value}>
                      {r.label} - {r.desc}
                    </option>
                  ))}
                </CustomSelect>
                {availableRoles.length === 0 && (
                  <div
                    style={{
                      fontSize: '0.72rem',
                      color: 'var(--ml-color-danger)',
                      marginTop: '0.5rem',
                    }}
                  >
                    Only higher-tier administrators can send access invitations.
                  </div>
                )}
              </div>
            </div>

            <div
              style={{
                padding: '1.5rem 2rem',
                background: 'var(--ml-color-bg-surface, #fafafa)',
                borderTop: '1px solid var(--ml-color-border-subtle, rgba(0,0,0,0.06))',
                display: 'flex',
                justifyContent: 'flex-end',
                gap: '1rem',
              }}
            >
              <button
                type="button"
                onClick={onClose}
                style={{
                  padding: '0.75rem 1.5rem',
                  border: '1px solid var(--ml-color-border-subtle, rgba(0,0,0,0.1))',
                  background: 'var(--ml-color-surface-card, #fff)',
                  borderRadius: '8px',
                  fontWeight: '600',
                  color: 'var(--ml-color-text-primary)',
                  cursor: 'pointer',
                }}
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleInvite}
                disabled={isSubmitting || !emailsRaw.trim() || availableRoles.length === 0}
                style={{
                  padding: '0.75rem 1.5rem',
                  border: 'none',
                  background: 'var(--ml-color-info)',
                  color: '#fff',
                  borderRadius: '8px',
                  fontWeight: '700',
                  cursor:
                    isSubmitting || !emailsRaw.trim() || availableRoles.length === 0
                      ? 'not-allowed'
                      : 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '0.5rem',
                  opacity:
                    isSubmitting || !emailsRaw.trim() || availableRoles.length === 0 ? 0.6 : 1,
                }}
              >
                {isSubmitting ? <Loader2 size={16} className="animate-spin" /> : <Send size={16} />}
                {isSubmitting ? 'Sending Invites...' : 'Send Invitations'}
              </button>
            </div>
          </motion.div>
        </div>
      </AnimatePresence>
    </ModalDepthContext.Provider>,
    document.body,
  );
};
