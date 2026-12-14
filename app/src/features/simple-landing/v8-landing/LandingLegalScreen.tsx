import React, { useEffect, useRef } from 'react';
import styles from './landingLegal.module.css';
import { LANDING_LEGAL_DOCS, LANDING_LEGAL_TAB_ORDER } from './landingLegalData';
import {
  renderLandingLegalMarkdown,
  type LandingLegalMarkdownClasses,
} from './landingLegalMarkdown';
import { LANDING_COPYRIGHT_NOTICE, type LandingLegalTab } from './scrollHelpers';

export interface LandingLegalScreenProps {
  activeTab: LandingLegalTab;
  onSelectTab: (tab: LandingLegalTab) => void;
  onBackToHome: () => void;
}

const MARKDOWN_CLASSES: LandingLegalMarkdownClasses = {
  h2: styles.mdH2,
  h3: styles.mdH3,
  paragraph: styles.mdParagraph,
  list: styles.mdList,
  listItem: styles.mdListItem,
  bold: styles.mdBold,
  code: styles.mdCode,
  link: styles.mdLink,
  divider: styles.mdDivider,
};

export function LandingLegalScreen({
  activeTab,
  onSelectTab,
  onBackToHome,
}: LandingLegalScreenProps): JSX.Element {
  const doc = LANDING_LEGAL_DOCS[activeTab];
  const tabRefs = useRef<Record<LandingLegalTab, HTMLButtonElement | null>>({
    privacy: null,
    terms: null,
    legal: null,
  });

  useEffect(() => {
    const previousTitle = document.title;
    document.title = doc.pageTitle;
    return () => {
      document.title = previousTitle;
    };
  }, [doc.pageTitle]);

  useEffect(() => {
    if (typeof window !== 'undefined') {
      window.scrollTo(0, 0);
    }
  }, [activeTab]);

  const moveFocusAndSelect = (nextTab: LandingLegalTab) => {
    onSelectTab(nextTab);
    const btn = tabRefs.current[nextTab];
    btn?.focus();
    if (btn && typeof btn.scrollIntoView === 'function') {
      btn.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    }
  };

  const handleTabKeyDown = (
    event: React.KeyboardEvent<HTMLButtonElement>,
    currentIndex: number,
  ) => {
    const total = LANDING_LEGAL_TAB_ORDER.length;
    if (event.key === 'ArrowRight') {
      event.preventDefault();
      moveFocusAndSelect(LANDING_LEGAL_TAB_ORDER[(currentIndex + 1) % total]);
    } else if (event.key === 'ArrowLeft') {
      event.preventDefault();
      moveFocusAndSelect(LANDING_LEGAL_TAB_ORDER[(currentIndex - 1 + total) % total]);
    } else if (event.key === 'Home') {
      event.preventDefault();
      moveFocusAndSelect(LANDING_LEGAL_TAB_ORDER[0]);
    } else if (event.key === 'End') {
      event.preventDefault();
      moveFocusAndSelect(LANDING_LEGAL_TAB_ORDER[total - 1]);
    }
  };

  return (
    <div className={styles.legalScreenRoot} data-testid="landing-legal-screen">
      <header className={styles.topBar}>
        <div className={styles.topBarInner}>
          <div className={styles.brandGroup}>
            <button
              type="button"
              className={styles.brandMarkButton}
              onClick={onBackToHome}
              aria-label="Mind Light home"
            >
              <img src="/images/mind-light-mark-white.png" alt="" className={styles.brandMarkImg} />
            </button>
            <button type="button" className={styles.backButton} onClick={onBackToHome}>
              <span aria-hidden="true">←</span>
              <span>Go back to homepage</span>
            </button>
          </div>
          <span className={styles.topBarEntity}>© 2026 Mind Light, P.B.C. · mindlight.studio</span>
        </div>
      </header>

      <main className={styles.mainContent}>
        <div role="tablist" aria-label="Legal documents" className={styles.tabBar}>
          {LANDING_LEGAL_TAB_ORDER.map((tabId, index) => {
            const spec = LANDING_LEGAL_DOCS[tabId];
            const isSelected = tabId === activeTab;
            return (
              <button
                key={tabId}
                ref={(node) => {
                  tabRefs.current[tabId] = node;
                }}
                id={`legal-tab-${tabId}`}
                type="button"
                role="tab"
                aria-selected={isSelected}
                tabIndex={isSelected ? 0 : -1}
                className={styles.tabItem}
                onClick={() => onSelectTab(tabId)}
                onKeyDown={(e) => handleTabKeyDown(e, index)}
              >
                {spec.tabLabel}
              </button>
            );
          })}
        </div>

        <div role="tabpanel" aria-labelledby={`legal-tab-${activeTab}`}>
          <div className={styles.docCard}>
            <div className={styles.docHeader}>
              <div className={styles.eyebrow}>{doc.eyebrow}</div>
              <h1 className={styles.docTitle} tabIndex={-1}>
                {doc.heading}
              </h1>
              <p className={styles.docSummary}>{doc.summary}</p>
              <p className={styles.docUpdated}>
                © 2026 Mind Light, P.B.C. · Last updated {doc.updated}
              </p>
            </div>

            <article className={styles.articleBody}>
              {renderLandingLegalMarkdown(doc.content, MARKDOWN_CLASSES, onSelectTab)}
            </article>
          </div>
        </div>

        <div className={styles.bottomActionRow}>
          <button type="button" className={styles.bottomReturnBtn} onClick={onBackToHome}>
            <span aria-hidden="true">←</span>
            <span>Go back to homepage</span>
          </button>
        </div>
      </main>

      <footer className={styles.footerBar}>
        <div className={styles.footerInner}>
          <span>{LANDING_COPYRIGHT_NOTICE}</span>
          <div className={styles.footerLinks}>
            {LANDING_LEGAL_TAB_ORDER.map((tabId) => (
              <button
                key={tabId}
                type="button"
                className={styles.footerActionBtn}
                data-active={tabId === activeTab ? 'true' : 'false'}
                onClick={() => onSelectTab(tabId)}
              >
                {LANDING_LEGAL_DOCS[tabId].tabLabel}
              </button>
            ))}
            <button type="button" className={styles.footerActionBtn} onClick={onBackToHome}>
              Homepage
            </button>
          </div>
        </div>
      </footer>
    </div>
  );
}
