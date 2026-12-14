import React, { useState } from 'react';
import { ArrowRight, Building2, CheckCircle2, Plus } from 'lucide-react';
import type { PrincipalMembership } from '@api/domains/stakeholderPrincipals';
import styles from './createAccountDoors.module.css';

const KIND_LABELS: Readonly<Record<string, string>> = {
  nonprofit: 'Nonprofit',
  board: 'Board member',
  foundation: 'Foundation',
  corporate: 'Company',
  donor: 'Donor & Volunteer',
  beneficiary: 'Beneficiary pass',
};

const TIER_LABELS: Readonly<Record<string, string>> = {
  owner: 'Owner',
  admin: 'Admin',
  approver: 'Approver',
  member: 'Member',
  viewer: 'Viewer',
};

export interface ExistingWorkspacesHubProps {
  signedInEmail?: string | null;
  memberships: PrincipalMembership[];
  selectedRoleLabel?: string | null;
  showingNewWorkspaceForm: boolean;
  onToggleNewWorkspaceForm: () => void;
  onOpenMembership: (membershipId: string) => Promise<void>;
}

const ExistingWorkspacesHub = ({
  signedInEmail,
  memberships,
  selectedRoleLabel,
  showingNewWorkspaceForm,
  onToggleNewWorkspaceForm,
  onOpenMembership,
}: ExistingWorkspacesHubProps) => {
  const [openingId, setOpeningId] = useState<string | null>(null);
  const [openError, setOpenError] = useState<string | null>(null);

  const handleOpen = async (membershipId: string) => {
    setOpeningId(membershipId);
    setOpenError(null);
    try {
      await onOpenMembership(membershipId);
    } catch (err) {
      setOpenError(err instanceof Error ? err.message : 'Could not open that workspace.');
      setOpeningId(null);
    }
  };

  return (
    <section
      className={styles.stepPanel}
      aria-label="Your existing workspaces and roles"
      data-testid="existing-workspaces-hub"
    >
      <div className={styles.stepHeader}>
        <div>
          <h2 className={styles.stepHeadline}>Your workspaces and roles</h2>
          <p className={styles.stepSummary}>
            {signedInEmail
              ? `Signed in as ${signedInEmail}. Pick a workspace to continue, or connect another role below.`
              : 'Pick a workspace to continue, or connect another role below.'}
          </p>
        </div>
      </div>

      {openError ? (
        <p className={styles.errorBanner} role="alert">
          {openError}
        </p>
      ) : null}

      <ul className={styles.membershipList} data-testid="existing-memberships-list">
        {memberships.map((membership) => {
          const kindKey = membership.principal?.principalKind ?? 'nonprofit';
          const kindLabel = KIND_LABELS[kindKey] ?? kindKey;
          const tierLabel = TIER_LABELS[membership.roleTier] ?? membership.roleTier;
          const workspaceName =
            membership.principal?.displayName?.trim() || `${kindLabel} workspace`;
          const isOpening = openingId === membership.id;

          return (
            <li
              key={membership.id}
              className={styles.membershipCard}
              data-testid={`existing-membership-${membership.id}`}
            >
              <div className={styles.membershipMeta}>
                <span className={styles.tileIconBox} aria-hidden="true">
                  <Building2 size={16} strokeWidth={2} />
                </span>
                <div className={styles.membershipText}>
                  <span className={styles.membershipName}>{workspaceName}</span>
                  <span className={styles.membershipRoleLine}>
                    <span className={styles.rolePill}>
                      {kindLabel} · {tierLabel}
                    </span>
                    {membership.isDefault ? (
                      <span className={styles.defaultPill}>
                        <CheckCircle2 size={11} aria-hidden="true" />
                        Default
                      </span>
                    ) : null}
                  </span>
                </div>
              </div>
              <button
                type="button"
                className={styles.primaryBtn}
                disabled={openingId !== null}
                data-testid={`open-membership-${membership.id}`}
                onClick={() => void handleOpen(membership.id)}
              >
                {isOpening ? 'Opening...' : 'Open workspace'}
                <ArrowRight size={15} aria-hidden="true" />
              </button>
            </li>
          );
        })}
      </ul>

      <div className={styles.actionRow}>
        <button
          type="button"
          className={styles.secondaryBtn}
          data-testid="toggle-add-workspace-btn"
          onClick={onToggleNewWorkspaceForm}
        >
          <Plus size={14} aria-hidden="true" />
          {showingNewWorkspaceForm
            ? 'Hide new workspace setup'
            : selectedRoleLabel
              ? `Connect a new ${selectedRoleLabel} workspace`
              : 'Connect another workspace or role'}
        </button>
      </div>
    </section>
  );
};

export default ExistingWorkspacesHub;
