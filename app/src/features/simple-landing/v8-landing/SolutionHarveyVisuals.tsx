import React from 'react';
import { CheckCircle2, Globe, Heart, Lock, ShieldCheck, Sparkles, Wallet } from 'lucide-react';
import type { SolutionWorkflowTab } from './solutionShowcaseData';
import vStyles from './solutionHarveyVisuals.module.css';
import styles from './solutionLandingPage.module.css';

function MiniQrSvg(): JSX.Element {
  return (
    <svg viewBox="0 0 36 36" width="52" height="52" aria-hidden="true">
      <rect x="2" y="2" width="10" height="10" rx="2" fill="#161411" />
      <rect x="4.5" y="4.5" width="5" height="5" rx="1" fill="#ffffff" />
      <rect x="6" y="6" width="2" height="2" fill="#161411" />
      <rect x="24" y="2" width="10" height="10" rx="2" fill="#161411" />
      <rect x="26.5" y="4.5" width="5" height="5" rx="1" fill="#ffffff" />
      <rect x="28" y="6" width="2" height="2" fill="#161411" />
      <rect x="2" y="24" width="10" height="10" rx="2" fill="#161411" />
      <rect x="4.5" y="26.5" width="5" height="5" rx="1" fill="#ffffff" />
      <rect x="6" y="28" width="2" height="2" fill="#161411" />
      <rect x="15" y="4" width="3" height="3" fill="#161411" />
      <rect x="19" y="8" width="3" height="3" fill="#161411" />
      <rect x="15" y="14" width="6" height="6" rx="1" fill="#c59b27" />
      <rect x="4" y="15" width="4" height="3" fill="#161411" />
      <rect x="10" y="18" width="3" height="3" fill="#161411" />
      <rect x="24" y="16" width="4" height="4" fill="#161411" />
      <rect x="30" y="15" width="4" height="3" fill="#161411" />
      <rect x="16" y="24" width="4" height="4" fill="#161411" />
      <rect x="23" y="23" width="5" height="4" fill="#161411" />
      <rect x="29" y="28" width="5" height="5" fill="#161411" />
      <rect x="16" y="30" width="6" height="3" fill="#161411" />
    </svg>
  );
}

function PhilFooter({ tab }: { tab: SolutionWorkflowTab }): JSX.Element {
  return (
    <div className={vStyles.philFooterBar}>
      <span className={styles.harveyPhilMark} aria-hidden="true">
        <img
          src="/images/mind-light-mark-white-clean.svg"
          alt=""
          className={styles.harveyPhilMarkImg}
        />
      </span>
      <span className={vStyles.philFooterText}>{tab.philAssessment}</span>
      <span className={styles.harveyActionPill}>
        <Sparkles size={11} aria-hidden="true" />
        {tab.actionLabel}
      </span>
    </div>
  );
}

