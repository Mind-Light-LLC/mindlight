import { Moon, Sparkles, Sun } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import type { MlScene } from '@hooks/useMlScene';
import styles from './today.module.css';
import type { TodayNextActionModel } from './todayModel';

export interface TodayNextActionProps {
  scene: MlScene;
  action: TodayNextActionModel;
  setActiveTab: (tabId: string) => void;
  onOpenPhil: () => void;
  onScrollToInbox: () => void;
}

/**
 * The one suggested action the briefing leads with. Targets resolve to real
 * destinations: a workspace tab, the Phil sheet, or the approvals inbox.
 *
 * The model hands over a key family plus a count; every string is read from the
 * `home` namespace here, so the same branch renders in whichever locale is active.
 */
export function TodayNextAction({
  scene,
  action,
  setActiveTab,
  onOpenPhil,
  onScrollToInbox,
}: TodayNextActionProps) {
  const { t } = useTranslation('home');

  const run = (target?: string) => {
    if (!target) return;
    if (target === 'phil') {
      onOpenPhil();
    } else if (target === 'inbox') {
      onScrollToInbox();
    } else if (target.startsWith('tab:')) {
      setActiveTab(target.slice(4));
    }
  };

  const KickerIcon = action.primaryTarget === 'phil' ? Sparkles : scene === 'evening' ? Moon : Sun;
  const base = `nextAction.${action.id}`;
  const params = action.count === null ? undefined : { count: action.count };
  const kicker = action.sceneKickerKey ? t(`kicker.${action.sceneKickerKey}`) : t(`${base}.kicker`);

  return (
    <section className={styles.hero} aria-label={t('nextActionAriaLabel')}>
      {/* One active action window: keying by id makes a completed action's
          content fade out and the next-priority action fade in. */}
      <div key={action.id} className={styles.heroSwap}>
        <p className={styles.heroKicker}>
          <KickerIcon size={13} aria-hidden="true" />
          {kicker}
        </p>
        <h2 className={styles.heroTitle}>{t(`${base}.title`, params)}</h2>
        <p className={styles.heroBody}>{t(`${base}.body`, params)}</p>
        <div className={styles.heroActions}>
          <button
            type="button"
            className={styles.btnGold}
            onClick={() => run(action.primaryTarget)}
          >
            {t(`${base}.primary`)}
          </button>
          {action.secondaryTarget ? (
            <button
              type="button"
              className={styles.btnQuiet}
              onClick={() => run(action.secondaryTarget)}
            >
              {t(`${base}.secondary`)}
            </button>
          ) : null}
        </div>
        {action.hasFootnote ? (
          <p className={styles.heroBody} style={{ margin: '0.9rem 0 0', fontSize: '0.76rem' }}>
            {t(`${base}.footnote`)}
          </p>
        ) : null}
      </div>
    </section>
  );
}
