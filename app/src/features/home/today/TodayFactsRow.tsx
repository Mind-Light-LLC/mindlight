import type { CSSProperties, ReactNode } from 'react';
import { CheckSquare, FileText, Heart, Layers } from 'lucide-react';
import { DASHBOARD_TAB_ACCENTS } from '@features/phil';
import { whiteSafeFill } from '@styles/accentCta';
import styles from './today.module.css';
import type { TodayFactsModel } from './todayModel';

export interface TodayFactsRowProps {
  facts: TodayFactsModel;
  setActiveTab: (tabId: string) => void;
}

interface FactCard {
  id: 'programs' | 'donations' | 'grants' | 'obligations';
  tabId: string;
  label: string;
  value: string | number;
  sub?: string;
  link?: string;
  icon: ReactNode;
}

/**
 * The quick-facts row: the familiar glanceable cards, in the scene's glass.
 * Each icon chip carries its destination tab's own accent (the shared
 * `DASHBOARD_TAB_ACCENTS` map), so the card and the tab it opens always read
 * as the same color.
 *
 * The chip is FILLED and the glyph is white. It used to be a 12 percent wash
 * (`${accent}1f`) behind an accent-colored glyph, which a nonprofit told us read
 * as washed out and hard to tell apart on the dark scene: at that alpha the four
 * chips were near-identical dark squares, so the color stopped doing the one job
 * it has, which is matching the card to its tab at a glance.
 *
 * The fill comes from `whiteSafeFill` rather than the raw accent, because two of
 * the four accents are too light to carry white. See `@styles/accentCta` for the
 * measurements.
 */
export function TodayFactsRow({ facts, setActiveTab }: TodayFactsRowProps) {
  const totalPrograms = Math.max(facts.totalProgramCount ?? facts.programCount, facts.programCount);
  const giftsThisWeek = facts.giftsThisWeekCount ?? 0;
  const obligationsDue30d = facts.obligationsDue30dCount ?? 0;
  const cards: FactCard[] = [
    {
      id: 'programs',
      tabId: 'programs',
      label: 'Programs',
      value: facts.programCount,
      sub: `of ${totalPrograms} live`,
      icon: <Layers size={17} />,
    },
    {
      id: 'donations',
      tabId: 'financials',
      label: 'Donations',
      value: giftsThisWeek,
      sub: facts.donationsConnected
        ? 'gifts this week, connected'
        : 'gifts this week · not connected',
      icon: <Heart size={17} />,
    },
    {
      id: 'grants',
      tabId: 'grants',
      label: 'Grants',
      value: facts.openGrantsCount,
      sub: `open · ${facts.draftGrantsCount} drafted`,
      icon: <FileText size={17} />,
    },
    {
      id: 'obligations',
      tabId: 'verification',
      label: 'Obligations',
      value: obligationsDue30d,
      sub: 'due in 30 days',
      icon: <CheckSquare size={17} />,
    },
  ];

  return (
    <section aria-label="Live now" data-testid="today-live-now">
      <div className={styles.sectionHead}>Live now · From your record</div>
      <div className={styles.factsGrid} data-testid="today-facts-row">
        {cards.map((card) => {
          const accent = DASHBOARD_TAB_ACCENTS[card.tabId] ?? DASHBOARD_TAB_ACCENTS.home;
          const isWords = typeof card.value === 'string' && !card.value.startsWith('$');
          // How wide the number wants to be, in characters. The stylesheet turns
          // this into a font size that fits the card, so "$169,100" and
          // "$169,100,000" both keep a gap from the card's right edge.
          const valueChars = { '--fact-chars': String(card.value).length } as CSSProperties;
          return (
            <button
              key={card.label}
              type="button"
              className={styles.fact}
              onClick={() => setActiveTab(card.tabId)}
              data-testid={`today-fact-${card.id}`}
            >
              <span
                className={styles.factIco}
                style={{
                  background: whiteSafeFill(accent),
                  color: '#fff',
                }}
                aria-hidden="true"
              >
                {card.icon}
              </span>
              <div className={styles.factLabel}>{card.label}</div>
              <div
                className={isWords ? styles.factValueWords : styles.factValue}
                style={isWords ? undefined : valueChars}
              >
                {card.value}
              </div>
              {card.sub ? <div className={styles.factSub}>{card.sub}</div> : null}
              {card.link ? <div className={styles.factLink}>{card.link}</div> : null}
            </button>
          );
        })}
      </div>
    </section>
  );
}