function CommunityHarveyVisual({ tab }: { tab: SolutionWorkflowTab }): JSX.Element | null {
  if (tab.id === 'every-giving') {
    return (
      <div className={vStyles.surfaceBox}>
        <div className={vStyles.heroFigureRow}>
          <div>
            <div className={vStyles.heroFigure}>$150.00</div>
            <div className={vStyles.heroFigureSub}>
              Oak Street Community Center · EIN 94-3819204
            </div>
          </div>
          <span className={styles.harveyStatusPill}>
            <Heart size={11} aria-hidden="true" />
            Apple Pay · 0% fee
          </span>
        </div>
        <div className={vStyles.checkRow}>
          <span className={vStyles.checkLeft}>
            <CheckCircle2 size={14} color="#15803d" aria-hidden="true" />
            Instant 501(c)(3) Receipt #RC-9021
          </span>
          <span className={vStyles.checkVal}>Saved to iMessage</span>
        </div>
        <div className={vStyles.checkRow}>
          <span className={vStyles.checkLeft}>
            <Sparkles size={14} color="#c59b27" aria-hidden="true" />
            Employer 1:1 Corporate Match Detected
          </span>
          <span className={vStyles.checkVal}>+$150 available</span>
        </div>
      </div>
    );
  }
  if (tab.id === 'wallet-passes' || tab.id === 'private-benefits') {
    const isPrivate = tab.id === 'private-benefits';
    return (
      <div className={`${vStyles.walletPass} ${isPrivate ? vStyles.walletPassPrivate : ''}`}>
        <div className={vStyles.walletTop}>
          <span className={vStyles.walletOrg}>
            {isPrivate ? (
              <Lock size={14} color="#6d28d9" aria-hidden="true" />
            ) : (
              <Wallet size={14} color="#e2bf5c" aria-hidden="true" />
            )}
            {isPrivate ? 'Oak Street Neighbor Pass' : 'Oak Street Community Center'}
          </span>
          {isPrivate ? (
            <span className={styles.harveyStatusPill}>
              <Globe size={11} aria-hidden="true" />
              EN · ES Private
            </span>
          ) : (
            <span className={vStyles.walletType}>Apple Wallet · Volunteer</span>
          )}
        </div>
        <div className={vStyles.walletMain}>
          <div>
            <div className={vStyles.walletName}>
              {isPrivate ? 'Saturday Family Pantry' : 'Maya Lin'}
            </div>
            <div className={vStyles.walletMeta}>
              {isPrivate
                ? '10:00 AM - 12:30 PM · Oak Street Hall'
                : 'Saturday Pantry · Senior Route Boxes'}
            </div>
          </div>
          <div className={vStyles.walletQr}>
            <MiniQrSvg />
          </div>
        </div>
        <div className={`${vStyles.walletGrid} ${isPrivate ? vStyles.walletGridPrivate : ''}`}>
          <div>
            <div className={vStyles.walletFieldLabel}>{isPrivate ? 'Privacy' : 'Next Shift'}</div>
            <div className={vStyles.walletFieldVal}>
              {isPrivate ? 'Caseworker only' : 'Sat 10:00 AM'}
            </div>
          </div>
          <div>
            <div className={vStyles.walletFieldLabel}>
              {isPrivate ? 'Paperwork' : 'Verified Hours'}
            </div>
            <div className={vStyles.walletFieldVal}>{isPrivate ? 'None at door' : '38 hrs'}</div>
          </div>
          <div>
            <div className={vStyles.walletFieldLabel}>{isPrivate ? 'Status' : 'Check-In'}</div>
            <div className={vStyles.walletFieldVal}>
              {isPrivate ? 'Active Pass' : 'Rotating QR'}
            </div>
          </div>
        </div>
      </div>
    );
  }
  if (tab.id === 'shift-texting') {
    return (
      <div className={vStyles.surfaceBox}>
        <div className={vStyles.imsgStack}>
          <div className={vStyles.bubbleOut}>
            I can help pack senior route boxes Saturday morning!
          </div>
          <div className={vStyles.bubbleIn}>
            <strong>Phil · Oak Street</strong>
            <br />
            Confirmed for Sat 10:00 AM at Oak St. Hall. Your Apple Wallet pass updated and we set
            aside 2 extra vests.
          </div>
        </div>
        <div className={vStyles.checkRow}>
          <span className={vStyles.checkLeft}>
            <CheckCircle2 size={14} color="#2563eb" aria-hidden="true" />
            Synced to Saturday Pantry Roster
          </span>
          <span className={vStyles.checkVal}>Reminder set · 8 AM</span>
        </div>
      </div>
    );
  }
  if (tab.id === 'year-end-receipts') {
    return (
      <div className={vStyles.surfaceBox}>
        <div className={vStyles.heroFigureRow}>
          <div>
            <div className={vStyles.heroFigure}>$1,250</div>
            <div className={vStyles.heroFigureSub}>
              2026 Tax-Deductible Gifts · 38 Volunteer Hrs
            </div>
          </div>
          <span className={styles.harveyStatusPill}>IRS 501(c)(3) Ready</span>
        </div>
        <div className={vStyles.checkRow}>
          <span className={vStyles.checkLeft}>Oak Street Community Center · EIN 94-3819204</span>
          <span className={vStyles.checkVal}>$750</span>
        </div>
        <div className={vStyles.checkRow}>
          <span className={vStyles.checkLeft}>East Bay Youth Reading Lab · EIN 82-4109211</span>
          <span className={vStyles.checkVal}>$500</span>
        </div>
      </div>
    );
  }
  return null;
}

