import React from 'react';
import { ArrowRight } from 'lucide-react';
import { Link } from 'react-router';
import styles from './landingClosing.module.css';
import {
  LANDING_COPYRIGHT_NOTICE,
  landingLegalHref,
  scrollToLandingSection,
} from './scrollHelpers';

export interface LandingClosingSectionProps {
  onOpenSchedule: () => void;
  onPrefetchSchedule?: () => void;
  reducedMotion: boolean;
}

export function LandingClosingSection({
  onOpenSchedule,
  onPrefetchSchedule,
  reducedMotion,
}: LandingClosingSectionProps): JSX.Element {
  return (
    <section id="sec-closing" className={styles.section}>
      <div className={styles.container}>
        <div className={styles.topBand}>
          <div className={styles.brandBlock}>
            <div className={styles.brandEyebrow}>
              <img
                src="/images/mind-light-mark-white.png"
                alt="Mind Light"
                className={styles.brandMark}
              />
              <span>Mind Light</span>
            </div>
            <h2 className={styles.heading}>The light is on.</h2>
            <p className={styles.subcopy}>
              Workspace tools are free forever on Standard. Schedule a meeting with our team to
              bring Mind Light to your community.
            </p>
          </div>

          <div className={styles.actionsBlock}>
            <div className={styles.buttonRow}>
              <button
                type="button"
                onPointerEnter={onPrefetchSchedule}
                onFocus={onPrefetchSchedule}
                onClick={onOpenSchedule}
                className={styles.scheduleWhiteBtn}
              >
                <span>Schedule a meeting</span>
                <ArrowRight size={15} aria-hidden="true" />
              </button>
              <Link to="/pricing" className={styles.secondaryOutlineBtn}>
                Compare plans
              </Link>
            </div>
            <Link to="/login?mode=text-phil" className={styles.textPhilLink}>
              <span>Text Phil on iMessage</span>
              <ArrowRight size={14} aria-hidden="true" />
            </Link>
          </div>
        </div>

        <div className={styles.bottomBar}>
          <span>{LANDING_COPYRIGHT_NOTICE}</span>
          <div className={styles.linksGroup}>
            {(
              [
                ['#sec-community-workspace', 'Network'],
                ['#sec-use-cases', 'Use Cases'],
                ['#sec-security', 'Security'],
                ['#sec-pricing', 'Pricing'],
              ] as const
            ).map(([href, label]) => (
              <button
                key={href}
                type="button"
                onClick={() => scrollToLandingSection(href, reducedMotion)}
                className={styles.footerLink}
              >
                {label}
              </button>
            ))}
            <Link to="/docs" className={styles.footerLink}>
              Docs
            </Link>
            <Link to={landingLegalHref('privacy')} className={styles.footerLink}>
              Privacy
            </Link>
            <Link to={landingLegalHref('terms')} className={styles.footerLink}>
              Terms
            </Link>
            <Link to={landingLegalHref('legal')} className={styles.footerLink}>
              Legal
            </Link>
          </div>
        </div>
      </div>
    </section>
  );
}
