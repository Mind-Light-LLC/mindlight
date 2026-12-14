import React, { useState } from 'react';
import { FileCheck2, Lock, Scale, Sparkles, type LucideIcon } from 'lucide-react';
import { CorePillarVisualStage, type CorePillarId } from './CorePillarVisualStage';
import shellStyles from './landingShell.module.css';
import styles from './landingSecurityBento.module.css';

interface ImpactMetric {
  readonly figure: string;
  readonly label: string;
}

interface CoreBenefitItem {
  readonly id: CorePillarId;
  readonly index: string;
  readonly title: string;
  readonly tagline: string;
  readonly description: string;
  readonly impacts: readonly ImpactMetric[];
  readonly caption: string;
  readonly icon: LucideIcon;
}

const CORE_BENEFITS: readonly CoreBenefitItem[] = [
  {
    id: 'governance',
    index: '01',
    title: 'Governance',
    tagline: 'Your leaders approve every important step.',
    description:
      'Phil prepares grant packets, donor emails, and payments so your team saves time, while your Executive Director or board gives final approval before anything goes out.',
    impacts: [
      { figure: '3 min', label: 'to review and approve instead of days of email chains' },
      { figure: '0 surprises', label: 'no money moves or emails send without sign-off' },
    ],
    caption: 'Staged drafts wait for explicit human approval before anything leaves the workspace.',
    icon: Scale,
  },
  {
    id: 'security',
    index: '02',
    title: 'Security',
    tagline: 'Private to your organization and the families you serve.',
    description:
      'Client stories, donor lists, and bank records stay strictly private. Staff, volunteers, and funders only see what belongs to their role, and your data never trains outside AI.',
    impacts: [
      { figure: 'Included', label: 'built-in privacy protection with no extra security fees' },
      { figure: '100% private', label: 'family and donor info never shared with outside AI' },
    ],
    caption:
      'Every organization runs inside an isolated record boundary protected at the database layer.',
    icon: Lock,
  },
  {
    id: 'auditability',
    index: '03',
    title: 'Auditability',
    tagline: 'Every number links straight to its receipt.',
    description:
      'When a board member or funder asks where a number came from, click straight to the bank record, invoice, or Form 990 behind it, plus who approved it and when.',
    impacts: [
      { figure: '12+ hrs/mo', label: 'saved pulling receipts for board meetings and Form 990' },
      { figure: 'Audit-ready', label: 'every grant dollar backed by its real source file' },
    ],
    caption:
      'Trace every figure and draft back to the exact file, invoice, or record that produced it.',
    icon: FileCheck2,
  },
  {
    id: 'benefits',
    index: '04',
    title: 'Benefits',
    tagline: 'Enter your work once, share it everywhere it counts.',
    description:
      'Log a pantry shift, event, or gift one time and watch your grant reports, board updates, donor receipts, and neighbor passes stay up to date automatically.',
    impacts: [
      { figure: '6+ hrs/wk', label: 'back with your community instead of copying spreadsheets' },
      { figure: '$6K–$14K/yr', label: 'saved replacing separate donor, grant, and event tools' },
    ],
    caption:
      'One shared network connects operations, funding, and neighborhood services without rework.',
    icon: Sparkles,
  },
];

export function LandingSecuritySection(): JSX.Element {
  const [activeId, setActiveId] = useState<CorePillarId>('governance');
  const activeBenefit = CORE_BENEFITS.find((item) => item.id === activeId) ?? CORE_BENEFITS[0];

  return (
    <section id="sec-security" tabIndex={-1} data-draw-section="true" className={styles.section}>
      <div className={styles.inner}>
        <div className={styles.headerRow}>
          <div>
            <h2 className={`${shellStyles.mlSerif} ${styles.heading}`}>
              Clarity for your board. Control for your team.
            </h2>
          </div>
        </div>

        <div className={styles.splitGrid}>
          <div className={styles.tabStack} role="tablist" aria-label="Core platform benefits">
            {CORE_BENEFITS.map((item) => {
              const Icon = item.icon;
              const isActive = item.id === activeId;
              return (
                <button
                  key={item.id}
                  type="button"
                  role="tab"
                  aria-selected={isActive}
                  data-testid={`core-benefit-tab-${item.id}`}
                  className={`${styles.benefitTab} ${isActive ? styles.benefitTabActive : ''}`}
                  onMouseEnter={() => setActiveId(item.id)}
                  onFocus={() => setActiveId(item.id)}
                  onClick={() => setActiveId(item.id)}
                >
                  <div className={styles.tabInner}>
                    <div className={styles.tabTopRow}>
                      <div className={styles.tabTitleGroup}>
                        <span
                          className={`${styles.tabIconMedallion} ${isActive ? styles.tabIconMedallionActive : ''}`}
                          aria-hidden="true"
                        >
                          <Icon size={22} strokeWidth={2.25} />
                        </span>
                        <div>
                          <h3 className={styles.tabTitle}>{item.title}</h3>
                          <p className={styles.tabTagline}>{item.tagline}</p>
                        </div>
                      </div>
                    </div>

                    {isActive ? (
                      <div className={styles.tabDetailMotion}>
                        <div className={styles.tabDetail}>
                          <div className={styles.impactGrid}>
                            {item.impacts.map((impact) => (
                              <div key={impact.label} className={styles.impactCell}>
                                <span className={styles.impactFigure}>{impact.figure}</span>
                                <span className={styles.impactLabel}>{impact.label}</span>
                              </div>
                            ))}
                          </div>
                        </div>
                      </div>
                    ) : null}
                  </div>
                </button>
              );
            })}
          </div>

          <div className={styles.stageWrap} data-testid="core-benefit-animation-stage">
            <img
              src="/images/login-gold-backdrop.jpg"
              alt=""
              className={styles.stageBackdrop}
              aria-hidden="true"
            />

            <div className={styles.stageHeader}>
              <span className={styles.stageBadge}>{activeBenefit.title}</span>
            </div>

            <div className={styles.stageBody}>
              <div className={styles.stageBubbleSlot}>
                <CorePillarVisualStage activeId={activeBenefit.id} />
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
