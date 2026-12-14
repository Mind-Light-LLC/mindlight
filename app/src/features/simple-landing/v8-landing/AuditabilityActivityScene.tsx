import React, { useEffect, useMemo, useState } from 'react';
import { CheckCircle2, FileText } from 'lucide-react';
import styles from './landingSecurityBento.module.css';

type AuditWorkspace = 'All' | 'Finances' | 'Grants' | 'Donors' | 'Programs';

interface AuditActivityRecord {
  id: string;
  receiptId: string;
  time: string;
  exactTime: string;
  actor: string;
  role: string;
  avatar: string;
  workspace: Exclude<AuditWorkspace, 'All'>;
  action: string;
  sourceCitation: string;
  hash: string;
}

const WORKSPACE_COLORS: Record<
  Exclude<AuditWorkspace, 'All'>,
  { color: string; bg: string; border: string }
> = {
  Finances: { color: '#15803d', bg: '#eef8f1', border: 'rgba(21, 128, 61, 0.24)' },
  Grants: { color: '#6d28d9', bg: '#f4f0ff', border: 'rgba(109, 40, 217, 0.24)' },
  Donors: { color: '#be185d', bg: '#fdf0f6', border: 'rgba(190, 24, 93, 0.24)' },
  Programs: { color: '#0f766e', bg: '#edf8f7', border: 'rgba(15, 118, 110, 0.24)' },
};

const AUDIT_FILTERS: AuditWorkspace[] = ['All', 'Finances', 'Grants', 'Donors', 'Programs'];

const AUDIT_RECORDS: AuditActivityRecord[] = [
  {
    id: '4812',
    receiptId: '#4812',
    time: '9:14 AM',
    exactTime: '9:14:08 AM',
    actor: 'Christina Alvarez',
    role: 'Executive Director',
    avatar: '/images/demo-avatars/christina.jpg?v=2',
    workspace: 'Grants',
    action: 'Approved CA Youth & Family Grant ($125,000)',
    sourceCitation: 'Award_MLF_014_Agreement.pdf · Clause 3 (12% cap) · 19 citations',
    hash: 'sha256:9f4c...e812',
  },
  {
    id: '4811',
    receiptId: '#4811',
    time: '9:08 AM',
    exactTime: '9:08:42 AM',
    actor: 'Marcus Chen',
    role: 'Grants Lead',
    avatar: '/images/demo-avatars/marcus.jpg?v=2',
    workspace: 'Finances',
    action: 'Reconciled QuickBooks Class 02 ($106,600 meals)',
    sourceCitation: 'FY2025_Form_990_Signed.pdf · Part IX · 19 bank-matched invoices',
    hash: 'sha256:4a1b...c911',
  },
  {
    id: '4810',
    receiptId: '#4810',
    time: '8:52 AM',
    exactTime: '8:52:19 AM',
    actor: 'Elena Ortiz',
    role: 'Development Director',
    avatar: '/images/demo-avatars/elena.jpg?v=2',
    workspace: 'Donors',
    action: 'Issued 38 IRS 501(c)(3) year-end gift receipts',
    sourceCitation: 'Zeffy_Dec_Settlement.csv · 38 gifts · 0 duplicate households',
    hash: 'sha256:7d0e...a310',
  },
  {
    id: '4809',
    receiptId: '#4809',
    time: '8:31 AM',
    exactTime: '8:31:05 AM',
    actor: 'Devon Brooks',
    role: 'Program Manager',
    avatar: '/images/demo-avatars/devon.jpg?v=2',
    workspace: 'Programs',
    action: 'Verified Saturday Pantry roster (142 households)',
    sourceCitation: 'Pantry_Roster_Dec10 · 142 rotating QR tokens · Zero PII',
    hash: 'sha256:2c8f...b409',
  },
  {
    id: '4808',
    receiptId: '#4808',
    time: '8:12 AM',
    exactTime: '8:12:51 AM',
    actor: 'Hannah Morales',
    role: 'Operations & Events',
    avatar: '/images/demo-avatars/priya.jpg?v=2',
    workspace: 'Finances',
    action: 'Tagged Holiday Gala venue deposit (Class 01)',
    sourceCitation: 'Plaid_Checking_4419 · Invoice #INV-209 · Budget line 4B',
    hash: 'sha256:6e3a...d808',
  },
];

