import React, { useEffect, useState } from 'react';
import { Check, CheckCircle2 } from 'lucide-react';
import styles from './landingSecurityBento.module.css';

type BenefitEventId = 'pantry' | 'gala' | 'grant';

interface RippleTarget {
  surface: string;
  accent: string;
  accentBg: string;
  title: string;
  metric: string;
  status: string;
}

interface BenefitEventScenario {
  id: BenefitEventId;
  tabLabel: string;
  actorName: string;
  actorAvatar: string;
  recordedLine: string;
  recordedTime: string;
  targets: readonly RippleTarget[];
}

const BENEFIT_SCENARIOS: readonly BenefitEventScenario[] = [
  {
    id: 'pantry',
    tabLabel: 'Saturday Pantry · 142',
    actorName: 'Devon Brooks',
    actorAvatar: '/images/demo-avatars/devon.jpg?v=2',
    recordedLine: 'Saturday Pantry closed · 142 households served',
    recordedTime: '9:40 AM',
    targets: [
      {
        surface: 'Grants',
        accent: '#6d28d9',
        accentBg: '#f4f0ff',
        title: 'CA Youth Grant Narrative',
        metric: '95% of Q4 goal',
        status: 'Cited live',
      },
      {
        surface: 'Board Room',
        accent: '#0f766e',
        accentBg: '#edf8f7',
        title: 'Q4 Board Packet',
        metric: '88.8% program ratio',
        status: 'Auto-updated',
      },
      {
        surface: 'Funder Portal',
        accent: '#b45309',
        accentBg: '#fef6e7',
        title: 'Milestone Verification',
        metric: '142 verified units',
        status: '0 spreadsheets',
      },
      {
        surface: 'Community',
        accent: '#15803d',
        accentBg: '#eef8f1',
        title: 'Neighbor Wallet Passes',
        metric: '142 passes refreshed',
        status: 'Zero PII',
      },
    ],
  },
  {
    id: 'gala',
    tabLabel: 'Autumn Supper · $42.8K',
    actorName: 'Elena Ortiz',
    actorAvatar: '/images/demo-avatars/elena.jpg?v=2',
    recordedLine: 'Autumn Supper gifts settled · $42,800 across 85 donors',
    recordedTime: '9:12 AM',
    targets: [
      {
        surface: 'Finances',
        accent: '#15803d',
        accentBg: '#eef8f1',
        title: 'QuickBooks Class 01',
        metric: '$42,800 reconciled',
        status: 'Tied to bank',
      },
      {
        surface: 'Donors',
        accent: '#be185d',
        accentBg: '#fdf0f6',
        title: 'IRS 501(c)(3) Receipts',
        metric: '85 receipts issued',
        status: 'Apple Wallet',
      },
      {
        surface: 'Board Room',
        accent: '#0f766e',
        accentBg: '#edf8f7',
        title: 'Cash Runway Forecast',
        metric: '+1.4 mo runway',
        status: 'Live ledger',
      },
      {
        surface: 'Corporate CSR',
        accent: '#6d28d9',
        accentBg: '#f4f0ff',
        title: 'Employer Match Queue',
        metric: '14 matches staged',
        status: 'Ready to claim',
      },
    ],
  },
  {
    id: 'grant',
    tabLabel: 'CalRecycle · $125K',
    actorName: 'Marcus Chen',
    actorAvatar: '/images/demo-avatars/marcus.jpg?v=2',
    recordedLine: 'CalRecycle Food Recovery award logged · $125,000',
    recordedTime: '8:55 AM',
    targets: [
      {
        surface: 'Finances',
        accent: '#15803d',
        accentBg: '#eef8f1',
        title: 'Restricted Class 02',
        metric: '$125,000 ring-fenced',
        status: '12% cap set',
      },
      {
        surface: 'Programs',
        accent: '#0f766e',
        accentBg: '#edf8f7',
        title: 'Senior Route Capacity',
        metric: '+60 weekly boxes',
        status: 'Staffing live',
      },
      {
        surface: 'Funder Portal',
        accent: '#b45309',
        accentBg: '#fef6e7',
        title: 'Compliance Calendar',
        metric: '4 quarterly checks',
        status: 'Scheduled',
      },
      {
        surface: 'Audit Trail',
        accent: '#6d28d9',
        accentBg: '#f4f0ff',
        title: 'Award Agreement Link',
        metric: 'Receipt #4812',
        status: 'Immutable',
      },
    ],
  },
];

export function BenefitsRippleScene(): JSX.Element {
  const [activeIdx, setActiveIdx] = useState(0);
  const [isHovered, setIsHovered] = useState(false);
  const [userInteracted, setUserInteracted] = useState(false);

  useEffect(() => {
    if (isHovered || userInteracted) return undefined;
    const reduced =
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reduced) return undefined;

    const timer = window.setInterval(() => {
      setActiveIdx((prev) => (prev + 1) % BENEFIT_SCENARIOS.length);
    }, 5200);
    return () => window.clearInterval(timer);
  }, [isHovered, userInteracted]);

  const scenario = BENEFIT_SCENARIOS[activeIdx] ?? BENEFIT_SCENARIOS[0];

  const handleTabClick = (idx: number) => {
    setUserInteracted(true);
    setActiveIdx(idx);
  };

  return (
    <div
      className={styles.visualScene}
      data-testid="pillar-visual-benefits"
      onMouseEnter={() => setIsHovered(true)}
      onMouseLeave={() => setIsHovered(false)}
    >
      <div className={`${styles.sceneCard} ${styles.benefitsCard}`}>
        <div className={styles.sceneCardTop}>
          <span className={styles.sceneEyebrow}>Oak Street · Record Once, Sync Everywhere</span>
          <span className={styles.auditLivePill}>
            <CheckCircle2 size={11} aria-hidden="true" />4 surfaces synced · 0 rework
          </span>
        </div>

        <div className={styles.secTabRow} role="tablist" aria-label="Recorded workspace events">
          {BENEFIT_SCENARIOS.map((item, idx) => {
            const isSelected = idx === activeIdx;
            return (
              <button
                key={item.id}
                type="button"
                role="tab"
                aria-selected={isSelected}
                onClick={() => handleTabClick(idx)}
                className={`${styles.govQueueTab} ${isSelected ? styles.govQueueTabActive : ''}`}
              >
                <span className={styles.govQueueLabel}>{item.tabLabel}</span>
              </button>
            );
          })}
        </div>

        <div className={styles.benefitsSourceBar}>
          <img
            src={scenario.actorAvatar}
            alt={scenario.actorName}
            className={styles.auditAvatar}
            loading="lazy"
          />
          <div className={styles.benefitsSourceText}>
            <strong>{scenario.recordedLine}</strong>
            <span>
              Logged by {scenario.actorName} · {scenario.recordedTime}
            </span>
          </div>
          <span className={styles.benefitsOnceBadge}>Recorded once</span>
        </div>

        <div className={styles.benefitsTargetGrid}>
          {scenario.targets.map((target) => (
            <div
              key={target.surface}
              className={`${styles.benefitsTargetCard} ${styles.benefitsTargetSynced}`}
            >
              <div className={styles.benefitsTargetTop}>
                <span
                  className={styles.auditWsBadge}
                  style={{
                    color: target.accent,
                    backgroundColor: target.accentBg,
                  }}
                >
                  {target.surface}
                </span>
                <span className={styles.benefitsSyncState}>
                  <Check size={10} aria-hidden="true" />
                  {target.status}
                </span>
              </div>
              <div className={styles.benefitsTargetTitle}>{target.title}</div>
              <div className={styles.benefitsTargetMetric}>{target.metric}</div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