function FunderHarveyVisual({ tab }: { tab: SolutionWorkflowTab }): JSX.Element | null {
  if (tab.id === 'rfp-review') {
    return (
      <div className={vStyles.surfaceBox}>
        <div className={vStyles.ringRow}>
          <div className={vStyles.ringBadge}>
            <svg
              viewBox="0 0 68 68"
              width="68"
              height="68"
              style={{ position: 'absolute', inset: 0 }}
            >
              <circle cx="34" cy="34" r="28" fill="none" stroke="#e7dfd0" strokeWidth="6" />
              <circle
                cx="34"
                cy="34"
                r="28"
                fill="none"
                stroke="#6d28d9"
                strokeWidth="6"
                strokeDasharray="169 176"
                strokeLinecap="round"
                transform="rotate(-90 34 34)"
              />
            </svg>
            <span className={vStyles.ringLabel}>96%</span>
          </div>
          <div>
            <div className={vStyles.walletName}>Oak Street Community Center</div>
            <div className={vStyles.heroFigureSub}>Alameda Food Security · 88.8% Program Ratio</div>
          </div>
        </div>
        <div className={vStyles.checkRow}>
          <span className={vStyles.checkLeft}>
            <CheckCircle2 size={14} color="#15803d" aria-hidden="true" />
            Charter Alignment & FY25 Form 990 Verified
          </span>
          <span className={vStyles.checkVal}>4 / 4 met</span>
        </div>
        <div className={vStyles.checkRow}>
          <span className={vStyles.checkLeft}>
            <Sparkles size={14} color="#6d28d9" aria-hidden="true" />
            Clarifying Question: Cold-Storage Capital Split
          </span>
          <span className={vStyles.checkVal}>Flagged</span>
        </div>
      </div>
    );
  }
  if (tab.id === 'standing-checks') {
    return (
      <div className={vStyles.surfaceBox}>
        <div className={vStyles.heroFigureRow}>
          <div>
            <div className={vStyles.heroFigure}>14 / 14</div>
            <div className={vStyles.heroFigureSub}>Active Portfolio Grantees in Good Standing</div>
          </div>
          <span className={styles.harveyStatusPill}>
            <ShieldCheck size={11} aria-hidden="true" />0 flags
          </span>
        </div>
        <div className={vStyles.checkRow}>
          <span className={vStyles.checkLeft}>IRS Pub 78 · 501(c)(3) Public Charity</span>
          <span className={vStyles.checkVal}>Active today</span>
        </div>
        <div className={vStyles.checkRow}>
          <span className={vStyles.checkLeft}>CA DOJ Registry · RRF-1 & AB 488</span>
          <span className={vStyles.checkVal}>Current</span>
        </div>
        <div className={vStyles.checkRow}>
          <span className={vStyles.checkLeft}>Pre-Wire Disbursement Gate</span>
          <span className={vStyles.checkVal}>Armed</span>
        </div>
      </div>
    );
  }
  if (
    tab.id === 'milestone-proof' ||
    tab.id === 'tranche-payouts' ||
    tab.id === 'corporate-matching'
  ) {
    const meters =
      tab.id === 'milestone-proof'
        ? [
            {
              label: 'Weekly Pantry Households',
              value: '142 / 150 wk (95%)',
              pct: 95,
              color: '#2563eb',
            },
            {
              label: 'Direct Meals Spend',
              value: '$106.6K / $125K (85%)',
              pct: 85,
              color: '#15803d',
            },
          ]
        : tab.id === 'tranche-payouts'
          ? [
              {
                label: 'Standing & Q3 Milestone Gate',
                value: 'Verified · Receipt #4812',
                pct: 100,
                color: '#15803d',
              },
              {
                label: 'Dual Sign-Off ($70,000 Tranche)',
                value: '1 of 2 approvals',
                pct: 50,
                color: '#b45309',
              },
            ]
          : [
              {
                label: '1:1 Employee Match Pool YTD',
                value: '$65,500 across 18 orgs',
                pct: 82,
                color: '#be185d',
              },
              {
                label: 'Saturday VTO Pantry Shifts',
                value: '15 / 15 spots confirmed',
                pct: 100,
                color: '#15803d',
              },
            ];
    return (
      <div className={vStyles.surfaceBox}>
        <div className={vStyles.heroFigureRow}>
          <div className={vStyles.heroFigure}>
            {tab.id === 'milestone-proof'
              ? '95% met'
              : tab.id === 'tranche-payouts'
                ? '$70,000'
                : '$65,500'}
          </div>
          <span className={styles.harveyStatusPill}>{tab.statusLabel}</span>
        </div>
        <div className={vStyles.meterGroup}>
          {meters.map((m) => (
            <div key={m.label}>
              <div className={vStyles.meterLabelRow}>
                <span>{m.label}</span>
                <span>{m.value}</span>
              </div>
              <div className={vStyles.meterTrack}>
                <div
                  className={vStyles.meterFill}
                  style={{ width: `${m.pct}%`, background: m.color }}
                />
              </div>
            </div>
          ))}
        </div>
      </div>
    );
  }
  return null;
}

export function SolutionHarveyVisualBody({ tab }: { tab: SolutionWorkflowTab }): JSX.Element {
  const customVisual = CommunityHarveyVisual({ tab }) ?? FunderHarveyVisual({ tab });
  if (customVisual) {
    return (
      <div className={vStyles.visualBody}>
        {customVisual}
        <PhilFooter tab={tab} />
      </div>
    );
  }
  return (
    <div className={styles.harveyDocSplit}>
      <div className={styles.harveyDocPane}>
        <div className={styles.harveyDocEyebrow}>{tab.docExcerptTitle}</div>
        <p className={styles.harveyDocBody}>{tab.docExcerptBody}</p>
        <div className={styles.harveySourcesRow}>
          {tab.sources.map((src) => (
            <span key={src} className={styles.harveySourceChip}>
              {src}
            </span>
          ))}
        </div>
      </div>

      <div className={styles.harveyPhilPane}>
        <div className={styles.harveyPhilHead}>
          <span className={styles.harveyPhilMark} aria-hidden="true">
            <img
              src="/images/mind-light-mark-white-clean.svg"
              alt=""
              className={styles.harveyPhilMarkImg}
            />
          </span>
          <strong>{tab.philHeading}</strong>
        </div>
        <p className={styles.harveyPhilText}>{tab.philAssessment}</p>
        <div className={styles.harveyPhilFoot}>
          <span className={styles.harveyStatusPill}>
            <CheckCircle2 size={11} aria-hidden="true" />
            {tab.statusLabel}
          </span>
          <span className={styles.harveyActionPill}>
            <Sparkles size={11} aria-hidden="true" />
            {tab.actionLabel}
          </span>
        </div>
      </div>
    </div>
  );
}
