import { useId, useRef, useState, type KeyboardEvent } from 'react';
import { GUIDE_CHAPTERS, type GrantGuide } from './grantGuideModel';
import styles from './grantGuide.module.css';

export default function GrantGuideChapters({ guide }: { guide: GrantGuide }) {
  const [activeIndex, setActiveIndex] = useState(0);
  const tabRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const instanceId = useId();
  const chapter = GUIDE_CHAPTERS[activeIndex];
  const sections = guide.sections[chapter.id];
  const programDesign = guide.sections.results.find(
    (section) => section.title === 'Program design',
  );
  const tabId = (index: number) => `${instanceId}-chapter-${index}`;

  function handleKeyDown(event: KeyboardEvent<HTMLButtonElement>, index: number) {
    let next: number;
    switch (event.key) {
      case 'ArrowRight':
        next = (index + 1) % GUIDE_CHAPTERS.length;
        break;
      case 'ArrowLeft':
        next = (index + GUIDE_CHAPTERS.length - 1) % GUIDE_CHAPTERS.length;
        break;
      case 'Home':
        next = 0;
        break;
      case 'End':
        next = GUIDE_CHAPTERS.length - 1;
        break;
      default:
        return;
    }
    event.preventDefault();
    setActiveIndex(next);
    tabRefs.current[next]?.focus();
  }

  return (
    <>
      {guide.introduction && <p className={styles.introduction}>{guide.introduction}</p>}
      <div role="tablist" aria-label="Grant guide chapters" className={styles.chapterMap}>
        {GUIDE_CHAPTERS.map((item, index) => (
          <button
            key={item.id}
            type="button"
            role="tab"
            id={tabId(index)}
            aria-controls={`${instanceId}-panel`}
            aria-selected={activeIndex === index}
            tabIndex={activeIndex === index ? 0 : -1}
            className={styles.chapterTab}
            ref={(element) => {
              tabRefs.current[index] = element;
            }}
            onClick={() => setActiveIndex(index)}
            onKeyDown={(event) => handleKeyDown(event, index)}
          >
            <span className={styles.chapterNumber} aria-hidden="true">
              {String(index + 1).padStart(2, '0')}
            </span>
            <span>{item.label}</span>
          </button>
        ))}
      </div>
      <div className={styles.readingLayout}>
        <div
          key={chapter.id}
          role="tabpanel"
          id={`${instanceId}-panel`}
          aria-labelledby={tabId(activeIndex)}
          tabIndex={0}
          className={styles.chapterPanel}
        >
          <p className={styles.eyebrow}>{chapter.label}</p>
          <h4 className={styles.question}>{chapter.question}</h4>
          {sections.length === 0 && (
            <p>
              This source has no separate guidance for this chapter. Read the complete source below.
            </p>
          )}
          {sections.map((section) => (
            <section key={section.number + section.title} className={styles.principle}>
              <div className={styles.principleHeading}>
                <span className={styles.sourceNumber}>Source §{section.number}</span>
                <h5>{section.title}</h5>
              </div>
              <p>{section.text}</p>
            </section>
          ))}
        </div>
        <aside className={styles.context} aria-label="About this guidance">
          <p className={styles.eyebrow}>Keep the source in view</p>
          <h4>Start with the funder.</h4>
          <p>
            This is Mind Light’s general writing guidance, also available to Phil. Check the
            funder’s instructions for your application.
          </p>
          {programDesign && (
            <>
              <div className={styles.contextDivider} />
              <h4>Connect the story.</h4>
              <ol className={styles.storyChain} aria-label="Program design logic chain">
                {['Need', 'Activities', 'Outputs', 'Outcomes'].map((step) => (
                  <li key={step}>{step}</li>
                ))}
              </ol>
              <p>Program design · Source §{programDesign.number}</p>
            </>
          )}
        </aside>
      </div>
      {guide.additional.length > 0 && (
        <details className={styles.source}>
          <summary>Additional guidance from this source ({guide.additional.length})</summary>
          {guide.additional.map((paragraph, index) => (
            <p key={index} className={styles.sourceBody}>
              {paragraph}
            </p>
          ))}
        </details>
      )}
    </>
  );
}