export function AuditabilityActivityScene(): JSX.Element {
  const [activeFilter, setActiveFilter] = useState<AuditWorkspace>('All');
  const [selectedId, setSelectedId] = useState<string>(AUDIT_RECORDS[0].id);
  const [isHovered, setIsHovered] = useState(false);
  const [userLocked, setUserLocked] = useState(false);

  const visibleRecords = useMemo(
    () =>
      activeFilter === 'All'
        ? AUDIT_RECORDS
        : AUDIT_RECORDS.filter((r) => r.workspace === activeFilter),
    [activeFilter],
  );

  const activeRecord = useMemo(
    () => visibleRecords.find((r) => r.id === selectedId) ?? visibleRecords[0],
    [visibleRecords, selectedId],
  );

  useEffect(() => {
    if (isHovered || userLocked || visibleRecords.length <= 1) return undefined;
    const reduced =
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reduced) return undefined;

    const timer = window.setInterval(() => {
      setSelectedId((prev) => {
        const idx = visibleRecords.findIndex((r) => r.id === prev);
        const nextIdx = idx === -1 ? 0 : (idx + 1) % visibleRecords.length;
        return visibleRecords[nextIdx].id;
      });
    }, 3600);
    return () => window.clearInterval(timer);
  }, [isHovered, userLocked, visibleRecords]);

  const handleFilterClick = (filter: AuditWorkspace) => {
    setActiveFilter(filter);
    setUserLocked(true);
    const firstMatch =
      filter === 'All'
        ? AUDIT_RECORDS[0]
        : (AUDIT_RECORDS.find((r) => r.workspace === filter) ?? AUDIT_RECORDS[0]);
    setSelectedId(firstMatch.id);
  };

  const handleRowClick = (id: string) => {
    setSelectedId(id);
    setUserLocked(true);
  };

  return (
    <div
      className={styles.visualScene}
      data-testid="pillar-visual-auditability"
      onMouseEnter={() => setIsHovered(true)}
      onMouseLeave={() => setIsHovered(false)}
    >
      <div className={`${styles.sceneCard} ${styles.auditLedgerCard}`}>
        <div className={styles.sceneCardTop}>
          <span className={styles.sceneEyebrow}>Oak Street Community Center · Activity Ledger</span>
          <span className={styles.auditLivePill}>
            <span className={styles.pulseGreenDot} aria-hidden="true" />
            Live audit trail · 0 unverified
          </span>
        </div>

        <div
          className={styles.auditFilterStrip}
          role="tablist"
          aria-label="Filter audit activity by workspace"
        >
          {AUDIT_FILTERS.map((filter) => {
            const isActive = activeFilter === filter;
            const palette = filter === 'All' ? null : WORKSPACE_COLORS[filter];
            const activeStyle =
              isActive && palette
                ? {
                    backgroundColor: palette.bg,
                    borderColor: palette.color,
                    color: palette.color,
                  }
                : undefined;

            return (
              <button
                key={filter}
                type="button"
                role="tab"
                aria-selected={isActive}
                onClick={() => handleFilterClick(filter)}
                style={activeStyle}
                className={`${styles.auditFilterBtn} ${
                  isActive && filter === 'All' ? styles.auditFilterBtnAllActive : ''
                }`}
              >
                {filter === 'All' ? `All (${AUDIT_RECORDS.length})` : filter}
              </button>
            );
          })}
        </div>

        <div className={styles.auditFeedList} role="list" aria-label="Verified team activity">
          {visibleRecords.map((rec) => {
            const isSelected = activeRecord?.id === rec.id;
            const ws = WORKSPACE_COLORS[rec.workspace];

            return (
              <div
                key={rec.id}
                role="listitem"
                className={`${styles.auditItemWrap} ${isSelected ? styles.auditItemWrapActive : ''}`}
              >
                <button
                  type="button"
                  onClick={() => handleRowClick(rec.id)}
                  aria-expanded={isSelected}
                  className={styles.auditRowBtn}
                >
                  <img
                    src={rec.avatar}
                    alt={rec.actor}
                    className={styles.auditAvatar}
                    loading="lazy"
                  />
                  <div className={styles.auditRowMain}>
                    <div className={styles.auditActorLine}>
                      <span className={styles.auditActorName}>{rec.actor}</span>
                      <span className={styles.auditActorRole}>{rec.role}</span>
                    </div>
                    <div className={styles.auditActionText}>{rec.action}</div>
                  </div>
                  <div className={styles.auditRowMeta}>
                    <span
                      className={styles.auditWsBadge}
                      style={{
                        color: ws.color,
                        backgroundColor: ws.bg,
                        borderColor: ws.border,
                      }}
                    >
                      {rec.workspace}
                    </span>
                    <span className={styles.auditTime}>{rec.time}</span>
                    <span className={styles.auditReceipt}>{rec.receiptId}</span>
                  </div>
                </button>

                {isSelected ? (
                  <div
                    className={styles.auditDrawer}
                    style={{ borderLeftColor: ws.color }}
                    data-testid={`audit-drawer-${rec.id}`}
                  >
                    <div className={styles.auditDrawerLine}>
                      <FileText size={11} aria-hidden="true" className={styles.auditDrawerIcon} />
                      <span>{rec.sourceCitation}</span>
                    </div>
                    <div className={styles.auditDrawerReceipt}>
                      <CheckCircle2
                        size={11}
                        aria-hidden="true"
                        className={styles.auditVerifiedIcon}
                      />
                      <span>
                        Verified in audit log · <code className={styles.auditHash}>{rec.hash}</code>{' '}
                        · Signed {rec.exactTime}
                      </span>
                    </div>
                  </div>
                ) : null}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
