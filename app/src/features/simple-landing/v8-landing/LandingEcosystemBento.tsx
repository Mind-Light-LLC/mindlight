import React, { Suspense, useState } from 'react';
import { ChevronDown } from 'lucide-react';
import { Link } from 'react-router';
import { ECOSYSTEM_INTEGRATIONS } from './ecosystemBentoData';
import { HeroPhoneIMessage } from './HeroPhoneIMessage';
import { IntegrationBrandMark } from './IntegrationBrandMarks';
import { StackConvergenceCanvas } from './StackConvergenceCanvas';
import type { AudienceRoleKey } from './positionPersonasData';
import styles from './onePlatformPublicBenefit.module.css';

/* eslint-disable no-restricted-syntax -- code-split embedded workspace out of initial chunk */
const loadEmbeddedWorkspace = () =>
  import('./EmbeddedActualWorkspace').then((m) => ({ default: m.EmbeddedActualWorkspace }));
const EmbeddedActualWorkspace = React.lazy(loadEmbeddedWorkspace);
/* eslint-enable no-restricted-syntax */

if (typeof window !== 'undefined') {
  void loadEmbeddedWorkspace();
}

const EMPTY_APPROVED = new Set<string>();
const EMPTY_PROMPTS: Readonly<Record<string, readonly string[]>> = {};
const NOOP = () => undefined;

export interface LandingEcosystemBentoProps {
  selectedRole?: AudienceRoleKey | null;
  onSelectRole?: (role: AudienceRoleKey) => void;
}

