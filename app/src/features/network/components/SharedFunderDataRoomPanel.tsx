import React from 'react';
import { AlertCircle, CheckCircle2, FolderLock, ShieldCheck, XCircle } from 'lucide-react';
import Checkbox from '@components/ui/Checkbox';
import styles from './networkWave1.module.css';

export type DataRoomTierKey = 'tier_1_public' | 'tier_2_standard' | 'tier_3_grant_addon';

export type DataRoomRequestStatus = 'pending' | 'approved' | 'revoked';

export interface DataRoomAccessSettings {
  publicProfileEnabled: boolean;
  standardDataRoomEnabled: boolean;
  autoApproveVerifiedFunders: boolean;
}

export interface DataRoomRequesterItem {
  id: string;
  requesterName: string;
  requesterKind: 'foundation' | 'corporation' | 'nonprofit';
  verified: boolean;
  requestedTier: DataRoomTierKey;
  status: DataRoomRequestStatus;
  requestedAtLabel?: string | null;
  grantName?: string | null;
}

export interface SharedFunderDataRoomPanelProps {
  organizationName: string;
  settings: DataRoomAccessSettings;
  requests: readonly DataRoomRequesterItem[];
  isUpdatingSettings?: boolean;
  busyRequestId?: string | null;
  errorMessage?: string | null;
  onUpdateSettings: (next: DataRoomAccessSettings) => void;
  onApproveRequest: (requestId: string) => void;
  onRevokeRequest: (requestId: string) => void;
}

const TIER_DESCRIPTIONS: ReadonlyArray<{
  key: DataRoomTierKey;
  badge: string;
  title: string;
  summary: string;
}> = [
  {
    key: 'tier_1_public',
    badge: 'Tier 1',
    title: 'Public Profile',
    summary: 'Mission, service area, EIN, leadership overview, and public program highlights.',
  },
  {
    key: 'tier_2_standard',
    badge: 'Tier 2',
    title: 'Standard Funder Data Room',
    summary:
      'Reusable audit, Form 990 summary, board roster, program outcomes, and compliance status.',
  },
  {
    key: 'tier_3_grant_addon',
    badge: 'Tier 3',
    title: 'Grant Add-ons',
    summary:
      'Grant-specific budgets, milestone updates, and deliverable packets scoped to an active award.',
  },
];

const TIER_LABEL_MAP: Readonly<Record<DataRoomTierKey, string>> = {
  tier_1_public: 'Public Profile',
  tier_2_standard: 'Standard Funder Data Room',
  tier_3_grant_addon: 'Grant Add-ons',
};

const STATUS_BADGE_MAP: Readonly<
  Record<DataRoomRequestStatus, { label: string; className: string }>
> = {
  pending: { label: 'Pending review', className: styles.badgeDirectory },
  approved: { label: 'Approved', className: styles.badgeVerified },
  revoked: { label: 'Revoked', className: styles.badgeWeb },
};

