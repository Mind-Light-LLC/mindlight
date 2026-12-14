import { useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { motion, AnimatePresence } from 'framer-motion';
import { useAuth } from '@contexts/AuthContext';
import { useWorkspace } from '@contexts/WorkspaceContext';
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
import { focusableWithin } from '@components/ui/modal/overlayRuntime';
import { EmployeeWorkspaceAccessSection } from './EmployeeWorkspaceAccessSection';
import type { OrgMapMember } from '../orgMap/orgMapTypes';
import { ROLE_COLORS } from './employee-card-modal/constants';
import { EmployeeProfileHeader } from './employee-card-modal/EmployeeProfileHeader';
import { EmployeeProfileSummary } from './employee-card-modal/EmployeeProfileSummary';
import { EmployeeDetailsGrid } from './employee-card-modal/EmployeeDetailsGrid';
import { EmployeeStatusControl } from './employee-card-modal/EmployeeStatusControl';
import { EmployeeApprovalRoleSection } from './employee-card-modal/EmployeeApprovalRoleSection';

/**
 * One teammate's card: profile, details, workspace access and status.
 *
 * On the Modal contract since 2026-09-02 (D1.1c): portalled to `document.body`
 * (it rendered inside the directory at z-index 99999), layered on the `modal`
 * rung, a dialog labelled by the member's name, focus on the first control and
 * restored to the opener on close, Tab kept inside, body scroll locked, Escape
 * closing the topmost overlay only. The scrim and the card stay two siblings
 * inside one fixed layer, as before.
 */
const EmployeeCardModal = ({
  isOpen,
  onClose,
  member,
  isOwner,
  canManageWorkspaceAccess = false,
  onRefresh,
}) => {
  const toast = useToast();
  const { user } = useAuth();
  const { setDashboardTab } = useWorkspace();
  const [isUpdating, setIsUpdating] = useState(false);
  const [status, setStatus] = useState(member?.status || 'active');
  const open = Boolean(isOpen && member);
  const cardRef = useRef<HTMLDivElement>(null);
  const firstControlRef = useRef<HTMLElement | null>(null);
  const depth = useModalDepth();
  const resolvedZIndex = useModalZIndex('modal');
  const overlayId = useOverlayStack(open, depth);
  useScrollLock(open);
  useEscapeToClose(open, overlayId, onClose, true);
  useLayoutEffect(() => {
    if (!open) return;
    firstControlRef.current = cardRef.current
      ? (focusableWithin(cardRef.current)[0] ?? null)
      : null;
  }, [open]);
  useFocusTrap(open, cardRef, firstControlRef);

  if (!open || typeof document === 'undefined') return null;

  const roleColor = ROLE_COLORS[member.role] || '#888';
  const isAdminRole = [
    'founder',
    'executive_director',
    'director',
    'admin',
    'board_member',
  ].includes(member.role);
  const isSelf = user?.id === member.profile_id;
  // A roster entry (listed from the org's public staff page) has no account:
  // no profile, no workspace access, nothing to suspend. Its name is on the
  // team row. Showing it the access editor and an "Account Inactive" toggle
  // would claim access it never had, and the toggle would mark it active.
  const isRosterEntry = !member.profile_id;
  const displayName = member.profiles?.full_name || member.full_name || 'Unknown User';

  const handleEditProfile = () => {
    onClose();
    if (typeof setDashboardTab === 'function') {
      setDashboardTab('settings:profile');
      return;
    }
    window.dispatchEvent(new CustomEvent('open-settings-modal', { detail: { tab: 'profile' } }));
  };

  const handleStatusToggle = async () => {
    if (!isOwner) return; // Only admins can update status typically
    try {
      setIsUpdating(true);
      const newStatus = status === 'active' ? 'inactive' : 'active';
      const res = await teamApi.updateMember(member.id, { status: newStatus });
      if (res.error) throw res.error;
      setStatus(newStatus);
      toast.success(newStatus === 'active' ? 'Member set to active.' : 'Member set to inactive.');
      if (onRefresh) onRefresh();
    } catch (err) {
      console.error('Failed to update status:', err);
      toast.error(err instanceof Error ? err.message : 'Could not update status.');
    } finally {
      setIsUpdating(false);
    }
  };

  return createPortal(
    <ModalDepthContext.Provider value={depth + 1}>
      <AnimatePresence>
        <div
          style={{
            position: 'fixed',
            top: 0,
            left: 0,
            right: 0,
            bottom: 0,
            zIndex: resolvedZIndex,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: '1rem',
          }}
        >
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            data-testid="employee-card-scrim"
            style={{
              position: 'absolute',
              inset: 0,
              background: 'rgba(0,0,0,0.4)',
              backdropFilter: 'blur(4px)',
            }}
            onClick={onClose}
          />
          <motion.div
            ref={cardRef}
            role="dialog"
            aria-modal="true"
            aria-label={displayName}
            tabIndex={-1}
            initial={{ opacity: 0, scale: 0.95, y: 20 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.95, y: 20 }}
            style={{
              position: 'relative',
              background: 'var(--ml-color-surface-card, #fff)',
              borderRadius: '24px',
              width: '100%',
              maxWidth: '500px',
              maxHeight: '90vh',
              overflowY: 'auto',
              boxShadow: '0 24px 48px rgba(0,0,0,0.15)',
              outline: 'none',
            }}
          >
            <EmployeeProfileHeader roleColor={roleColor} onClose={onClose} />

            <div style={{ padding: '0 2.5rem 2.5rem' }}>
              <EmployeeProfileSummary
                roleColor={roleColor}
                member={member}
                isAdminRole={isAdminRole}
                isSelf={isSelf}
                handleEditProfile={handleEditProfile}
              />

              <EmployeeDetailsGrid member={member} />

              {!isRosterEntry && (
                <EmployeeWorkspaceAccessSection
                  member={member as OrgMapMember}
                  canManageWorkspaceAccess={canManageWorkspaceAccess}
                  onRefresh={() => onRefresh?.()}
                />
              )}

              {/*
                Who may decide routed work. Gated by the same flag as workspace
                access on the client; the DB policy is the control.
              */}
              <EmployeeApprovalRoleSection
                member={member}
                canManage={canManageWorkspaceAccess}
                isSelf={isSelf}
                onRefresh={() => onRefresh?.()}
              />

              {isRosterEntry ? (
                <p
                  data-testid="employee-card-not-invited"
                  style={{
                    marginTop: '1.5rem',
                    fontSize: '0.8rem',
                    color: 'var(--ml-color-text-muted, #888)',
                    lineHeight: 1.5,
                  }}
                >
                  Not in the workspace yet. Invite {displayName} from the Staff table to give them
                  access.
                </p>
              ) : (
                <EmployeeStatusControl
                  isOwner={isOwner}
                  isSelf={isSelf}
                  status={status}
                  isUpdating={isUpdating}
                  handleStatusToggle={handleStatusToggle}
                />
              )}
            </div>
          </motion.div>
        </div>
      </AnimatePresence>
    </ModalDepthContext.Provider>,
    document.body,
  );
};

export default EmployeeCardModal;