export function LandingEcosystemBento({
  selectedRole = null,
}: LandingEcosystemBentoProps = {}): JSX.Element {
  const [comparisonOpen, setComparisonOpen] = useState(false);

  return (
    <section
      id="sec-use-cases"
      className={styles.section}
      data-testid="ecosystem-bento"
      data-active-role={selectedRole ?? 'staff'}
    >
      <div className={styles.inner}>
        <div className={styles.header}>
          <h2 className={styles.heading}>One Platform for Public Benefit</h2>
          <p className={styles.subhead}>
            Charities, boards, funders, and communities do their best work together on Mind Light.
            Run your mission and Phil on one governed platform.
          </p>
        </div>

        <div className={styles.cardsGrid}>
          {/* 1. For Nonprofits */}
          <article className={`${styles.platformCard} ${styles.cardDark}`}>
            <img
              src="/images/login-gold-backdrop.jpg"
              alt=""
              className={styles.cardBackdropImg}
              aria-hidden="true"
            />

            <div className={styles.cardCopyBlock}>
              <h3 className={styles.cardTitle}>For Nonprofits</h3>
              <p className={styles.cardDesc}>
                Run grants, donors, programs, events, and finances on one record with Phil drafting
                and checking work for leader sign-off.
              </p>
              <Link to="/solutions/nonprofits" className={styles.cardOutlineBtn}>
                <span>Explore For Nonprofits</span>
              </Link>
            </div>

            <div className={styles.peekStage} aria-hidden="true">
              <div className={styles.peekWindow}>
                <div className={styles.peekScaledWorkspace}>
                  <Suspense fallback={<div className={styles.peekLoading} aria-hidden="true" />}>
                    <EmbeddedActualWorkspace
                      stakeholderRole="staff"
                      activeIdx={0}
                      demoBeat={0}
                      demoPlaying={false}
                      approvedKeys={EMPTY_APPROVED}
                      customPromptsByTab={EMPTY_PROMPTS}
                      philReplyOpen={false}
                      hideActivityStrip
                      hidePreviewChrome
                      onSelectRoomIdx={NOOP}
                      onTakeOver={NOOP}
                      onApproveCard={NOOP}
                      onBuildCustomCard={NOOP}
                      onTogglePhilReply={NOOP}
                    />
                  </Suspense>
                </div>
              </div>
            </div>
          </article>

          {/* 2. For Funders */}
          <article className={`${styles.platformCard} ${styles.cardLightStone}`}>
            <img
              src="/images/login-gold-backdrop.jpg"
              alt=""
              className={styles.cardBackdropStone}
              aria-hidden="true"
            />

            <div className={styles.cardCopyBlock}>
              <h3 className={styles.cardTitle}>For Funders</h3>
              <p className={styles.cardDesc}>
                Verify 501(c)(3) standing, track live grant drawdowns, and reconcile corporate
                employee matching on one shared record.
              </p>
              <Link to="/solutions/funders" className={styles.cardOutlineBtn}>
                <span>Explore For Funders</span>
              </Link>
            </div>

            <div className={styles.peekStage} aria-hidden="true">
              <div className={styles.peekWindow}>
                <div className={styles.peekScaledWorkspace}>
                  <Suspense fallback={<div className={styles.peekLoading} aria-hidden="true" />}>
                    <EmbeddedActualWorkspace
                      stakeholderRole="foundations"
                      activeIdx={0}
                      demoBeat={0}
                      demoPlaying={false}
                      approvedKeys={EMPTY_APPROVED}
                      customPromptsByTab={EMPTY_PROMPTS}
                      philReplyOpen={false}
                      hideActivityStrip
                      hidePreviewChrome
                      onSelectRoomIdx={NOOP}
                      onTakeOver={NOOP}
                      onApproveCard={NOOP}
                      onBuildCustomCard={NOOP}
                      onTogglePhilReply={NOOP}
                    />
                  </Suspense>
                </div>
              </div>
            </div>
          </article>

          {/* 3. For Communities */}
          <article className={`${styles.platformCard} ${styles.cardCommunity}`}>
            <img
              src="/images/login-gold-backdrop.jpg"
              alt=""
              className={styles.cardBackdropCommunity}
              aria-hidden="true"
            />

            <div className={styles.cardCopyBlock}>
              <h3 className={styles.cardTitle}>For Communities</h3>
              <p className={styles.cardDesc}>
                Give donors, volunteers, and neighbors 1-tap Apple Wallet passes, Every.org giving,
                and 2-way iMessage with Phil.
              </p>
              <Link to="/solutions/communities" className={styles.cardOutlineBtn}>
                <span>Explore For Communities</span>
              </Link>
            </div>

            <div className={styles.peekPhoneStage} aria-hidden="true">
              <div className={styles.peekPhoneScaler}>
                <HeroPhoneIMessage
                  roleKey="donors_volunteers"
                  reducedMotion
                  showIMessageApps
                  hideComposer
                />
              </div>
            </div>
          </article>
        </div>

        <div className={styles.integrationsCard}>
          <button
            type="button"
            className={styles.integrationsBar}
            onClick={() => setComparisonOpen((prev) => !prev)}
            aria-expanded={comparisonOpen}
            aria-controls="integrations-comparison-panel"
            data-testid="integrations-hub-trigger"
          >
            <div className={styles.integrationsTopRow}>
              <div>
                <div className={styles.integrationsBarTitle}>Connect to the tools you love.</div>
              </div>
              <span className={styles.integrationsBarLink}>
                <span>
                  {comparisonOpen
                    ? 'Hide stack comparison'
                    : 'See how your tools connect to Mind Light'}
                </span>
                <ChevronDown
                  size={15}
                  className={comparisonOpen ? styles.chevronOpen : styles.chevronClosed}
                  aria-hidden="true"
                />
              </span>
            </div>

            <div className={styles.integrationsLogoRow} aria-label="Supported integrations">
              {ECOSYSTEM_INTEGRATIONS.map((item) => (
                <span
                  key={item.id}
                  className={styles.integrationIconTile}
                  title={item.name}
                  aria-label={item.name}
                >
                  <IntegrationBrandMark id={item.id} />
                </span>
              ))}
            </div>
          </button>

          {comparisonOpen && <StackConvergenceCanvas />}
        </div>
      </div>
    </section>
  );
}
