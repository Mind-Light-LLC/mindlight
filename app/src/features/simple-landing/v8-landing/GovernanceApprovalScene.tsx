import React, { useEffect, useState } from 'react';
import { CheckCircle2, RotateCcw, ShieldCheck } from 'lucide-react';
import {
  GOVERNANCE_QUEUE_ITEMS,
  type ApprovalStatus,
  type QueueId,
} from './governanceApprovalData';
import styles from './landingSecurityBento.module.css';

const INITIAL_STATUSES: Record<QueueId, ApprovalStatus> = {
  grant: 'pending',
  wire: 'pending',
  appeal: 'pending',
  board: 'pending',
};

export function GovernanceApprovalScene(): JSX.Element {
  const [activeIdx, setActiveIdx] = useState(0);
  const [statuses, setStatuses] = useState<Record<QueueId, ApprovalStatus>>(INITIAL_STATUSES);
  const [isHovered, setIsHovered] = useState(false);
  const [userInteracted, setUserInteracted] = useState(false);

  useEffect(() => {
    if (isHovered || userInteracted) return undefined;
    const reduced =
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reduced) return undefined;

    const currentItem = GOVERNANCE_QUEUE_ITEMS[activeIdx];
    const t1 = window.setTimeout(() => {
      setStatuses((prev) => ({ ...prev, [currentItem.id]: 'approving' }));
    }, 2200);
    const t2 = window.setTimeout(() => {
      setStatuses((prev) => ({ ...prev, [currentItem.id]: 'approved' }));
    }, 2800);
    const t3 = window.setTimeout(() => {
      const nextIdx = (activeIdx + 1) % GOVERNANCE_QUEUE_ITEMS.length;
      const nextItem = GOVERNANCE_QUEUE_ITEMS[nextIdx];
      setStatuses((prev) => ({ ...prev, [nextItem.id]: 'pending' }));
      setActiveIdx(nextIdx);
    }, 5200);

    return () => {
      window.clearTimeout(t1);
      window.clearTimeout(t2);
      window.clearTimeout(t3);
    };
  }, [activeIdx, isHovered, userInteracted]);

  const activeItem = GOVERNANCE_QUEUE_ITEMS[activeIdx] ?? GOVERNANCE_QUEUE_ITEMS[0];
  const activeStatus = statuses[activeItem.id];
  const approvedCount = GOVERNANCE_QUEUE_ITEMS.filter(
    (item) => statuses[item.id] === 'approved',
  ).length;
  const pendingCount = GOVERNANCE_QUEUE_ITEMS.filter(
    (item) => statuses[item.id] === 'pending' || statuses[item.id] === 'approving',
  ).length;

  const handleSelectTab = (idx: number) => {
    setUserInteracted(true);
    setActiveIdx(idx);
  };

  const handleApprove = () => {
    setUserInteracted(true);
    const id = activeItem.id;
    setStatuses((prev) => ({ ...prev, [id]: 'approving' }));
    window.setTimeout(() => {
      setStatuses((prev) => ({ ...prev, [id]: 'approved' }));
    }, 420);
  };

  const handleHold = () => {
    setUserInteracted(true);
    setStatuses((prev) => ({ ...prev, [activeItem.id]: 'held' }));
  };

  const handleResetItem = () => {
    setUserInteracted(true);
    setStatuses((prev) => ({ ...prev, [activeItem.id]: 'pending' }));
  };

  const approverSubline =
    activeStatus === 'approved'
      ? activeItem.approvedTime
      : activeStatus === 'approving'
        ? 'Recording Executive Director sign-off...'
        : activeStatus === 'held'
          ? activeItem.heldSubline
          : 'Executive Director · Required approver';

  return (
    <div
      className={styles.visualScene}
      data-testid="pillar-visual-governance"
      onMouseEnter={() => setIsHovered(true)}
      onMouseLeave={() => setIsHovered(false)}
    >
      <div className={`${styles.sceneCard} ${styles.govQueueCard}`}>
        <div className={styles.sceneCardTop}>
          <span className={styles.sceneEyebrow}>Oak Street Community Center · Approval Queue</span>
          <span className={pendingCount === 0 ? styles.scenePillGreen : styles.scenePillGold}>
            {pendingCount === 0
              ? `All ${GOVERNANCE_QUEUE_ITEMS.length} signed · 0 pending`
              : `${approvedCount} signed · ${pendingCount} awaiting`}
          </span>
        </div>

        <div className={styles.govTabRow} role="tablist" aria-label="Queued approvals">
          {GOVERNANCE_QUEUE_ITEMS.map((item, idx) => {
            const isSelected = idx === activeIdx;
            const st = statuses[item.id];
            const chipLabel = st === 'approved' ? 'Approved' : st === 'held' ? 'Held' : 'Paused';

            return (
              <button
                key={item.id}
                type="button"
                role="tab"
                aria-selected={isSelected}
                onClick={() => handleSelectTab(idx)}
                className={`${styles.govQueueTab} ${isSelected ? styles.govQueueTabActive : ''}`}
              >
                <span
                  className={styles.govQueueDot}
                  style={{ backgroundColor: item.accent }}
                  aria-hidden="true"
                />
                <span className={styles.govQueueLabel}>{item.tabLabel}</span>
                <span
                  className={
                    st === 'approved'
                      ? styles.govChipGreen
                      : st === 'held'
                        ? styles.govChipMuted
                        : styles.govChipGold
                  }
                >
                  {chipLabel}
                </span>
              </button>
            );
          })}
        </div>

        <div className={styles.govTitleBlock}>
          <div className={styles.govTitleRow}>
            <div className={styles.govHeading}>{activeItem.heading}</div>
            <div className={styles.govAmount}>{activeItem.amount}</div>
          </div>
          <div className={styles.govPolicyRow}>
            <span
              className={styles.govPolicyPill}
              style={{
                color: activeItem.accent,
                backgroundColor: activeItem.accentBg,
                borderColor: activeItem.accentBorder,
              }}
            >
              <ShieldCheck size={11} aria-hidden="true" />
              {activeItem.policyGate}
            </span>
          </div>
        </div>

        <div className={styles.govCustodyRow}>
          <img
            src={activeItem.reviewerAvatar}
            alt=""
            className={styles.govMiniAvatar}
            loading="lazy"
          />
          <span>{activeItem.reviewerLine}</span>
        </div>

        <div className={styles.govDiffBox}>
          <div className={styles.govDiffRow}>
            <span className={styles.govDiffTagBefore}>BEFORE</span>
            <span className={styles.govDiffText}>{activeItem.beforeText}</span>
          </div>
          <div className={styles.govDiffRow}>
            <span
              className={styles.govDiffTagAfter}
              style={{ color: activeItem.accent, backgroundColor: activeItem.accentBg }}
            >
              AFTER
            </span>
            <span className={styles.govDiffTextStrong}>{activeItem.afterText}</span>
          </div>
        </div>

        <div className={styles.sceneDivider} />

        <div className={styles.approvalFooter}>
          <div className={styles.approverBadge}>
            <img
              src="/images/demo-avatars/christina.jpg?v=2"
              alt="Christina Alvarez"
              className={styles.approverAvatar}
              style={{ objectFit: 'cover' }}
            />
            <div>
              <div className={styles.approverName}>Christina Alvarez</div>
              <div className={styles.approverRole}>{approverSubline}</div>
            </div>
          </div>
          <div className={styles.approvalBtns}>
            {activeStatus === 'approved' ? (
              <>
                <span className={styles.btnDone}>
                  <CheckCircle2 size={13} aria-hidden="true" />
                  {activeItem.approvedBadge}
                </span>
                <button
                  type="button"
                  onClick={handleResetItem}
                  className={styles.govResetBtn}
                  aria-label="Reset approval preview"
                >
                  <RotateCcw size={12} aria-hidden="true" />
                </button>
              </>
            ) : activeStatus === 'held' ? (
              <button type="button" onClick={handleResetItem} className={styles.btnGhost}>
                Review again
              </button>
            ) : (
              <>
                <button type="button" onClick={handleHold} className={styles.btnGhost}>
                  Hold
                </button>
                <button
                  type="button"
                  onClick={handleApprove}
                  className={`${styles.btnApprove} ${
                    activeStatus === 'approving' ? styles.btnApprovePressed : ''
                  }`}
                >
                  <CheckCircle2 size={13} aria-hidden="true" />
                  {activeStatus === 'approving' ? 'Signing...' : activeItem.primaryCta}
                </button>
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