export const SharedFunderDataRoomPanel: React.FC<SharedFunderDataRoomPanelProps> = ({
  organizationName,
  settings,
  requests,
  isUpdatingSettings = false,
  busyRequestId = null,
  errorMessage = null,
  onUpdateSettings,
  onApproveRequest,
  onRevokeRequest,
}) => {
  const toggleField = (field: keyof DataRoomAccessSettings, checked: boolean): void => {
    onUpdateSettings({
      ...settings,
      [field]: checked,
    });
  };

  return (
    <section className={styles.panel} aria-label="Shared Funder Data Room manager">
      <div className={styles.header}>
        <div className={styles.headingGroup}>
          <div className={styles.titleRow}>
            <FolderLock size={18} aria-hidden="true" />
            <h2 className={styles.title}>Shared Funder Data Room</h2>
          </div>
          <p className={styles.subtitle}>
            Maintain one reusable 3-tier funding packet for {organizationName} and control exactly
            which funders can view it.
          </p>
        </div>
      </div>

      <div className={styles.noticeBox} role="note" aria-label="Confidentiality protection">
        <ShieldCheck size={18} aria-hidden="true" />
        <span>
          <strong>Confidentiality guarantee:</strong> Survivor records and individual donor PII are
          never shared in any data room tier.
        </span>
      </div>

      {errorMessage ? (
        <div className={styles.errorBox} role="alert">
          <div className={styles.titleRow}>
            <AlertCircle size={16} aria-hidden="true" />
            <span>{errorMessage}</span>
          </div>
        </div>
      ) : null}

      <div className={styles.tierGrid} aria-label="Data room tiers">
        {TIER_DESCRIPTIONS.map((tier) => (
          <article key={tier.key} className={styles.tierCard}>
            <div className={styles.titleRow}>
              <span className={styles.badge}>{tier.badge}</span>
              <span className={styles.cardTitle}>{tier.title}</span>
            </div>
            <p className={styles.metaText}>{tier.summary}</p>
          </article>
        ))}
      </div>

      <div className={styles.toggleStack} role="group" aria-label="Data room visibility controls">
        <h3 className={styles.sectionHeading}>Access Controls</h3>

        <label className={styles.toggleRow}>
          <span className={styles.cardMain}>
            <span className={styles.cardTitle}>Public profile</span>
            <span className={styles.metaText}>
              Allow verified directory visitors to see Tier 1 mission and program basics.
            </span>
          </span>
          <Checkbox
            checked={settings.publicProfileEnabled}
            disabled={isUpdatingSettings}
            onChange={(event) => toggleField('publicProfileEnabled', event.target.checked)}
          />
        </label>

        <label className={styles.toggleRow}>
          <span className={styles.cardMain}>
            <span className={styles.cardTitle}>Standard Funder Data Room</span>
            <span className={styles.metaText}>
              Allow approved funders to inspect Tier 2 governance, financials, and outcomes.
            </span>
          </span>
          <Checkbox
            checked={settings.standardDataRoomEnabled}
            disabled={isUpdatingSettings}
            onChange={(event) => toggleField('standardDataRoomEnabled', event.target.checked)}
          />
        </label>

        <label className={styles.toggleRow}>
          <span className={styles.cardMain}>
            <span className={styles.cardTitle}>Auto-approve verified funders</span>
            <span className={styles.metaText}>
              Automatically grant Tier 2 access to Mind Light verified foundations and corporate
              grantmakers.
            </span>
          </span>
          <Checkbox
            checked={settings.autoApproveVerifiedFunders}
            disabled={isUpdatingSettings}
            onChange={(event) => toggleField('autoApproveVerifiedFunders', event.target.checked)}
          />
        </label>
      </div>

      <div className={styles.toggleStack}>
        <h3 className={styles.sectionHeading}>Incoming Access Requests</h3>
        {requests.length === 0 ? (
          <div className={styles.stateBox} role="status">
            <strong>No funder requests yet.</strong>
            <span>
              When a foundation or corporate partner requests your Standard Funder Data Room, you
              can approve or revoke access here.
            </span>
          </div>
        ) : (
          <ul className={styles.list}>
            {requests.map((request) => {
              const statusMeta = STATUS_BADGE_MAP[request.status];
              const isBusy = busyRequestId === request.id;
              return (
                <li key={request.id} className={styles.card}>
                  <div className={styles.cardMain}>
                    <div className={styles.titleRow}>
                      <span className={styles.cardTitle}>{request.requesterName}</span>
                      <span className={statusMeta.className}>{statusMeta.label}</span>
                      {request.verified ? (
                        <span className={styles.badgeVerified}>Verified</span>
                      ) : (
                        <span className={styles.badge}>Unverified</span>
                      )}
                    </div>
                    <p className={styles.metaText}>
                      {[
                        TIER_LABEL_MAP[request.requestedTier],
                        request.grantName ? `Grant: ${request.grantName}` : null,
                        request.requestedAtLabel ?? null,
                      ]
                        .filter(Boolean)
                        .join(' | ')}
                    </p>
                  </div>

                  <div className={styles.cardActions}>
                    {request.status !== 'approved' ? (
                      <button
                        type="button"
                        className={styles.primaryBtn}
                        disabled={isBusy}
                        onClick={() => onApproveRequest(request.id)}
                      >
                        <CheckCircle2 size={14} aria-hidden="true" />
                        <span>Approve</span>
                      </button>
                    ) : null}
                    {request.status !== 'revoked' ? (
                      <button
                        type="button"
                        className={styles.dangerBtn}
                        disabled={isBusy}
                        onClick={() => onRevokeRequest(request.id)}
                      >
                        <XCircle size={14} aria-hidden="true" />
                        <span>Revoke</span>
                      </button>
                    ) : null}
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </section>
  );
};
