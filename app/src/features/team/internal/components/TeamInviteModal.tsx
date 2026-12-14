import React, { useEffect, useId, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { motion, AnimatePresence } from 'framer-motion';
import { X, Mail, UserPlus, Loader2, Send, Briefcase } from 'lucide-react';
import { teamApi } from '@api';
import { useToast } from '@components/ui/Toast';
import {
  ModalDepthContext,
  useEscapeToClose,
  useFocusTrap,
  useModalDepth,
  useModalZIndex,
  useOverlayStack,
  useScrollLock,
} from '@components/ui/modal/useModalContract';
import { useWorkspace } from '@contexts/WorkspaceContext';
import { describeInviteFailure } from '@lib/inviteFailure';
import { canInviteTeamRole } from '@lib/teamRoleTiers';
import { accentGlass } from '@styles/accentGlass';
import { colors, radius, shadows, typography } from '@styles/tokens';
import RoleSelector from './team-invite-modal/RoleSelector';
import InviteTextField from './team-invite-modal/InviteTextField';
import { ROLE_OPTIONS } from './team-invite-modal/constants';
import RecentlySent from './team-invite-modal/RecentlySent';

/** Indigo workspace accent shared across the Team glass surfaces (spec). */
const TEAM_ACCENT = 'var(--team-accent, #6366f1)';

/** Tint a #rrggbb token to an rgba string. */
const tint = (hex: string, alpha: number): string => {
  const match = /^#?([0-9a-fA-F]{6})$/.exec(hex.trim());
  if (!match) return `rgba(99, 102, 241, ${alpha})`;
  const value = Number.parseInt(match[1], 16);
  return `rgba(${(value >> 16) & 0xff}, ${(value >> 8) & 0xff}, ${value & 0xff}, ${alpha})`;
};

/**
 * Invite one teammate by email, with a role the caller may assign.
 *
 * On the Modal contract since 2026-09-02 (D1.1c): still portalled to
 * `document.body`, now layered on the `modal` rung (it painted on the toast
 * rung, above every toast it raised), a labelled `aria-modal` dialog, focus on
 * the email field and restored to the opener on close, Tab kept inside, body
 * scroll locked, Escape closing the topmost overlay only. The card is untouched.
 */
const TeamInviteModal = ({
  isOpen,
  onClose,
  nonprofitId,
  // The organization name is no longer read here: send-team-invitation resolves
  // it server-side from `nonprofits`, so the email cannot disagree with the DB.
  onInviteSent,
  initialEmail = '',
  initialRole = 'staff',
  initialPosition = '',
}) => {
  const { userRole, teamMemberCapabilities } = useWorkspace() as {
    userRole?: string;
    teamMemberCapabilities?: string[];
  };
  const [email, setEmail] = useState('');
  const [selectedRole, setSelectedRole] = useState('staff');
  const [proposedPosition, setProposedPosition] = useState('');
  const [loading, setLoading] = useState(false);
  const [sent, setSent] = useState([]);
  const toast = useToast();
  const cardRef = useRef<HTMLDivElement>(null);
  const emailRef = useRef<HTMLInputElement>(null);
  const titleId = useId();
  const depth = useModalDepth();
  const resolvedZIndex = useModalZIndex('modal');
  const overlayId = useOverlayStack(isOpen, depth);
  useScrollLock(isOpen);
  useEscapeToClose(isOpen, overlayId, onClose, true);
  useFocusTrap(isOpen, cardRef, emailRef);

  // Only offer roles the DB invite gate will accept for this actor
  // (public.can_manage_nonprofit_team_role). Falls back to the full list
  // ONLY when the workspace context is absent (storybook/tests); an empty
  // allowed set must stay empty, not widen to roles the DB rejects.
  const availableRoles = useMemo(() => {
    if (userRole == null) return ROLE_OPTIONS;
    return ROLE_OPTIONS.filter((option) =>
      canInviteTeamRole(userRole, option.id, teamMemberCapabilities ?? []),
    );
  }, [userRole, teamMemberCapabilities]);

  useEffect(() => {
    if (!isOpen) return;
    setEmail(initialEmail || '');
    setSelectedRole(initialRole || 'staff');
    setProposedPosition(initialPosition || '');
  }, [initialEmail, initialPosition, initialRole, isOpen]);

  // Clamp the selection to the allowed set: the default ('staff') or a Phil
  // prefill may name a role this actor cannot assign, and submitting it
  // would only bounce off the RLS insert gate.
  useEffect(() => {
    if (!isOpen || availableRoles.length === 0) return;
    if (!availableRoles.some((option) => option.id === selectedRole)) {
      setSelectedRole(availableRoles[0].id);
    }
  }, [availableRoles, isOpen, selectedRole]);

  if (!isOpen) return null;

  const handleInvite = async (e) => {
    e.preventDefault();
    const inviteeEmail = email.trim().toLowerCase();
    if (!inviteeEmail) {
      toast.error('Please enter an email address.');
      return;
    }

    setLoading(true);
    try {
      // ONE server-side call owns the whole invitation: it checks the caller's
      // tier, writes the row, mails it, and voids the row if the mail is
      // refused. The browser must NOT mail invitations itself.
      //
      // It used to: it inserted the row here and then called `send-email`
      // directly with the browser's own credentials. `send-email` filters
      // recipients against an anti-open-relay allowlist for ANY caller it
      // cannot positively authenticate, and that allowlist holds only the
      // public contact inboxes. So whenever the session token failed to reach
      // the function, an invite to a listed address (contact@mindlight.studio)
      // went out and an invite to any other address was refused with 401 --
      // same sender, same workspace, same click, silently different outcome.
      // send-team-invitation reaches `send-email` with the service-role bearer,
      // which is not recipient-filtered at all.
      const { data, error } = await teamApi.sendInvitation({
        nonprofit_id: nonprofitId,
        email: inviteeEmail,
        role: selectedRole,
        proposed_position: proposedPosition.trim(),
      });

      // api.invoke RESOLVES with { error } on failure; it never throws, so this
      // check is the only thing standing between a dead invite and a green toast.
      if (error) {
        console.error('Invite failed:', error);
        toast.error(describeInviteFailure(inviteeEmail, error));
        return;
      }

      // No client-side audit write: the tr_audit_nonprofit_invitations DB
      // trigger records the insert with the real audit_logs schema.
      setSent((prev) => [...prev, { email: inviteeEmail, role: selectedRole }]);
      toast.success(`Invitation sent to ${inviteeEmail}`);
      onInviteSent?.({
        email: inviteeEmail,
        role: selectedRole,
        id: data?.invitation?.id,
      });
      setEmail('');
    } catch (err) {
      console.error('Invite failed:', err);
      toast.error(describeInviteFailure(inviteeEmail, err));
    } finally {
      setLoading(false);
    }
  };

  return createPortal(
    <ModalDepthContext.Provider value={depth + 1}>
      <AnimatePresence>
        <div
          data-testid="team-invite-modal"
          onMouseDown={onClose}
          style={{
            position: 'fixed',
            top: 0,
            left: 0,
            width: '100vw',
            height: '100vh',
            background: colors.overlay50,
            zIndex: resolvedZIndex,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            backdropFilter: 'blur(4px)',
          }}
        >
          <motion.div
            ref={cardRef}
            role="dialog"
            aria-modal="true"
            aria-labelledby={titleId}
            tabIndex={-1}
            onClick={(e) => e.stopPropagation()}
            onMouseDown={(e) => e.stopPropagation()}
            initial={{ opacity: 0, scale: 0.95, y: 10 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.95, y: 10 }}
            style={{
              ...accentGlass(TEAM_ACCENT, 'overlay'),
              width: '90%',
              maxWidth: '480px',
              borderRadius: radius['4xl'],
              padding: '2rem',
              boxShadow: shadows['3xl'],
              position: 'relative',
              maxHeight: '90vh',
              overflowY: 'auto',
              outline: 'none',
            }}
          >
            <button
              type="button"
              onClick={onClose}
              aria-label="Close"
              style={{
                position: 'absolute',
                top: '1.5rem',
                right: '1.5rem',
                background: colors.overlay5,
                border: 'none',
                width: '32px',
                height: '32px',
                borderRadius: radius.full,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                cursor: 'pointer',
                color: colors.textSecondary,
              }}
            >
              <X size={16} />
            </button>

            {/* Header */}
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '0.75rem',
                marginBottom: '0.5rem',
              }}
            >
              <div
                style={{
                  width: '42px',
                  height: '42px',
                  borderRadius: radius.lg,
                  background: `linear-gradient(135deg, ${tint(TEAM_ACCENT, 0.15)} 0%, ${tint(TEAM_ACCENT, 0.05)} 100%)`,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <UserPlus size={20} color={TEAM_ACCENT} />
              </div>
              <div>
                <h2
                  id={titleId}
                  style={{
                    fontFamily: typography.serif,
                    fontSize: '1.3rem',
                    fontWeight: 800,
                    margin: 0,
                    color: colors.textPrimary,
                  }}
                >
                  Invite Team Member
                </h2>
                <p style={{ fontSize: '0.75rem', color: colors.textTertiary, margin: 0 }}>
                  They&apos;ll receive an email to join Mind Light
                </p>
              </div>
            </div>

            <form
              onSubmit={handleInvite}
              style={{
                display: 'flex',
                flexDirection: 'column',
                gap: '1.25rem',
                marginTop: '1.5rem',
              }}
            >
              <InviteTextField
                label="Email Address"
                icon={Mail}
                type="email"
                placeholder="team.member@example.com"
                value={email}
                onChange={setEmail}
                required
                inputRef={emailRef}
              />

              <InviteTextField
                label="Proposed Position"
                icon={Briefcase}
                placeholder="e.g. Lead Developer, Event Coordinator"
                value={proposedPosition}
                onChange={setProposedPosition}
              />

              {/* Role Selection */}
              <RoleSelector
                selectedRole={selectedRole}
                setSelectedRole={setSelectedRole}
                options={availableRoles}
              />

              {/* Submit Button */}
              <button
                type="submit"
                disabled={loading || !email || availableRoles.length === 0}
                style={{
                  width: '100%',
                  padding: '0.85rem',
                  background: `linear-gradient(135deg, ${TEAM_ACCENT} 0%, ${colors.purpleDark} 100%)`,
                  border: 'none',
                  borderRadius: radius.lg,
                  color: colors.white,
                  fontSize: '0.9rem',
                  fontWeight: 800,
                  cursor: loading || !email ? 'not-allowed' : 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: '0.5rem',
                  marginTop: '0.5rem',
                  opacity: loading || !email ? 0.7 : 1,
                  transition: 'opacity 0.2s',
                }}
              >
                {loading ? (
                  <Loader2 size={16} style={{ animation: 'spin 1s linear infinite' }} />
                ) : (
                  <Send size={16} />
                )}
                {loading ? 'Sending...' : 'Send Invitation'}
              </button>
            </form>

            {/* Recently Sent */}
            {sent.length > 0 && <RecentlySent sent={sent} />}
          </motion.div>
        </div>
      </AnimatePresence>
    </ModalDepthContext.Provider>,
    document.body,
  );
};

export default TeamInviteModal;
