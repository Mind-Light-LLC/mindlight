import { Fragment } from 'react';
import { Trans, useTranslation } from 'react-i18next';
import { canConnectGivingRail } from '@lib/jurisdictionFacts';
import type { GreetingTimeKey } from '../greeting';
import styles from './today.module.css';
import { ledeFiguresFor, ledeModeFor, type TodayFactsModel } from './todayModel';

export interface TodayHeroProps {
  /**
   * The viewer's local time-of-day for COPY. Deliberately NOT `MlScene`: that is
   * two-valued because it drives the palette, and reading the palette for words
   * is what made the headline say "Evening" at 2am and "Morning" at 3pm. The
   * hero no longer takes `scene` at all, so the two cannot be confused again.
   */
  timeOfDay: GreetingTimeKey;
  formattedDate: string;
  firstName: string;
  facts: TodayFactsModel;
  /** Approvals plus teammate tasks waiting on the viewer. */
  attentionCount: number;
  setActiveTab: (tabId: string) => void;
}

/**
 * The briefing headline: date eyebrow, serif greeting with the gold period,
 * and a lede where the workspace numbers live inside the sentence as tappable
 * figures that jump to their tab.
 *
 * TWO SENTENCES USE `<Trans>` RATHER THAN `t()`, because they carry a button in
 * the MIDDLE of the prose ("Start with your [programs], because..."). Word order
 * moves between languages, so the button position has to be part of the
 * translated string rather than fixed by concatenation in JSX. Everything else
 * here reads through plain `t()`.
 */
export function TodayHero({
  timeOfDay,
  formattedDate,
  firstName,
  facts,
  attentionCount,
  setActiveTab,
}: TodayHeroProps) {
  const { t } = useTranslation('home');
  const { donationsConnected } = facts;
  // "One step, and every gift lands in your finances on its own" is only true
  // where we operate the rail. Outside that, the step does not exist, so the
  // clause is dropped rather than reworded: the lede's job is the workspace's
  // real state, and a jurisdiction with no rail has nothing to report here.
  const canConnectRail = canConnectGivingRail(facts.jurisdiction.givingRail);
  const mode = ledeModeFor(facts, attentionCount);
  const figures = ledeFiguresFor(facts);

  return (
    <header>
      <p className={styles.eyebrow}>
        {formattedDate} <span className={styles.eyebrowDot}>·</span> {t(`mood.${timeOfDay}`)}
      </p>
      <h1 className={styles.greeting}>
        {t(`greeting.${timeOfDay}`, { name: firstName })}
        <span className={styles.greetingPeriod}>.</span>
      </h1>
      {mode === 'setup' ? (
        <p className={styles.lede}>
          <Trans
            t={t}
            i18nKey="lede.setup"
            components={{
              tab: (
                <button
                  type="button"
                  className={styles.ledeFigure}
                  onClick={() => setActiveTab('programs')}
                />
              ),
            }}
          />
        </p>
      ) : (
        <p className={styles.lede}>
          {mode === 'attention' ? (
            <>
              {t('lede.attention', { count: attentionCount })}
              {figures.length > 0 ? t('lede.attentionThen') : t('lede.attentionToday')}
            </>
          ) : (
            t('lede.caughtUp')
          )}
          {figures.map((figure, index) => (
            <Fragment key={figure.tabId}>
              <button
                type="button"
                className={styles.ledeFigure}
                onClick={() => setActiveTab(figure.tabId)}
              >
                {t(`figure.${figure.key}`, { count: figure.count })}
              </button>
              {` ${t(`figure.${figure.key}Predicate`, { count: figure.count })}`}
              {index === figures.length - 1
                ? t(`lede.closer.${timeOfDay}`)
                : index === figures.length - 2
                  ? t('lede.joinLast')
                  : t('lede.joinMore')}
            </Fragment>
          ))}
          {donationsConnected ? (
            t('lede.donationsFlowing')
          ) : canConnectRail ? (
            <Trans
              t={t}
              i18nKey="lede.donationsNotConnected"
              components={{
                tab: (
                  <button
                    type="button"
                    className={styles.ledeFigure}
                    onClick={() => setActiveTab('financials')}
                  />
                ),
              }}
            />
          ) : null}
        </p>
      )}
    </header>
  );
}
