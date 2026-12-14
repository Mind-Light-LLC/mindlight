import React, { useState } from 'react';
import { FileText } from 'lucide-react';
import type { SolutionSlug } from './solutionLandingPageData';
import { SOLUTION_SHOWCASE_HEADINGS, SOLUTION_WORKFLOW_TABS } from './solutionShowcaseData';
import { SolutionHarveyVisualBody } from './SolutionHarveyVisuals';
import vStyles from './solutionHarveyVisuals.module.css';
import styles from './solutionLandingPage.module.css';

export function SolutionHarveyShowcase({ slug }: { slug: SolutionSlug }): JSX.Element {
  const tabs = SOLUTION_WORKFLOW_TABS[slug];
  const heading = SOLUTION_SHOWCASE_HEADINGS[slug];
  const [activeIdx, setActiveIdx] = useState(0);
  const activeTab = tabs[activeIdx] ?? tabs[0];

  return (
    <section className={styles.harveySection} data-testid={`solution-harvey-showcase-${slug}`}>
      <div className={styles.inner}>
        <div className={styles.harveyHeader}>
          <h2 className={styles.sectionHeading}>{heading}</h2>
        </div>

        {/* Flipped Harvey layout: painterly live UI preview on LEFT, hairline accordion on RIGHT */}
        <div className={styles.harveySplit}>
          <div className={styles.harveyVisualStage}>
            <img
              src="/images/login-gold-backdrop.jpg"
              alt=""
              className={styles.harveyStageBackdrop}
              aria-hidden="true"
            />

            <div className={styles.harveyPreviewSlot}>
              <div className={styles.harveyPreviewCard}>
                <div className={styles.harveyPreviewTop}>
                  <div className={styles.harveyDocMeta}>
                    <FileText size={13} aria-hidden="true" />
                    <span>{activeTab.docTitle}</span>
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                    {activeTab.journeyLabel ? (
                      <span className={vStyles.journeyPill}>{activeTab.journeyLabel}</span>
                    ) : null}
                    <span
                      className={styles.harveyBadge}
                      style={{ color: activeTab.accent, backgroundColor: activeTab.accentBg }}
                    >
                      {activeTab.docBadge}
                    </span>
                  </div>
                </div>

                <SolutionHarveyVisualBody tab={activeTab} />
              </div>
            </div>
          </div>

          <div className={styles.harveyAccordion} role="tablist" aria-label={heading}>
            {tabs.map((tab, idx) => {
              const isActive = idx === activeIdx;
              const prevJourney = idx > 0 ? tabs[idx - 1]?.journeyLabel : undefined;
              const showGroupLabel = Boolean(tab.journeyLabel && tab.journeyLabel !== prevJourney);
              return (
                <React.Fragment key={tab.id}>
                  {showGroupLabel ? (
                    <div className={vStyles.accordionGroupLabel}>{tab.journeyLabel}</div>
                  ) : null}
                  <button
                    type="button"
                    role="tab"
                    aria-selected={isActive}
                    onFocus={() => setActiveIdx(idx)}
                    onClick={() => setActiveIdx(idx)}
                    className={`${styles.harveyRow} ${isActive ? styles.harveyRowActive : ''}`}
                  >
                    <div className={styles.harveyRowTop}>
                      <span className={styles.harveyRowTitle}>{tab.title}</span>
                      {isActive ? (
                        <span
                          className={styles.harveyRowWs}
                          style={{ color: tab.accent, backgroundColor: tab.accentBg }}
                        >
                          {tab.workspaceTag}
                        </span>
                      ) : null}
                    </div>
                    {isActive ? (
                      <div className={styles.harveyRowBodyWrap}>
                        <p className={styles.harveyRowSummary}>{tab.summary}</p>
                      </div>
                    ) : null}
                  </button>
                </React.Fragment>
              );
            })}
          </div>
        </div>
      </div>
    </section>
  );
}
